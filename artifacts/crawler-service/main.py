"""
Crawl4AI-backed crawler microservice for MyCPE One.

A small FastAPI service the Node api-server calls server-to-server. It deep-crawls
a recruiter-provided URL (following same-domain links across multiple pages) using
Crawl4AI's headless-Chromium (Playwright) strategy so JavaScript-rendered pages
(e.g. SPA careers boards whose job listings load client-side) are fully rendered
before their cleaned markdown is captured. Job-posting extraction itself happens in
the Node api-server (using the business's configured AI credential), so this service
is intentionally dumb: render, crawl, and return text.

When a site is blocked by a WAF/CDN and a ScrapingBee API key is provided, the
service falls back to ScrapingBee's rendering API for the root URL and any subpages
it discovers there.

Run: uvicorn main:app --host 0.0.0.0 --port 8000  (see start.sh / workflow)
"""

from __future__ import annotations

import asyncio
import ipaddress
import logging
import os
import re
import socket
from typing import List, Optional
from urllib.parse import urlparse, urljoin, urlencode

import httpx
from bs4 import BeautifulSoup
from fastapi import FastAPI
from pydantic import BaseModel, Field

from crawl4ai import AsyncWebCrawler, BrowserConfig, CrawlerRunConfig, CacheMode
from crawl4ai.deep_crawling import BFSDeepCrawlStrategy

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("crawler-service")

# Hard caps so a single agent request can never run an unbounded crawl.
MAX_PAGES_CAP = 20
MAX_DEPTH_CAP = 2
PER_PAGE_CHARS = 12000

# How many ScrapingBee sub-page fetches to run at once during the fallback crawl.
# Each rendered ScrapingBee request takes ~7-10s; fetching ~13 sub-pages
# sequentially blew past the api-server's crawl timeout and the whole (otherwise
# successful) result was discarded. Fan out with a bounded concurrency limit so
# the fallback completes well within the timeout while staying polite to the API.
SCRAPINGBEE_CONCURRENCY = 5

# A realistic desktop user-agent. Some careers sites sit behind a WAF/CDN
# (e.g. CloudFront) that returns 403 to obvious headless/bot user-agents, so we
# present as a normal Chrome browser.
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)

# JS evaluated after render to grab the *visible* text of the page. Visible text
# excludes hidden mega-menus / hover dropdowns (which otherwise dominate a page's
# markdown and bury the real content), so it is far cleaner for extraction.
JS_VISIBLE_TEXT = "(() => (document.body ? document.body.innerText : ''))();"

# Headless Chromium rendering config shared across requests. `--no-sandbox` /
# `--disable-dev-shm-usage` are required to run Chromium in this container.
BROWSER_CFG = BrowserConfig(
    browser_type="chromium",
    headless=True,
    verbose=False,
    user_agent=USER_AGENT,
    viewport_width=1366,
    viewport_height=900,
    extra_args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
)

SCRAPINGBEE_API = "https://app.scrapingbee.com/api/v1/"

app = FastAPI(title="MyCPE One Crawler Service")


class CrawlRequest(BaseModel):
    url: str
    maxPages: int = Field(default=8, ge=1, le=MAX_PAGES_CAP)
    maxDepth: int = Field(default=1, ge=0, le=MAX_DEPTH_CAP)
    scrapingBeeApiKey: Optional[str] = None


class CrawledPage(BaseModel):
    url: str
    markdown: str


class CrawlResponse(BaseModel):
    rootUrl: str
    pages: List[CrawledPage]
    error: str | None = None


class UnsafeUrlError(ValueError):
    """Raised when a requested URL points at a non-public / internal address."""


def _ip_is_public(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    # Block loopback, private (RFC1918), link-local (incl. 169.254.169.254
    # cloud metadata), reserved, multicast, and unspecified ranges.
    return not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
    )


def _assert_safe_url(url: str) -> None:
    """SSRF guard: only allow http/https URLs whose host resolves to public IPs.

    The recruiter-supplied URL is fetched server-side, so without this an
    attacker could target internal services (localhost, RFC1918 ranges, or the
    cloud metadata endpoint). We resolve DNS and reject if ANY resolved address
    is non-public.
    """
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise UnsafeUrlError("Only http and https URLs are allowed.")
    host = parsed.hostname
    if not host:
        raise UnsafeUrlError("URL has no host.")

    # Reject literal internal hostnames outright.
    lowered = host.lower()
    if lowered == "localhost" or lowered.endswith(".local") or lowered.endswith(".internal"):
        raise UnsafeUrlError("That host is not allowed.")

    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror as exc:
        raise UnsafeUrlError("The host could not be resolved.") from exc

    addrs = {info[4][0] for info in infos}
    if not addrs:
        raise UnsafeUrlError("The host could not be resolved.")
    for addr in addrs:
        if not _ip_is_public(addr):
            raise UnsafeUrlError("That URL points to a non-public address and cannot be crawled.")


