import type { IncomingMessage, Server as HttpServer } from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket as WsWebSocket } from "ws";
import type { Duplex } from "node:stream";
import { and, eq, gt } from "drizzle-orm";
import {
  db,
  sessionsTable,
  chatThreadsTable,
  chatMessagesTable,
  type ChatToolCallRecord,
  type ChatToolResultRecord,
  type ChatUiBlockRecord,
} from "@workspace/db";
import { SESSION_COOKIE, loadUserById, type AuthUser } from "./auth";
import { getActiveCredential } from "./aiClient";
import { decryptSecret } from "./crypto";
import { logger } from "./logger";
import { ALL_TOOLS, TOOLS_BY_NAME, type ToolContext } from "./agentTools";
import { AGENT_SYSTEM_PROMPT, VOICE_AGENT_SYSTEM_PROMPT_SUFFIX } from "./agentSystemPrompt";
import { deriveTitleFromUserMessage } from "../routes/chat";

const DEFAULT_REALTIME_MODEL = "gpt-4o-mini-realtime-preview";
const REALTIME_VOICE = process.env["OPENAI_REALTIME_VOICE"] ?? "shimmer";
const REALTIME_BASE_URL = "wss://api.openai.com/v1/realtime";
const TRANSCRIBE_MODEL = "gpt-4o-mini-transcribe";

const PING_INTERVAL_MS = 30_000;
const IDLE_TIMEOUT_MS = 180_000;
const RECONNECT_GRACE_MS = 30_000;
const MAX_UPSTREAM_RECONNECTS = 5;
const TRANSCRIPT_MAX_CHARS = 16_000;

function isRealtimeModel(name: string | undefined | null): boolean {
  if (!name) return false;
  return /realtime/i.test(name);
}

function realtimeUrlFor(model: string): string {
  return `${REALTIME_BASE_URL}?model=${encodeURIComponent(model)}`;
}

function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

async function authenticateUpgrade(req: IncomingMessage): Promise<AuthUser | null> {
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const sid = cookies[SESSION_COOKIE];
    if (!sid) return null;
    const [session] = await db
      .select()
      .from(sessionsTable)
      .where(and(eq(sessionsTable.id, sid), gt(sessionsTable.expiresAt, new Date())))
      .limit(1);
    if (!session) return null;
    const user = await loadUserById(session.userId);
    return user ?? null;
  } catch (err) {
    logger.warn({ err: String(err) }, "voice auth: session lookup failed");
    return null;
  }
}

