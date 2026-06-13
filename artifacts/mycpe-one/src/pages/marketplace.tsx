import { useEffect, useMemo, useState } from "react";
import {
  useListMarketplace,
  useSearchMarketplace,
  useGetMarketplaceConfig,
  usePromoteToMarketplace,
  useUpdateMarketplaceListing,
  useUpdateMarketplaceConfig,
  useSummarizeMarketplaceListing,
  useRecomputeMarketplace,
  getListMarketplaceQueryKey,
  getGetMarketplaceConfigQueryKey,
  useListCandidates,
  type MarketplaceListing,
  type ListMarketplaceParams,
  type SearchMarketplaceInput,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  Store,
  Search,
  Filter,
  X,
  Sparkles,
  RefreshCw,
  Settings2,
  Mail,
  Phone,
  MapPin,
  Loader2,
  Eye,
  EyeOff,
  Plus,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

const ALL = "__all__";
const NONE = "__none__";

function availabilityTone(a: string): string {
  if (a === "available") return "bg-green-100 text-green-800 border-green-200";
  if (a === "placed") return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-gray-100 text-gray-700 border-gray-200";
}

function matchTone(score: number): string {
  if (score >= 0.7) return "bg-emerald-100 text-emerald-700 border-emerald-200";
  if (score >= 0.5) return "bg-amber-100 text-amber-700 border-amber-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

type Mode = "smart" | "keyword";

export default function MarketplacePage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<Mode>("smart");
  const [draft, setDraft] = useState("");
  const [smartQuery, setSmartQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [industry, setIndustry] = useState<string>(ALL);
  const [skill, setSkill] = useState<string>(ALL);
  const [seniority, setSeniority] = useState<string>(ALL);
  const [availability, setAvailability] = useState<string>(ALL);
  const [engagementModel, setEngagementModel] = useState<string>(ALL);
  const [timeZone, setTimeZone] = useState<string>(ALL);
  const [visibility, setVisibility] =
    useState<NonNullable<ListMarketplaceParams["visibility"]>>("listed");

  // The GET browse endpoint always runs: it supplies the filter facets and
  // visibility counts (computed over the full pool) and the keyword-mode list.
  // The keyword token search is only sent in keyword mode.
  const params: ListMarketplaceParams = {
    visibility,
    ...(mode === "keyword" && draft.trim() ? { q: draft.trim() } : {}),
    ...(industry !== ALL && { industry }),
    ...(skill !== ALL && { skill }),
    ...(seniority !== ALL && { seniority }),
    ...(availability !== ALL && { availability }),
    ...(engagementModel !== ALL && { engagementModel }),
    ...(timeZone !== ALL && { timeZone }),
  };

  const { data, isLoading } = useListMarketplace(params);
  const smartSearch = useSearchMarketplace();
  const configQuery = useGetMarketplaceConfig();

  const smartActive = mode === "smart" && !!smartQuery.trim();

  // Fire the semantic search with the current visibility + facet filters.
  // mutate() does not alter any dependency we react to, so this cannot loop.
  const fireSmartSearch = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    const data: SearchMarketplaceInput = {
      query: trimmed,
      limit: 50,
      visibility,
      ...(industry !== ALL && { industry }),
      ...(skill !== ALL && { skill }),
      ...(seniority !== ALL && { seniority }),
      ...(availability !== ALL && { availability }),
      ...(engagementModel !== ALL && { engagementModel }),
      ...(timeZone !== ALL && { timeZone }),
    };
    smartSearch.mutate({ data });
  };

  // Re-run the search whenever the submitted query, visibility, or any facet
  // filter changes (while smart mode has an active query).
  useEffect(() => {
    if (mode !== "smart") return;
    if (!smartQuery.trim()) return;
    fireSmartSearch(smartQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mode,
    smartQuery,
    visibility,
    industry,
    skill,
    seniority,
    availability,
    engagementModel,
    timeZone,
  ]);

  const runSmartSearch = () => {
    setSmartQuery(draft.trim());
  };

  const clearSearch = () => {
    setDraft("");
    setSmartQuery("");
    smartSearch.reset();
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getListMarketplaceQueryKey() });
    queryClient.invalidateQueries({
      queryKey: getGetMarketplaceConfigQueryKey(),
    });
  };

  const recompute = useRecomputeMarketplace({
    mutation: {
      onSuccess: (r) => {
        invalidate();
        toast({
          title: "Talent pool recomputed",
          description: `Scanned ${r.scanned} candidate(s); ${r.listed} listed.`,
        });
      },
      onError: () =>
        toast({ title: "Recompute failed", variant: "destructive" }),
    },
  });

  // Facets/counts always come from the GET browse response (stable across both
  // modes). Displayed listings come from the smart-search result when a smart
  // query is active, otherwise from the browse/keyword list.
  const facets = data?.facets;
  // The latest smart result is "fresh" only when it was fetched for the query
  // currently submitted. While a new query is settling (or after a mode switch),
  // treat it as loading so we never flash stale matches.
  const smartFresh =
    smartSearch.isSuccess &&
    smartSearch.variables?.data.query === smartQuery.trim();
  const listings = smartActive
    ? smartFresh
      ? (smartSearch.data?.listings ?? [])
      : []
    : (data?.listings ?? []);
  const resultsError = smartActive && smartSearch.isError;
  // Precedence: pending > error > stale/settling. Exclude the error case so a
  // failed search surfaces the error card instead of an endless skeleton.
  const resultsLoading = smartActive
    ? smartSearch.isPending || (!smartFresh && !smartSearch.isError)
    : isLoading;

  const [curating, setCurating] = useState<MarketplaceListing | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [promoteOpen, setPromoteOpen] = useState(false);

  const activeFilters = [
    industry,
    skill,
    seniority,
    availability,
    engagementModel,
    timeZone,
  ].filter((v) => v !== ALL).length;

  const clearFilters = () => {
    setIndustry(ALL);
    setSkill(ALL);
    setSeniority(ALL);
    setAvailability(ALL);
    setEngagementModel(ALL);
    setTimeZone(ALL);
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Store className="h-6 w-6 text-primary" />
            Talent Marketplace
          </h1>
          <p className="text-sm text-muted-foreground">
            Your private, curated pool of vetted offshore talent. Qualified
            candidates flow in automatically.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setPromoteOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add candidate
          </Button>
          <Button
            variant="outline"
            onClick={() => recompute.mutate()}
            disabled={recompute.isPending}
          >
            {recompute.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Recompute
          </Button>
          <Button variant="outline" onClick={() => setConfigOpen(true)}>
            <Settings2 className="mr-2 h-4 w-4" />
            Qualification rules
          </Button>
        </div>
      </div>

      {facets && (
        <div className="flex flex-wrap gap-3 text-sm">
          {(["listed", "withheld", "all"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setVisibility(v)}
              className={`rounded-md border px-3 py-1.5 capitalize transition ${
                visibility === v
                  ? "border-primary bg-primary/10 font-medium text-primary"
                  : "border-border hover:bg-muted"
              }`}
            >
              {v} ({facets.counts[v]})
            </button>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center gap-3">
            <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
              <TabsList>
                <TabsTrigger value="smart" className="gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Smart
                </TabsTrigger>
                <TabsTrigger value="keyword">Keyword</TabsTrigger>
              </TabsList>
            </Tabs>

            <form
              className="flex min-w-[260px] flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (mode === "smart") runSmartSearch();
              }}
            >
              <div className="relative flex-1">
                {mode === "smart" ? (
                  <Sparkles className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
                ) : (
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                )}
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={
                    mode === "smart"
                      ? 'e.g. "Senior React engineer with fintech experience"'
                      : "Search by role, skill, summary…"
                  }
                  className="pl-9 pr-8"
                />
                {draft && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Clear search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {mode === "smart" && (
                <Button type="submit" disabled={smartSearch.isPending || !draft.trim()}>
                  {smartSearch.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="mr-2 h-4 w-4" />
                  )}
                  Search
                </Button>
              )}
            </form>

            <Button
              variant={activeFilters > 0 ? "default" : "outline"}
              size="sm"
              onClick={() => setShowFilters((s) => !s)}
            >
              <Filter className="mr-1.5 h-4 w-4" />
              Filters
              {activeFilters > 0 && (
                <Badge variant="secondary" className="ml-2 h-5 px-1.5">
                  {activeFilters}
                </Badge>
              )}
            </Button>
          </div>

          {showFilters && (
            <div className="space-y-3 border-t pt-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                <FilterSelect
                  label="Industry"
                  value={industry}
                  onChange={setIndustry}
                  options={facets?.industries ?? []}
                />
                <FilterSelect
                  label="Skill"
                  value={skill}
                  onChange={setSkill}
                  options={facets?.skills ?? []}
                />
                <FilterSelect
                  label="Seniority"
                  value={seniority}
                  onChange={setSeniority}
                  options={facets?.seniorities ?? []}
                />
                <FilterSelect
                  label="Availability"
                  value={availability}
                  onChange={setAvailability}
                  options={facets?.availabilities ?? []}
                />
                <FilterSelect
                  label="Engagement"
                  value={engagementModel}
                  onChange={setEngagementModel}
                  options={facets?.engagementModels ?? []}
                />
                <FilterSelect
                  label="Time zone"
                  value={timeZone}
                  onChange={setTimeZone}
                  options={facets?.timeZones ?? []}
                />
              </div>
              {activeFilters > 0 && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Filter className="h-4 w-4" />
                  {activeFilters} filter(s) active
                  <Button variant="ghost" size="sm" onClick={clearFilters}>
                    <X className="mr-1 h-3 w-3" />
                    Clear
                  </Button>
                </div>
              )}
            </div>
          )}

          {smartActive && smartSearch.data && !smartSearch.isPending && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                Showing matches for{" "}
                <span className="font-medium text-foreground">"{smartQuery}"</span>
              </span>
              <span>
                · {listings.length} match{listings.length === 1 ? "" : "es"}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {resultsLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full" />
          ))}
        </div>
      ) : resultsError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <AlertCircle className="h-10 w-10 text-destructive" />
            <p className="font-medium">Smart search failed</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Something went wrong running the semantic search. Please try again.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => fireSmartSearch(smartQuery || draft)}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : listings.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <Store className="h-10 w-10 text-muted-foreground" />
            <p className="font-medium">
              {smartActive ? "No matches found" : "No talent in this view yet"}
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              {smartActive
                ? "No talent in this view matched your search. Try a different query, switch the visibility tab, or relax your filters."
                : "Candidates qualify automatically once they pass assessments and progress through your pipeline. Adjust the qualification rules or run a recompute to backfill existing candidates."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => (
            <ListingCard key={l.id} listing={l} onCurate={() => setCurating(l)} />
          ))}
        </div>
      )}

      {curating && (
        <CurateDialog
          listing={curating}
          onClose={() => setCurating(null)}
          onSaved={invalidate}
        />
      )}
      <ConfigDialog
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        config={configQuery.data}
        onSaved={invalidate}
      />
      <PromoteDialog
        open={promoteOpen}
        onClose={() => setPromoteOpen(false)}
        existingCandidateIds={listings.map((l) => l.candidateId)}
        onSaved={invalidate}
      />
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder="All" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All</SelectItem>
          {options.map((o) => (
            <SelectItem key={o} value={o} className="capitalize">
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ListingCard({
  listing,
  onCurate,
}: {
  listing: MarketplaceListing;
  onCurate: () => void;
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base leading-snug">
            {listing.headline || listing.roleTitle || "Untitled listing"}
          </CardTitle>
          {listing.listed ? (
            <Badge variant="outline" className="shrink-0 gap-1 text-green-700">
              <Eye className="h-3 w-3" />
              Listed
            </Badge>
          ) : (
            <Badge variant="outline" className="shrink-0 gap-1 text-muted-foreground">
              <EyeOff className="h-3 w-3" />
              Withheld
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {listing.matchScore != null && (
            <Badge
              variant="outline"
              className={`gap-1 ${matchTone(listing.matchScore)}`}
            >
              <Sparkles className="h-3 w-3" />
              {Math.round(listing.matchScore * 100)}% match
            </Badge>
          )}
          {listing.seniority && (
            <Badge variant="secondary" className="capitalize">
              {listing.seniority}
            </Badge>
          )}
          {listing.yearsExperience > 0 && (
            <Badge variant="secondary">{listing.yearsExperience} yrs</Badge>
          )}
          <Badge variant="outline" className={`capitalize ${availabilityTone(listing.availability)}`}>
            {listing.availability}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3 pt-2">
        {listing.aiSummary && (
          <p className="line-clamp-3 text-sm text-muted-foreground">
            {listing.aiSummary}
          </p>
        )}
        {listing.skills.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {listing.skills.slice(0, 6).map((s) => (
              <Badge key={s} variant="outline" className="text-xs">
                {s}
              </Badge>
            ))}
          </div>
        )}
        <div className="mt-auto space-y-1 border-t pt-3 text-sm">
          <p className="font-medium">{listing.candidateName}</p>
          <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Mail className="h-3 w-3" />
              {listing.candidateEmail}
            </span>
            {listing.candidatePhone && (
              <span className="flex items-center gap-1">
                <Phone className="h-3 w-3" />
                {listing.candidatePhone}
              </span>
            )}
            {listing.candidateLocation && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {listing.candidateLocation}
              </span>
            )}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onCurate}>
          Curate listing
        </Button>
      </CardContent>
    </Card>
  );
}

function CurateDialog({
  listing,
  onClose,
  onSaved,
}: {
  listing: MarketplaceListing;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [roleTitle, setRoleTitle] = useState(listing.roleTitle);
  const [seniority, setSeniority] = useState(listing.seniority);
  const [yearsExperience, setYearsExperience] = useState(
    String(listing.yearsExperience),
  );
  const [skills, setSkills] = useState(listing.skills.join(", "));
  const [industry, setIndustry] = useState(listing.industry);
  const [englishProficiency, setEnglishProficiency] = useState(
    listing.englishProficiency,
  );
  const [timeZone, setTimeZone] = useState(listing.timeZone);
  const [workingHoursOverlap, setWorkingHoursOverlap] = useState(
    listing.workingHoursOverlap,
  );
  const [engagementModel, setEngagementModel] = useState(listing.engagementModel);
  const [availability, setAvailability] = useState(listing.availability);
  const [ratePlaceholder, setRatePlaceholder] = useState(listing.ratePlaceholder);
  const [internalNotes, setInternalNotes] = useState(listing.internalNotes);
  const [headline, setHeadline] = useState(listing.headline);
  const [aiSummary, setAiSummary] = useState(listing.aiSummary);
  const [override, setOverride] = useState<string>(listing.override ?? NONE);

  const update = useUpdateMarketplaceListing();
  const summarize = useSummarizeMarketplaceListing();

  const save = () => {
    update.mutate(
      {
        id: listing.id,
        data: {
          roleTitle,
          seniority,
          yearsExperience: Number(yearsExperience) || 0,
          skills: skills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          industry,
          englishProficiency,
          timeZone,
          workingHoursOverlap,
          engagementModel,
          availability: availability as MarketplaceListing["availability"],
          ratePlaceholder,
          internalNotes,
          headline,
          aiSummary,
          override:
            override === NONE
              ? null
              : (override as "promote" | "withhold"),
        },
      },
      {
        onSuccess: () => {
          onSaved();
          toast({ title: "Listing updated" });
          onClose();
        },
        onError: () =>
          toast({ title: "Update failed", variant: "destructive" }),
      },
    );
  };

  const regenerate = () => {
    summarize.mutate(
      { id: listing.id },
      {
        onSuccess: (row) => {
          setHeadline(row.headline);
          setAiSummary(row.aiSummary);
          onSaved();
          toast({ title: "AI summary regenerated" });
        },
        onError: () =>
          toast({ title: "Summarize failed", variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Curate listing — {listing.candidateName}</DialogTitle>
          <DialogDescription>
            Edit the offshore profile, visibility, and AI blurb for this
            candidate.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role title">
              <Input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
            </Field>
            <Field label="Seniority">
              <Input value={seniority} onChange={(e) => setSeniority(e.target.value)} />
            </Field>
            <Field label="Years experience">
              <Input
                type="number"
                value={yearsExperience}
                onChange={(e) => setYearsExperience(e.target.value)}
              />
            </Field>
            <Field label="Industry">
              <Input value={industry} onChange={(e) => setIndustry(e.target.value)} />
            </Field>
            <Field label="English proficiency">
              <Input
                value={englishProficiency}
                onChange={(e) => setEnglishProficiency(e.target.value)}
                placeholder="e.g. Fluent (C1)"
              />
            </Field>
            <Field label="Time zone">
              <Input
                value={timeZone}
                onChange={(e) => setTimeZone(e.target.value)}
                placeholder="e.g. IST (UTC+5:30)"
              />
            </Field>
            <Field label="Working-hours overlap">
              <Input
                value={workingHoursOverlap}
                onChange={(e) => setWorkingHoursOverlap(e.target.value)}
                placeholder="e.g. 4h US ET overlap"
              />
            </Field>
            <Field label="Engagement model">
              <Input
                value={engagementModel}
                onChange={(e) => setEngagementModel(e.target.value)}
                placeholder="e.g. full_time"
              />
            </Field>
            <Field label="Availability">
              <Select value={availability} onValueChange={(v) => setAvailability(v as MarketplaceListing["availability"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="placed">Placed</SelectItem>
                  <SelectItem value="unavailable">Unavailable</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Visibility override">
              <Select value={override} onValueChange={setOverride}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Auto (follow qualification)</SelectItem>
                  <SelectItem value="promote">Promote (force list)</SelectItem>
                  <SelectItem value="withhold">Withhold (hide)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field label="Skills (comma separated)">
            <Input value={skills} onChange={(e) => setSkills(e.target.value)} />
          </Field>
          <Field label="Rate placeholder">
            <Input
              value={ratePlaceholder}
              onChange={(e) => setRatePlaceholder(e.target.value)}
              placeholder="e.g. $25–35/hr"
            />
          </Field>

          <div className="flex items-center justify-between">
            <Label className="text-xs text-muted-foreground">AI blurb</Label>
            <Button
              variant="ghost"
              size="sm"
              onClick={regenerate}
              disabled={summarize.isPending}
            >
              {summarize.isPending ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="mr-1 h-3 w-3" />
              )}
              Regenerate
            </Button>
          </div>
          <Field label="Headline">
            <Input value={headline} onChange={(e) => setHeadline(e.target.value)} />
          </Field>
          <Field label="Summary">
            <Textarea
              value={aiSummary}
              onChange={(e) => setAiSummary(e.target.value)}
              rows={3}
            />
          </Field>
          <Field label="Internal notes (staff only)">
            <Textarea
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              rows={2}
            />
          </Field>

          {listing.qualificationReasons.length > 0 && (
            <div className="rounded-md border bg-muted/40 p-3 text-xs">
              <p className="mb-1 font-medium">Qualification reasoning</p>
              <ul className="list-inside list-disc space-y-0.5 text-muted-foreground">
                {listing.qualificationReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            {update.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConfigDialog({
  open,
  onClose,
  config,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  config:
    | {
        minQuizScore: number;
        requireAssessmentPass: boolean;
        minStage: string;
        requireStage: boolean;
        autoList: boolean;
        defaultEngagementModel: string;
      }
    | undefined;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const update = useUpdateMarketplaceConfig();
  const [minQuizScore, setMinQuizScore] = useState("70");
  const [requireAssessmentPass, setRequireAssessmentPass] = useState(true);
  const [minStage, setMinStage] = useState("selected");
  const [requireStage, setRequireStage] = useState(false);
  const [autoList, setAutoList] = useState(true);
  const [defaultEngagementModel, setDefaultEngagementModel] = useState("full_time");
  const [hydrated, setHydrated] = useState(false);

  if (open && config && !hydrated) {
    setMinQuizScore(String(config.minQuizScore));
    setRequireAssessmentPass(config.requireAssessmentPass);
    setMinStage(config.minStage);
    setRequireStage(config.requireStage);
    setAutoList(config.autoList);
    setDefaultEngagementModel(config.defaultEngagementModel);
    setHydrated(true);
  }

  const close = () => {
    setHydrated(false);
    onClose();
  };

  const save = () => {
    update.mutate(
      {
        data: {
          minQuizScore: Number(minQuizScore) || 0,
          requireAssessmentPass,
          minStage: minStage as
            | "applied"
            | "screening"
            | "interview"
            | "selected",
          requireStage,
          autoList,
          defaultEngagementModel,
        },
      },
      {
        onSuccess: () => {
          onSaved();
          toast({ title: "Qualification rules saved" });
          close();
        },
        onError: () =>
          toast({ title: "Save failed", variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Qualification rules</DialogTitle>
          <DialogDescription>
            Control which candidates organically qualify for your talent pool.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Minimum quiz score (%)">
            <Input
              type="number"
              value={minQuizScore}
              onChange={(e) => setMinQuizScore(e.target.value)}
            />
          </Field>
          <ToggleRow
            label="Require assessment pass"
            description="Candidate must pass an assessment (or meet the score)."
            checked={requireAssessmentPass}
            onChange={setRequireAssessmentPass}
          />
          <Field label="Minimum pipeline stage">
            <Select value={minStage} onValueChange={setMinStage}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="applied">Applied</SelectItem>
                <SelectItem value="screening">Screening</SelectItem>
                <SelectItem value="interview">Interview</SelectItem>
                <SelectItem value="selected">Selected</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <ToggleRow
            label="Require pipeline stage"
            description="Candidate must reach the stage above to qualify."
            checked={requireStage}
            onChange={setRequireStage}
          />
          <ToggleRow
            label="Auto-list qualified candidates"
            description="Newly qualified candidates appear automatically."
            checked={autoList}
            onChange={setAutoList}
          />
          <Field label="Default engagement model">
            <Input
              value={defaultEngagementModel}
              onChange={(e) => setDefaultEngagementModel(e.target.value)}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            {update.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save rules
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PromoteDialog({
  open,
  onClose,
  existingCandidateIds,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  existingCandidateIds: number[];
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const { data: candidates } = useListCandidates();
  const promote = usePromoteToMarketplace();
  const [search, setSearch] = useState("");

  const existing = new Set(existingCandidateIds);
  const options = (candidates ?? []).filter(
    (c) =>
      !existing.has(c.id) &&
      (search.trim() === "" ||
        c.name.toLowerCase().includes(search.trim().toLowerCase())),
  );

  const add = (candidateId: number) => {
    promote.mutate(
      { data: { candidateId } },
      {
        onSuccess: () => {
          onSaved();
          toast({ title: "Candidate added to talent pool" });
          onClose();
        },
        onError: () =>
          toast({ title: "Add failed", variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add candidate to talent pool</DialogTitle>
          <DialogDescription>
            Manually promote a candidate (force-lists them regardless of
            qualification).
          </DialogDescription>
        </DialogHeader>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search candidates…"
        />
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {options.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No candidates to add.
            </p>
          ) : (
            options.map((c) => (
              <button
                key={c.id}
                onClick={() => add(c.id)}
                disabled={promote.isPending}
                className="flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition hover:bg-muted disabled:opacity-50"
              >
                <span>
                  <span className="font-medium">{c.name}</span>
                  {c.currentTitle && (
                    <span className="text-muted-foreground"> — {c.currentTitle}</span>
                  )}
                </span>
                <Plus className="h-4 w-4 text-muted-foreground" />
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-md border p-3">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