@app.get("/health")
async def health() -> dict:
    return {"ok": True}


def _visible_text_of(result) -> str:
    """Return the page's visible innerText captured via JS, if available.

    Crawl4AI stores js_code return values in ``js_execution_result`` as
    ``{"success": bool, "results": [...]}``. We asked for one expression
    (``JS_VISIBLE_TEXT``) so the first string result is the body innerText.
    """
    jr = getattr(result, "js_execution_result", None)
    if not isinstance(jr, dict):
        return ""
    results = jr.get("results")
    if not isinstance(results, list):
        return ""
    for item in results:
        if isinstance(item, str) and item.strip():
            return item.strip()
    return ""


def _clean_markdown(md: str) -> str:
    """Compress raw markdown into mostly-text by dropping image embeds and
    unwrapping links to their anchor text. Used as a fallback when visible
    innerText is unavailable; keeps real content without the URL/link spam that
    otherwise dominates navigation-heavy pages."""
    md = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", md)          # drop image embeds
    md = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", md)        # unwrap links -> text
    lines = []
    for ln in md.splitlines():
        ln = re.sub(r"^\s*[\*\-\+]\s*", "", ln).strip()    # strip bullet markers
        if ln:
            lines.append(ln)
    return "\n".join(lines)


def _text_of(result) -> str:
    """Best available text for extraction: prefer visible innerText, fall back
    to cleaned markdown, then raw markdown."""
    text = _visible_text_of(result)
    if not text:
        md = getattr(result, "markdown", None)
        raw = getattr(md, "raw_markdown", None) if md is not None else None
        if not isinstance(raw, str):
            raw = str(md) if md is not None else ""
        raw = raw or ""
        cleaned = _clean_markdown(raw)
        # If cleaning stripped the page down to almost nothing (e.g. a page made
        # mostly of links/images), keep the raw markdown rather than losing real
        # content and reporting a false "no readable pages".
        text = cleaned if len(cleaned) >= 40 else raw
    return text.strip()[:PER_PAGE_CHARS]


# Substrings (case-insensitive) that indicate a WAF/CDN block or anti-bot
# interstitial rather than real page content.
_BLOCK_SIGNATURES = (
    "403 error",
    "request blocked",
    "anti-bot",
    "no <body>",
    "access denied",
    "attention required",  # Cloudflare challenge
    "are you a robot",
)


def _looks_blocked(*texts: str) -> bool:
    blob = " ".join(t for t in texts if t).lower()
    return any(sig in blob for sig in _BLOCK_SIGNATURES)


def _scrapingbee_url(api_key: str, target_url: str) -> str:
    """Build a ScrapingBee API URL for the given target."""
    params = {
        "api_key": api_key,
        "url": target_url,
        "render_js": "true",
        "wait": "3000",
        "return_page_source": "true",
    }
    return SCRAPINGBEE_API + "?" + urlencode(params)


# Substrings that mark a URL as careers/jobs-related. When following links we
# fetch these FIRST so that, within the max_pages budget, we spend our crawl on
# real openings rather than About / Team / Blog marketing pages.
_CAREERS_HINTS = (
    "career",
    "careers",
    "job",
    "jobs",
    "vacanc",
    "opening",
    "position",
    "hiring",
    "join-us",
    "join-our",
    "work-with-us",
    "work-for-us",
    "employment",
    "recruit",
    "we-are-hiring",
)


def _is_careers_link(url: str) -> bool:
    lowered = url.lower()
    return any(hint in lowered for hint in _CAREERS_HINTS)


def _extract_same_domain_links(html: str, base_url: str) -> List[str]:
    """Extract same-domain <a href> links from raw HTML for shallow link-following.

    Careers/jobs-related links are returned first so the limited page budget is
    spent on actual openings instead of generic marketing pages.
    """
    parsed_base = urlparse(base_url)
    base_origin = f"{parsed_base.scheme}://{parsed_base.netloc}"
    try:
        soup = BeautifulSoup(html, "html.parser")
        links = []
        for tag in soup.find_all("a", href=True):
            href = tag["href"].strip()
            if not href or href.startswith("#") or href.startswith("javascript:"):
                continue
            full = urljoin(base_url, href)
            parsed = urlparse(full)
            if parsed.netloc == parsed_base.netloc and parsed.scheme in ("http", "https"):
                links.append(full)
        ordered = list(dict.fromkeys(links))  # dedupe, preserve order
        # Stable partition: careers-y links first, everything else after.
        careers = [u for u in ordered if _is_careers_link(u)]
        rest = [u for u in ordered if not _is_careers_link(u)]
        return careers + rest
    except Exception:  # noqa: BLE001
        return []