function toRealtimeTools() {
  return ALL_TOOLS.map((t) => ({
    type: "function" as const,
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
}

type ClientMsg =
  | { type: "interrupt" }
  | { type: "text"; text: string }
  | { type: "end" };

function safeParse(raw: string): ClientMsg | null {
  try {
    const v = JSON.parse(raw) as ClientMsg;
    if (v && typeof v === "object" && typeof v.type === "string") return v;
    return null;
  } catch {
    return null;
  }
}

function stripOutreachBody(name: string, result: unknown): unknown {
  if (name !== "draft_outreach_email" || !result || typeof result !== "object") {
    return result;
  }
  const obj = result as Record<string, unknown>;
  const {
    subject: _s,
    body: _b,
    candidateEmail: _e,
    jobTitle: _jt,
    ...minimal
  } = obj;
  return { ...minimal, _note: "Draft rendered in UI; do not recite contents." };
}

function truncateTranscript(text: string): string {
  if (text.length <= TRANSCRIPT_MAX_CHARS) return text;
  return text.slice(0, TRANSCRIPT_MAX_CHARS - 1) + "…";
}

async function ensureThread(
  threadId: number | null,
  user: AuthUser,
): Promise<number> {
  if (threadId != null && Number.isFinite(threadId)) {
    const [row] = await db
      .select()
      .from(chatThreadsTable)
      .where(
        and(
          eq(chatThreadsTable.id, threadId),
          eq(chatThreadsTable.businessId, user.businessId!),
          eq(chatThreadsTable.userId, user.id),
        ),
      )
      .limit(1);
    if (row) return row.id;
  }
  const [created] = await db
    .insert(chatThreadsTable)
    .values({
      businessId: user.businessId!,
      userId: user.id,
      title: "New conversation",
    })
    .returning();
  return created.id;
}

type PendingFunctionCall = {
  callId: string;
  name: string;
  argBuf: string;
  itemId: string;
  responseId: string | null;
};

type WsExt = WsWebSocket & { _superseded?: boolean };

// ──────────────────────────────────────────────────────────────────
// Voice session manager (in-memory, keyed by voiceSessionId)
// ──────────────────────────────────────────────────────────────────

class VoiceConversation {
  readonly id: string;
  readonly user: AuthUser;
  readonly apiKey: string;
  readonly model: string;
  threadId: number;
  client: WsExt | null = null;
  upstream: WsWebSocket | null = null;
  closed = false;
  pending = new Map<string, PendingFunctionCall>();
  persistInFlight: Promise<void> | null = null;
  currentUserTranscript = "";
  currentAssistantTranscript = "";
  currentResponseId: string | null = null;
  cancelledResponseIds = new Set<string>();
  toolCalls: ChatToolCallRecord[] = [];
  toolResults: ChatToolResultRecord[] = [];
  uiBlocks: ChatUiBlockRecord[] = [];
  nextStepId = 1;
  toolCtxAbort = new AbortController();

  // Lifecycle/timers
  graceTimer: NodeJS.Timeout | null = null;
  pingInterval: NodeJS.Timeout | null = null;
  idleTimer: NodeJS.Timeout | null = null;
  lastUpstreamActivity = Date.now();
  upstreamReconnectAttempts = 0;
  isFirstTurn = true;

  constructor(opts: {
    id: string;
    user: AuthUser;
    apiKey: string;
    model: string;
    threadId: number;
  }) {
    this.id = opts.id;
    this.user = opts.user;
    this.apiKey = opts.apiKey;
    this.model = opts.model;
    this.threadId = opts.threadId;
  }

  attachClient(ws: WsExt, isReconnect: boolean) {
    // Cancel any in-flight grace shutdown — the user is back.
    if (this.graceTimer) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
    // If a previous client socket exists, mark it superseded BEFORE closing
    // so its onclose handler doesn't trigger grace/shutdown for the new one.
    if (this.client && this.client !== ws) {
      const prev = this.client;
      prev._superseded = true;
      try {
        prev.close(1000, "superseded");
      } catch {
        // ignore
      }
    }
    this.client = ws;
    ws.on("message", (raw, isBinary) => {
      if (isBinary) {
        // Raw PCM16 frame from the browser → forward to OpenAI Realtime as
        // a single base64-encoded input_audio_buffer.append event (their
        // wire format is JSON+base64; ours is binary on the browser leg).
        const buf = Buffer.isBuffer(raw)
          ? raw
          : Array.isArray(raw)
            ? Buffer.concat(raw)
            : Buffer.from(raw as ArrayBuffer);
        const up = this.upstream;
        if (up && up.readyState === WsWebSocket.OPEN) {
          up.send(
            JSON.stringify({
              type: "input_audio_buffer.append",
              audio: buf.toString("base64"),
            }),
          );
        }
        return;
      }
      this.onClientControlMessage(raw.toString());
    });
    ws.on("close", () => this.onClientClose(ws));
    ws.on("error", (err) => {
      logger.warn({ err: String(err), sid: this.id }, "voice: client ws error");
    });

    this.sendToClient({
      type: "ready",
      sessionId: this.id,
      threadId: this.threadId,
      reconnected: isReconnect,
    });

    if (!this.upstream || this.upstream.readyState !== WsWebSocket.OPEN) {
      this.connectUpstream(0);
    }
  }

  private onClientClose(which: WsExt) {
    if (which !== this.client) return; // stale/superseded
    if (which._superseded) return;
    this.client = null;
    if (this.closed) return;
    // Start 30s grace — keep upstream alive in case the user reconnects.
    this.graceTimer = setTimeout(() => {
      this.graceTimer = null;
      logger.info({ sid: this.id }, "voice: grace expired, shutting down");
      this.shutdown("grace_expired");
    }, RECONNECT_GRACE_MS);
  }

  private connectUpstream(attempt: number) {
    if (this.closed) return;
    const url = realtimeUrlFor(this.model);
    logger.info({ sid: this.id, model: this.model, attempt }, "voice: connecting upstream");
    const up = new WsWebSocket(url, {
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "OpenAI-Beta": "realtime=v1",
      },
    });
    this.upstream = up;

    up.on("open", () => {
      this.upstreamReconnectAttempts = 0;
      this.lastUpstreamActivity = Date.now();
      this.startTimers();
      this.sendSessionConfig();
    });
    up.on("message", (raw) => {
      this.lastUpstreamActivity = Date.now();
      this.onUpstreamMessage(raw.toString());
    });
    up.on("pong", () => {
      this.lastUpstreamActivity = Date.now();
    });
    up.on("close", (code, reason) => {
      logger.info(
        { sid: this.id, code, reason: reason.toString() },
        "voice: upstream closed",
      );
      this.stopTimers();
      if (this.closed) return;
      this.scheduleReconnect();
    });
    up.on("error", (err) => {
      logger.warn({ err: String(err), sid: this.id }, "voice: upstream error");
      // close handler will fire next; don't double-schedule here.
    });
  }

  private scheduleReconnect() {
    if (this.closed) return;
    if (this.upstreamReconnectAttempts >= MAX_UPSTREAM_RECONNECTS) {
      logger.warn({ sid: this.id }, "voice: upstream reconnect attempts exhausted");
      this.sendToClient({
        type: "error",
        message: "Voice connection lost (upstream unavailable)",
      });
      this.shutdown("upstream_dead");
      return;
    }
    const next = this.upstreamReconnectAttempts++;
    const delay = Math.min(16_000, 1000 * 2 ** next);
    setTimeout(() => this.connectUpstream(next + 1), delay);
  }

  private startTimers() {
    this.stopTimers();
    this.pingInterval = setInterval(() => {
      const up = this.upstream;
      if (!up || up.readyState !== WsWebSocket.OPEN) return;
      try {
        up.ping();
      } catch {
        // ignore
      }
    }, PING_INTERVAL_MS);
    this.idleTimer = setInterval(() => {
      if (Date.now() - this.lastUpstreamActivity > IDLE_TIMEOUT_MS) {
        logger.info({ sid: this.id }, "voice: idle timeout");
        this.shutdown("idle_timeout");
      }
    }, PING_INTERVAL_MS);
  }

  private stopTimers() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (this.idleTimer) {
      clearInterval(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private sendSessionConfig() {
    if (!this.upstream) return;
    this.upstream.send(
      JSON.stringify({
        type: "session.update",
        session: {
          modalities: ["audio", "text"],
          instructions: AGENT_SYSTEM_PROMPT + VOICE_AGENT_SYSTEM_PROMPT_SUFFIX,
          voice: REALTIME_VOICE,
          input_audio_format: "pcm16",
          output_audio_format: "pcm16",
          input_audio_transcription: { model: TRANSCRIBE_MODEL },
          // Server VAD detects speech boundaries; we orchestrate response.create
          // explicitly on speech_stopped so we can correlate response_id with
          // turns and run cancellation cleanly.
          turn_detection: {
            type: "server_vad",
            threshold: 0.5,
            prefix_padding_ms: 300,
            silence_duration_ms: 500,
            create_response: false,
          },
          tools: toRealtimeTools(),
          tool_choice: "auto",
        },
      }),
    );
  }

  private onClientControlMessage(raw: string) {
    const msg = safeParse(raw);
    if (!msg) return;
    const up = this.upstream;
    if (!up || up.readyState !== WsWebSocket.OPEN) return;
    if (msg.type === "interrupt") {
      this.handleInterrupt();
    } else if (msg.type === "text" && typeof msg.text === "string") {
      up.send(
        JSON.stringify({
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [{ type: "input_text", text: msg.text }],
          },
        }),
      );
      up.send(JSON.stringify({ type: "response.create" }));
    } else if (msg.type === "end") {
      this.shutdown("client_end");
    }
  }

  private handleInterrupt() {
    const up = this.upstream;
    if (!up) return;
    // Only ask OpenAI to cancel a response when we still believe one is in
    // flight AND we haven't already cancelled it. Sending response.cancel
    // when no response is active triggers a benign-but-noisy
    // "cancellation_failed: no active response found" error from OpenAI
    // (their server VAD also auto-interrupts on speech_started, racing us).
    const id = this.currentResponseId;
    if (id && !this.cancelledResponseIds.has(id)) {
      this.cancelledResponseIds.add(id);
      try {
        up.send(JSON.stringify({ type: "response.cancel" }));
      } catch {
        // ignore
      }
    }
    // Always flush the input buffer so the user's own voice doesn't echo
    // back into the next response.
    try {
      up.send(JSON.stringify({ type: "input_audio_buffer.clear" }));
    } catch {
      // ignore
    }
  }

  private clearResponseTracking(finishedId: string | null) {
    if (!finishedId) {
      this.currentResponseId = null;
      return;
    }
    if (this.currentResponseId === finishedId) this.currentResponseId = null;
    this.cancelledResponseIds.delete(finishedId);
  }

  private onUpstreamMessage(raw: string) {
    let evt: Record<string, unknown>;
    try {
      evt = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    const t = String(evt["type"] ?? "");
    const evtResponseId =
      typeof evt["response_id"] === "string" ? (evt["response_id"] as string) : null;

    switch (t) {
      case "response.created": {
        const resp = evt["response"] as { id?: string } | undefined;
        if (resp?.id) this.currentResponseId = resp.id;
        break;
      }
      case "response.audio.delta": {
        if (evtResponseId && this.cancelledResponseIds.has(evtResponseId)) break;
        const delta = String(evt["delta"] ?? "");
        if (delta) this.sendBinaryToClient(Buffer.from(delta, "base64"));
        break;
      }
      case "response.audio_transcript.delta": {
        if (evtResponseId && this.cancelledResponseIds.has(evtResponseId)) break;
        const delta = String(evt["delta"] ?? "");
        if (delta) {
          this.currentAssistantTranscript += delta;
          this.sendToClient({ type: "assistant_delta", text: delta });
        }
        break;
      }
      case "response.audio_transcript.done": {
        if (evtResponseId && this.cancelledResponseIds.has(evtResponseId)) break;
        const transcript = String(evt["transcript"] ?? this.currentAssistantTranscript);
        if (transcript) this.sendToClient({ type: "assistant_done", text: transcript });
        break;
      }
      case "conversation.item.input_audio_transcription.completed": {
        const text = String(evt["transcript"] ?? "");
        if (text) {
          this.currentUserTranscript = text;
          this.sendToClient({ type: "user_transcript", text });
        }
        break;
      }
      case "response.function_call_arguments.delta": {
        const callId = String(evt["call_id"] ?? "");
        const itemId = String(evt["item_id"] ?? "");
        const delta = String(evt["delta"] ?? "");
        if (!callId) break;
        let p = this.pending.get(callId);
        if (!p) {
          p = { callId, name: "", argBuf: "", itemId, responseId: evtResponseId };
          this.pending.set(callId, p);
        }
        p.argBuf += delta;
        break;
      }
      case "response.output_item.added": {
        const item = evt["item"] as
          | { id?: string; type?: string; name?: string; call_id?: string }
          | undefined;
        if (item?.type === "function_call" && item.call_id) {
          let p = this.pending.get(item.call_id);
          if (!p) {
            p = {
              callId: item.call_id,
              name: item.name ?? "",
              argBuf: "",
              itemId: item.id ?? "",
              responseId: evtResponseId,
            };
            this.pending.set(item.call_id, p);
          } else {
            if (item.name) p.name = item.name;
            if (item.id) p.itemId = item.id;
            if (evtResponseId) p.responseId = evtResponseId;
          }
        }
        break;
      }
      case "response.function_call_arguments.done": {
        const callId = String(evt["call_id"] ?? "");
        const name = String(evt["name"] ?? "");
        const args = String(evt["arguments"] ?? "");
        const itemId = String(evt["item_id"] ?? "");
        if (!callId) break;
        let p = this.pending.get(callId);
        if (!p) {
          p = { callId, name: name || "", argBuf: "", itemId, responseId: evtResponseId };
          this.pending.set(callId, p);
        }
        if (name) p.name = name;
        if (args) p.argBuf = args;
        if (!p.name) {
          logger.warn({ callId, sid: this.id }, "voice: function_call.done without tool name");
          this.pending.delete(callId);
          break;
        }
        // Skip dispatch if this tool call belongs to a cancelled response.
        if (p.responseId && this.cancelledResponseIds.has(p.responseId)) {
          this.pending.delete(callId);
          break;
        }
        void this.executeToolAndRespond(p);
        break;
      }
      case "response.done":
      case "response.cancelled":
      case "response.failed":
      case "response.incomplete": {
        const resp = evt["response"] as { id?: string } | undefined;
        const finishedId = resp?.id ?? evtResponseId;
        const wasCancelled =
          t !== "response.done" ||
          (finishedId !== null && this.cancelledResponseIds.has(finishedId));
        if (wasCancelled) {
          // Cancelled / failed / incomplete turn: drop transcript/blocks
          // accumulated so far so they don't end up persisted as a phantom
          // message.
          this.currentAssistantTranscript = "";
          this.toolCalls = [];
          this.toolResults = [];
          this.uiBlocks = [];
          this.clearResponseTracking(finishedId);
        } else {
          this.clearResponseTracking(finishedId);
          void this.persistTurnIfNeeded();
        }
        break;
      }
      case "input_audio_buffer.speech_started": {
        // If the assistant is currently speaking, treat this as a user
        // interrupt: cancel the current upstream response and tell the client
        // to drop any queued audio chunks for that response.
        if (this.currentResponseId) this.handleInterrupt();
        this.sendToClient({ type: "speech_started" });
        break;
      }
      case "input_audio_buffer.speech_stopped": {
        this.sendToClient({ type: "speech_stopped" });
        // Surface a "thinking" state to the UI between speech_stopped and
        // the first assistant audio/transcript delta.
        this.sendToClient({ type: "thinking" });
        // Drive the response explicitly (we set create_response: false so
        // we own when the model starts speaking).
        try {
          this.upstream?.send(JSON.stringify({ type: "response.create" }));
        } catch {
          // ignore
        }
        break;
      }
      case "error": {
        const errObj = evt["error"] as
          | { message?: string; code?: string; type?: string }
          | undefined;
        const message = errObj?.message ?? "Realtime error";
        const code = errObj?.code ?? "";
        const type = errObj?.type ?? "";
        const lower = message.toLowerCase();
        // Swallow benign cancel-race errors: OpenAI's server VAD auto-cancels
        // the in-flight response when the user starts speaking, so our own
        // explicit response.cancel sometimes arrives after the response is
        // already gone. We log it but don't surface it to the user.
        const isCancelRace =
          code === "response_cancel_not_active" ||
          code === "cancellation_failed" ||
          type === "response_cancel_not_active" ||
          type === "cancellation_failed" ||
          lower.includes("no active response") ||
          lower.includes("cancellation failed");
        if (isCancelRace) {
          logger.info(
            { message, code, type, sid: this.id },
            "voice: ignored cancel-race error",
          );
          break;
        }
        logger.warn({ message, code, type, sid: this.id, raw: evt }, "voice: upstream error event");
        this.sendToClient({ type: "error", message });
        break;
      }
      default:
        break;
    }
  }

  private async executeToolAndRespond(p: PendingFunctionCall) {
    this.pending.delete(p.callId);
    if (!this.upstream) return;
    const tool = TOOLS_BY_NAME[p.name];
    const stepId = this.nextStepId++;
    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = p.argBuf ? (JSON.parse(p.argBuf) as Record<string, unknown>) : {};
    } catch {
      parsedArgs = {};
    }

    if (!tool) {
      const errPayload = JSON.stringify({ error: `Unknown tool: ${p.name}` });
      this.upstream.send(
        JSON.stringify({
          type: "conversation.item.create",
          item: { type: "function_call_output", call_id: p.callId, output: errPayload },
        }),
      );
      this.upstream.send(JSON.stringify({ type: "response.create" }));
      return;
    }

    const label = tool.humanLabel(parsedArgs);
    this.sendToClient({ type: "step", id: stepId, label, status: "running", tool: p.name });

    const ctx: ToolContext = {
      businessId: this.user.businessId!,
      userId: this.user.id,
      threadId: this.threadId,
      apiKey: this.apiKey,
      model: this.model,
      signal: this.toolCtxAbort.signal,
    };

    let resultObj: unknown;
    let errorMsg: string | null = null;
    let uiBlock: ChatUiBlockRecord | null = null;
    try {
      const out = await tool.execute(ctx, parsedArgs);
      resultObj = out.modelJson;
      if (out.uiBlock) {
        // ToolUiBlock and ChatUiBlockRecord share an identical structural
        // shape (kind union + payload). Assign through unknown to avoid an
        // unsafe `as` cast while keeping types honest.
        uiBlock = out.uiBlock as unknown as ChatUiBlockRecord;
        this.uiBlocks.push(uiBlock);
        this.sendToClient({ type: "ui_block", kind: uiBlock.kind, payload: uiBlock.payload });
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
      resultObj = { error: errorMsg };
    }

    this.toolCalls.push({ id: p.callId, name: p.name, args: parsedArgs });
    this.toolResults.push({
      id: p.callId,
      name: p.name,
      result: errorMsg ? null : resultObj,
      ...(errorMsg ? { error: errorMsg } : {}),
    });

    this.sendToClient({ type: "step", id: stepId, label, status: "done", tool: p.name });

    const sanitized = errorMsg
      ? { error: errorMsg }
      : stripOutreachBody(p.name, resultObj);
    const output = JSON.stringify(sanitized ?? {});
    this.upstream.send(
      JSON.stringify({
        type: "conversation.item.create",
        item: { type: "function_call_output", call_id: p.callId, output },
      }),
    );
    this.upstream.send(JSON.stringify({ type: "response.create" }));
  }

  private async persistTurnIfNeeded() {
    if (this.persistInFlight) {
      await this.persistInFlight;
      return;
    }
    const userText = truncateTranscript(this.currentUserTranscript.trim());
    const assistantText = truncateTranscript(this.currentAssistantTranscript.trim());
    const hasAny =
      userText.length > 0 ||
      assistantText.length > 0 ||
      this.toolCalls.length > 0 ||
      this.uiBlocks.length > 0;
    if (!hasAny) return;

    const snapshot = {
      userText,
      assistantText,
      toolCalls: this.toolCalls,
      toolResults: this.toolResults,
      uiBlocks: this.uiBlocks,
      isFirstTurn: this.isFirstTurn,
    };
    this.currentUserTranscript = "";
    this.currentAssistantTranscript = "";
    this.toolCalls = [];
    this.toolResults = [];
    this.uiBlocks = [];
    this.isFirstTurn = false;

    this.persistInFlight = this.persistSnapshot(snapshot).finally(() => {
      this.persistInFlight = null;
    });
    await this.persistInFlight;
  }

  private async persistSnapshot(snap: {
    userText: string;
    assistantText: string;
    toolCalls: ChatToolCallRecord[];
    toolResults: ChatToolResultRecord[];
    uiBlocks: ChatUiBlockRecord[];
    isFirstTurn: boolean;
  }) {
    try {
      if (snap.userText) {
        await db.insert(chatMessagesTable).values({
          threadId: this.threadId,
          businessId: this.user.businessId!,
          role: "user",
          content: snap.userText,
          metadataJson: { source: "voice" },
        });
      }
      // Skip empty assistant rows (interrupted/cancelled turns where no
      // transcript, tool call, or UI block landed).
      const hasAssistantContent =
        snap.assistantText.length > 0 ||
        snap.toolCalls.length > 0 ||
        snap.toolResults.length > 0 ||
        snap.uiBlocks.length > 0;
      if (hasAssistantContent) {
        await db.insert(chatMessagesTable).values({
          threadId: this.threadId,
          businessId: this.user.businessId!,
          role: "assistant",
          content: snap.assistantText,
          toolCallsJson: snap.toolCalls.length > 0 ? snap.toolCalls : null,
          toolResultsJson: snap.toolResults.length > 0 ? snap.toolResults : null,
          uiBlocksJson: snap.uiBlocks.length > 0 ? snap.uiBlocks : null,
          metadataJson: { source: "voice" },
        });
      }
      await db
        .update(chatThreadsTable)
        .set({ updatedAt: new Date() })
        .where(eq(chatThreadsTable.id, this.threadId));

      // Auto-title on the very first turn, mirroring the text chat path.
      if (snap.isFirstTurn && snap.userText) {
        const [thread] = await db
          .select({ title: chatThreadsTable.title })
          .from(chatThreadsTable)
          .where(eq(chatThreadsTable.id, this.threadId))
          .limit(1);
        if (
          thread &&
          (thread.title === "New conversation" || thread.title === "Voice conversation")
        ) {
          await db
            .update(chatThreadsTable)
            .set({ title: deriveTitleFromUserMessage(snap.userText) })
            .where(eq(chatThreadsTable.id, this.threadId));
        }
      }
    } catch (err) {
      logger.warn({ err: String(err), threadId: this.threadId, sid: this.id }, "voice: persist failed");
    }
  }

  sendToClient(payload: Record<string, unknown>) {
    if (this.closed) return;
    const c = this.client;
    if (!c || c.readyState !== WsWebSocket.OPEN) return;
    try {
      c.send(JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  sendBinaryToClient(buf: Buffer) {
    if (this.closed) return;
    const c = this.client;
    if (!c || c.readyState !== WsWebSocket.OPEN) return;
    try {
      c.send(buf, { binary: true });
    } catch {
      // ignore
    }
  }

  shutdown(reason: string) {
    if (this.closed) return;
    this.closed = true;
    this.toolCtxAbort.abort();
    this.stopTimers();
    if (this.graceTimer) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
    void this.persistTurnIfNeeded();
    try {
      this.sendToClient({ type: "closed", reason });
    } catch {
      // ignore
    }
    try {
      this.upstream?.close();
    } catch {
      // ignore
    }
    try {
      this.client?.close();
    } catch {
      // ignore
    }
    sessions.delete(this.id);
  }
}

const sessions = new Map<string, VoiceConversation>();

// ──────────────────────────────────────────────────────────────────
// HTTP upgrade handler
// ──────────────────────────────────────────────────────────────────

export function attachVoiceWebSocket(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    try {
      const url = new URL(req.url ?? "", "http://placeholder");
      if (url.pathname !== "/ws/voice") {
        // Spec: any non-/ws/voice upgrade on this server is unexpected and
        // must be destroyed (we own the only WS endpoint here).
        try {
          socket.destroy();
        } catch {
          // ignore
        }
        return;
      }

      void (async () => {
        const user = await authenticateUpgrade(req);
        if (!user || user.businessId == null) {
          socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
          socket.destroy();
          return;
        }
        if (
          user.role !== "superadmin" &&
          !user.allowedModules.includes("recruitment")
        ) {
          socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
          socket.destroy();
          return;
        }
        const cred = await getActiveCredential(user.businessId);
        if (!cred || cred.provider !== "openai") {
          socket.write("HTTP/1.1 412 Precondition Failed\r\n\r\n");
          socket.destroy();
          return;
        }
        const apiKey = decryptSecret(cred.encryptedApiKey);
        const model = isRealtimeModel(cred.model) ? cred.model : DEFAULT_REALTIME_MODEL;

        // Accept both `voiceSessionId` (spec) and `sessionId` (legacy) for
        // resume — the client may use either name.
        const requestedSessionId =
          url.searchParams.get("voiceSessionId") ??
          url.searchParams.get("sessionId") ??
          null;
        const requestedThread = Number(url.searchParams.get("threadId"));

        // Resume path: if a valid sessionId is supplied AND it belongs to
        // the same authenticated user/business, re-attach.
        let existing: VoiceConversation | null = null;
        if (requestedSessionId) {
          const candidate = sessions.get(requestedSessionId);
          if (
            candidate &&
            !candidate.closed &&
            candidate.user.id === user.id &&
            candidate.user.businessId === user.businessId
          ) {
            existing = candidate;
          }
        }

        const threadId = existing
          ? existing.threadId
          : await ensureThread(
              Number.isFinite(requestedThread) ? requestedThread : null,
              user,
            );

        wss.handleUpgrade(req, socket, head, (ws) => {
          const wsExt = ws as WsExt;
          if (existing) {
            existing.attachClient(wsExt, true);
          } else {
            const conv = new VoiceConversation({
              id: randomUUID(),
              user,
              apiKey,
              model,
              threadId,
            });
            sessions.set(conv.id, conv);
            conv.attachClient(wsExt, false);
          }
        });
      })();
    } catch (err) {
      logger.warn({ err: String(err) }, "voice upgrade failed");
      try {
        socket.destroy();
      } catch {
        // ignore
      }
    }
  });
}