def _html_to_text(html: str) -> str:
    """Extract visible text from raw HTML (ScrapingBee returns page source)."""
    try:
        soup = BeautifulSoup(html, "html.parser")
        # Remove script and style tags
        for tag in soup(["script", "style", "noscript"]):
            tag.decompose()
        text = soup.get_text(separator="\n", strip=True)
        return text.strip()[:PER_PAGE_CHARS]
    except Exception:  # noqa: BLE001
        return html.strip()[:PER_PAGE_CHARS]


async def _crawl_via_scrapingbee(
    url: str,
    api_key: str,
    max_pages: int,
) -> CrawlResponse:
    """Fallback crawler using ScrapingBee's rendering API.

    Fetches the root URL through ScrapingBee, extracts same-domain links from
    the rendered HTML, then fetches up to max_pages of those links as well.
    Returns text extracted from each page, same contract as the direct crawler.
    """
    logger.info("falling back to ScrapingBee for %s (max_pages=%d)", url, max_pages)

    async with httpx.AsyncClient(timeout=45.0) as client:
        # Fetch root page
        try:
            resp = await client.get(_scrapingbee_url(api_key, url))
        except Exception as exc:  # noqa: BLE001
            logger.error("ScrapingBee request failed: %s", exc)
            return CrawlResponse(rootUrl=url, pages=[], error=f"ScrapingBee request failed: {exc}")

        if resp.status_code in (401, 403):
            return CrawlResponse(
                rootUrl=url,
                pages=[],
                error="ScrapingBee API key is invalid or has no credits remaining.",
            )
        if not resp.is_success:
            return CrawlResponse(
                rootUrl=url,
                pages=[],
                error=f"ScrapingBee returned HTTP {resp.status_code}.",
            )

        root_html = resp.text
        root_text = _html_to_text(root_html)
        pages: List[CrawledPage] = []
        if len(root_text) >= 40:
            pages.append(CrawledPage(url=url, markdown=root_text))

        # Follow same-domain links up to max_pages total. Fetch them CONCURRENTLY
        # (in batches of SCRAPINGBEE_CONCURRENCY): fetching ~13 rendered pages
        # one-at-a-time pushed past the api-server's crawl timeout, which then
        # discarded the entire successful result. We process candidate links in
        # ordered concurrent batches and keep going through later links to
        # backfill capacity when earlier ones fail / return nothing — matching
        # the old sequential loop's "fill up to max_pages" behaviour.
        if max_pages > 1 and len(pages) < max_pages:
            candidate_links = _extract_same_domain_links(root_html, url)
            seen = {url}
            queue: List[str] = []
            for link in candidate_links:
                if link in seen:
                    continue
                seen.add(link)
                queue.append(link)

            async def _fetch_subpage(link: str) -> Optional[CrawledPage]:
                try:
                    sub_resp = await client.get(_scrapingbee_url(api_key, link))
                except Exception:  # noqa: BLE001 - one bad sub-page shouldn't fail the crawl
                    return None
                if not sub_resp.is_success:
                    return None
                sub_text = _html_to_text(sub_resp.text)
                if len(sub_text) < 40:
                    return None
                return CrawledPage(url=link, markdown=sub_text)

            idx = 0
            while idx < len(queue) and len(pages) < max_pages:
                batch = queue[idx : idx + SCRAPINGBEE_CONCURRENCY]
                idx += len(batch)
                batch_results = await asyncio.gather(*(_fetch_subpage(b) for b in batch))
                for page in batch_results:
                    if page is None:
                        continue
                    pages.append(page)
                    if len(pages) >= max_pages:
                        break

    logger.info("ScrapingBee crawled %s -> %d pages", url, len(pages))
    return CrawlResponse(rootUrl=url, pages=pages)


@app.post("/crawl", response_model=CrawlResponse)
async def crawl(req: CrawlRequest) -> CrawlResponse:
    url = req.url.strip()
    if not url.startswith("http://") and not url.startswith("https://"):
        url = "https://" + url

    try:
        _assert_safe_url(url)
    except UnsafeUrlError as exc:
        logger.warning("rejected unsafe crawl target %s: %s", url, exc)
        return CrawlResponse(rootUrl=url, pages=[], error=str(exc))

    max_pages = min(MAX_PAGES_CAP, max(1, req.maxPages))
    max_depth = min(MAX_DEPTH_CAP, max(0, req.maxDepth))

    deep = BFSDeepCrawlStrategy(
        max_depth=max_depth,
        max_pages=max_pages,
        include_external=False,
    )
    run_cfg = CrawlerRunConfig(
        deep_crawl_strategy=deep,
        cache_mode=CacheMode.BYPASS,
        stream=False,
        verbose=False,
        # SPA careers pages do client-side routing and background polling, so they
        # rarely reach true "networkidle" — waiting for it races with in-flight
        # navigation and makes page.content() throw "page is navigating". Wait for
        # the DOM instead and give client-side JS a fixed moment to render the list.
        wait_until="domcontentloaded",
        page_timeout=30000,
        delay_before_return_html=3.0,
        # Capture the rendered *visible* text (innerText) — this drops the hidden
        # mega-menu / hover navigation that bloats markdown and buries real
        # content. See _text_of / JS_VISIBLE_TEXT.
        js_code=[JS_VISIBLE_TEXT],
        exclude_external_links=True,
        remove_overlay_elements=True,
    )

    pages: List[CrawledPage] = []
    blocked = False
    last_error: str = ""
    # SPAs that keep navigating can make Playwright's page.content() fail
    # ("page is navigating and changing the content"). First attempt scrolls the
    # page (scan_full_page) to trigger lazy-loaded listings; if that yields
    # nothing, retry WITHOUT scrolling — on aggressive SPAs the programmatic
    # scroll itself re-triggers client-side navigation and breaks content capture.
    for attempt in range(2):
        pages = []
        run_cfg = run_cfg.clone(scan_full_page=(attempt == 0))
        try:
            async with AsyncWebCrawler(config=BROWSER_CFG) as crawler:
                results = await crawler.arun(url, config=run_cfg)
                results = results if isinstance(results, list) else [results]
                for r in results:
                    if not getattr(r, "success", False):
                        err = str(getattr(r, "error_message", "") or "")
                        last_error = err or last_error
                        # Crawl4AI flags tiny no-<body> interstitials served by
                        # CloudFront/WAFs as an anti-bot failure — record that
                        # so it isn't lost if a later result fails differently.
                        if _looks_blocked(err):
                            blocked = True
                        continue
                    text = _text_of(r)
                    if len(text) < 40:
                        continue
                    # Some CDNs/WAFs (e.g. CloudFront) serve a short interstitial
                    # block page instead of the real content; don't treat it as data.
                    if _looks_blocked(text):
                        blocked = True
                        logger.warning("blocked by WAF/CDN for %s", getattr(r, "url", url))
                        continue
                    pages.append(CrawledPage(url=getattr(r, "url", url), markdown=text))
        except Exception as exc:  # noqa: BLE001 - surface a friendly error to the caller
            logger.exception("crawl failed for %s", url)
            last_error = str(exc)
            if _looks_blocked(last_error):
                blocked = True
        if pages or blocked:
            break
        if attempt == 0:
            logger.info("retrying crawl of %s (no usable pages yet)", url)
            await asyncio.sleep(2.0)

    # When the direct (Playwright) crawl yields no usable pages — for ANY reason —
    # fall back to ScrapingBee if a key is configured. This covers three cases:
    #   1. our own block-page detection or Crawl4AI's anti-bot detection (blocked)
    #   2. the crawl raised an exception (last_error)
    #   3. the crawl "succeeded" but returned a WAF stub / empty content that
    #      matched no block signature, so blocked=False and last_error="" — the
    #      previous logic skipped ScrapingBee entirely in this silent-failure case.
    if not pages:
        if req.scrapingBeeApiKey:
            if blocked:
                reason = "blocked by WAF/CDN"
            elif last_error:
                reason = f"failed: {last_error[:120]}"
            else:
                reason = "returned no usable pages"
            logger.info("direct crawl of %s %s, trying ScrapingBee", url, reason)
            return await _crawl_via_scrapingbee(url, req.scrapingBeeApiKey, max_pages)

        # No ScrapingBee key — return the most specific error we can.
        if blocked:
            logger.info("crawl of %s blocked by site WAF/CDN", url)
            return CrawlResponse(
                rootUrl=url,
                pages=[],
                error="The site blocked the request (WAF/CDN). It may be rate-limiting "
                "automated access; try again shortly.",
            )
        if last_error:
            logger.info("crawl of %s produced no pages: %s", url, last_error[:200])
            return CrawlResponse(rootUrl=url, pages=[], error=last_error[:300])
        logger.info("crawl of %s returned no usable pages", url)
        return CrawlResponse(
            rootUrl=url,
            pages=[],
            error="No readable content was found at this URL. The page may require "
            "JavaScript that didn't finish loading, or it may be empty.",
        )

    logger.info("crawled %s -> %d pages", url, len(pages))
    return CrawlResponse(rootUrl=url, pages=pages[:max_pages])


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("CRAWLER_PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)
