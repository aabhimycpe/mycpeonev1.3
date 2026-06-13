import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatHook, UiBlock } from "./use-dashboard-chat";

export type VoiceState =
  | "idle"
  | "connecting"
  | "listening"
  | "user_speaking"
  | "thinking"
  | "assistant_speaking"
  | "error";

const SAMPLE_RATE = 24000;
const CAPTURE_BUFFER_SIZE = 4096;
const MAX_RECONNECT_ATTEMPTS = 5;

function floatTo16BitPCM(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function downsampleBuffer(buffer: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (toRate === fromRate) return buffer;
  const ratio = fromRate / toRate;
  const newLen = Math.floor(buffer.length / ratio);
  const out = new Float32Array(newLen);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < newLen) {
    const nextOffsetBuffer = Math.floor((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    out[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return out;
}

export type VoiceSessionAPI = {
  state: VoiceState;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
  isActive: boolean;
};

export function useVoiceSession(chat: ChatHook): VoiceSessionAPI {
  const [state, setState] = useState<VoiceState>("idle");
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const micStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const captureNodeRef = useRef<ScriptProcessorNode | null>(null);
  const captureSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const muteSinkRef = useRef<GainNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextPlaybackTimeRef = useRef<number>(0);
  const stopRequestedRef = useRef<boolean>(false);
  const sessionClosedByServerRef = useRef<boolean>(false);
  const reconnectAttemptsRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const assistantStartedRef = useRef<boolean>(false);

  const cleanupAudio = useCallback(() => {
    try {
      captureNodeRef.current?.disconnect();
    } catch {
      // ignore
    }
    captureNodeRef.current = null;
    try {
      captureSourceRef.current?.disconnect();
    } catch {
      // ignore
    }
    captureSourceRef.current = null;
    try {
      muteSinkRef.current?.disconnect();
    } catch {
      // ignore
    }
    muteSinkRef.current = null;
    try {
      void captureCtxRef.current?.close();
    } catch {
      // ignore
    }
    captureCtxRef.current = null;
    try {
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    micStreamRef.current = null;
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current.clear();
    try {
      void playbackCtxRef.current?.close();
    } catch {
      // ignore
    }
    playbackCtxRef.current = null;
    nextPlaybackTimeRef.current = 0;
    assistantStartedRef.current = false;
  }, []);

  const teardown = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    cleanupAudio();
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;
    // Drop any in-flight ghost listening bubble whenever we tear down.
    chat.voiceClearGhostUser();
  }, [cleanupAudio, chat]);

  const stop = useCallback(() => {
    if (state === "idle") return;
    stopRequestedRef.current = true;
    sessionStorage.removeItem("voiceSessionId");
    try {
      wsRef.current?.send(JSON.stringify({ type: "end" }));
    } catch {
      // ignore
    }
    teardown();
    chat.voiceSetAnnouncer("Voice mode ended");
    setState("idle");
  }, [state, teardown, chat]);

  const playAudioFrame = useCallback((int16: Int16Array) => {
    const ctx = playbackCtxRef.current;
    if (!ctx) return;
    if (int16.length === 0) return;
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / (int16[i] < 0 ? 0x8000 : 0x7fff);
    }
    const buffer = ctx.createBuffer(1, float32.length, SAMPLE_RATE);
    buffer.copyToChannel(float32, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const now = ctx.currentTime;
    const start = Math.max(now, nextPlaybackTimeRef.current);
    source.start(start);
    nextPlaybackTimeRef.current = start + buffer.duration;
    activeSourcesRef.current.add(source);
    source.onended = () => activeSourcesRef.current.delete(source);
  }, []);

  // Forward declaration: connect() and openSocket() reference each other for
  // the reconnect path. We use refs so the closure captured by ws.onclose
  // always sees the latest function.
  const openSocketRef = useRef<((isReconnect: boolean) => Promise<void>) | null>(null);

  const scheduleReconnect = useCallback(() => {
    if (stopRequestedRef.current || sessionClosedByServerRef.current) return;
    if (reconnectAttemptsRef.current >= MAX_RECONNECT_ATTEMPTS) {
      setError("Voice connection lost");
      setState("error");
      return;
    }
    const attempt = reconnectAttemptsRef.current++;
    const delay = Math.min(16_000, 1000 * 2 ** attempt);
    reconnectTimerRef.current = setTimeout(() => {
      reconnectTimerRef.current = null;
      void openSocketRef.current?.(true);
    }, delay);
  }, []);

  const openSocket = useCallback(
    async (isReconnect: boolean) => {
      // Acquire mic + audio contexts only on the initial open, not on reconnect
      // (the user already granted permission and we don't want to flash the
      // browser permission UI again).
      if (!isReconnect) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          micStreamRef.current = stream;
        } catch (err) {
          setError(
            err instanceof Error
              ? `Microphone access denied: ${err.message}`
              : "Microphone access denied",
          );
          setState("error");
          return;
        }

        const playbackCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
        playbackCtxRef.current = playbackCtx;
        nextPlaybackTimeRef.current = 0;

        const captureCtx = new AudioContext();
        captureCtxRef.current = captureCtx;
        const source = captureCtx.createMediaStreamSource(micStreamRef.current!);
        captureSourceRef.current = source;
        const processor = captureCtx.createScriptProcessor(CAPTURE_BUFFER_SIZE, 1, 1);
        captureNodeRef.current = processor;
        // ScriptProcessorNode only runs onaudioprocess when connected to a
        // destination, but we don't want monitor-into-speakers (echo). Route
        // through a muted gain node.
        const muteSink = captureCtx.createGain();
        muteSink.gain.value = 0;
        muteSink.connect(captureCtx.destination);
        muteSinkRef.current = muteSink;
      }

      const wsScheme = window.location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams();
      if (chat.threadId) params.set("threadId", String(chat.threadId));
      const resumeId = sessionStorage.getItem("voiceSessionId");
      if (resumeId) params.set("voiceSessionId", resumeId);
      const qs = params.toString();
      const ws = new WebSocket(
        `${wsScheme}//${window.location.host}/ws/voice${qs ? "?" + qs : ""}`,
      );
      wsRef.current = ws;
      ws.binaryType = "arraybuffer";

      const processor = captureNodeRef.current;
      const captureCtx = captureCtxRef.current;
      const source = captureSourceRef.current;
      const muteSink = muteSinkRef.current;
      if (!processor || !captureCtx || !source || !muteSink) return;

      processor.onaudioprocess = (event) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const channel = event.inputBuffer.getChannelData(0);
        const downsampled = downsampleBuffer(channel, captureCtx.sampleRate, SAMPLE_RATE);
        const pcm16 = floatTo16BitPCM(downsampled);
        if (pcm16.length === 0) return;
        try {
          // Binary PCM16 frame, no JSON envelope.
          ws.send(pcm16.buffer);
        } catch {
          // ignore transient send errors
        }
      };

      ws.onopen = () => {
        // Wait for "ready" event before going live.
      };

      ws.onerror = () => {
        // The close handler runs next and decides whether to reconnect.
      };

      ws.onclose = (ev) => {
        try {
          source.disconnect();
          processor.disconnect();
        } catch {
          // ignore
        }
        if (stopRequestedRef.current || sessionClosedByServerRef.current) {
          teardown();
          setState((s) => (s === "error" ? s : "idle"));
          return;
        }
        if (ev.code === 1008 || ev.code === 1011 || ev.code === 4012) {
          // Auth / configuration failure — don't retry blindly.
          sessionStorage.removeItem("voiceSessionId");
          setError("Voice mode is not configured for this workspace");
          setState("error");
          teardown();
          return;
        }
        // Transient disconnect → reconnect with same voiceSessionId.
        setState("connecting");
        scheduleReconnect();
      };

      ws.onmessage = (ev) => {
        // Binary frames are PCM16 audio playback chunks.
        if (ev.data instanceof ArrayBuffer) {
          if (!assistantStartedRef.current) {
            assistantStartedRef.current = true;
            chat.voiceStartAssistant();
          }
          chat.voiceSetAnnouncer("Speaking");
          setState("assistant_speaking");
          playAudioFrame(new Int16Array(ev.data));
          return;
        }
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(typeof ev.data === "string" ? ev.data : "");
        } catch {
          return;
        }
        const type = String(msg["type"] ?? "");
        switch (type) {
          case "ready": {
            reconnectAttemptsRef.current = 0;
            source.connect(processor);
            processor.connect(muteSink);
            if (typeof msg["threadId"] === "number") {
              chat.voiceSetThreadId(msg["threadId"] as number);
            }
            if (typeof msg["sessionId"] === "string") {
              sessionStorage.setItem("voiceSessionId", msg["sessionId"] as string);
            }
            chat.voiceSetAnnouncer("Listening");
            setState("listening");
            break;
          }
          case "speech_started": {
            for (const node of activeSourcesRef.current) {
              try {
                node.stop();
              } catch {
                // ignore
              }
            }
            activeSourcesRef.current.clear();
            nextPlaybackTimeRef.current = 0;
            try {
              ws.send(JSON.stringify({ type: "interrupt" }));
            } catch {
              // ignore
            }
            chat.voiceShowGhostUser();
            chat.voiceSetAnnouncer("Listening");
            setState("user_speaking");
            break;
          }
          case "speech_stopped": {
            chat.voiceSetAnnouncer("Processing");
            setState("listening");
            break;
          }
          case "thinking": {
            chat.voiceSetAnnouncer("Thinking");
            setState("thinking");
            break;
          }
          case "user_transcript": {
            const text = String(msg["text"] ?? "");
            if (text) chat.voiceAppendUser(text);
            assistantStartedRef.current = false;
            break;
          }
          case "assistant_delta": {
            const text = String(msg["text"] ?? "");
            if (text) {
              if (!assistantStartedRef.current) {
                assistantStartedRef.current = true;
                chat.voiceStartAssistant();
              }
              chat.voiceAppendAssistantDelta(text);
            }
            break;
          }
          case "assistant_done": {
            const text = String(msg["text"] ?? "");
            chat.voiceFinalizeAssistant(text || undefined);
            assistantStartedRef.current = false;
            chat.voiceSetAnnouncer("Listening");
            setState("listening");
            break;
          }
          case "step": {
            const id = Number(msg["id"]);
            const label = String(msg["label"] ?? "");
            const status = msg["status"] === "done" ? "done" : "running";
            const tool = typeof msg["tool"] === "string" ? (msg["tool"] as string) : undefined;
            if (Number.isFinite(id) && label) {
              if (!assistantStartedRef.current) {
                assistantStartedRef.current = true;
                chat.voiceStartAssistant();
              }
              chat.voiceAppendStep({ id, label, status, tool });
            }
            break;
          }
          case "ui_block": {
            const kind = String(msg["kind"] ?? "");
            const payload = msg["payload"] as unknown;
            if (
              kind === "candidates" ||
              kind === "comparison" ||
              kind === "outreach" ||
              kind === "clarify" ||
              kind === "candidate_detail" ||
              kind === "candidate_resume" ||
              kind === "file_artifact"
            ) {
              if (!assistantStartedRef.current) {
                assistantStartedRef.current = true;
                chat.voiceStartAssistant();
              }
              chat.voiceAppendUiBlock({ kind, payload } as UiBlock);
            }
            break;
          }
          case "error": {
            setError(String(msg["message"] ?? "Voice error"));
            chat.voiceClearGhostUser();
            chat.voiceSetAnnouncer("Voice error");
            break;
          }
          case "closed": {
            // Server explicitly closed the session — don't reconnect.
            sessionClosedByServerRef.current = true;
            sessionStorage.removeItem("voiceSessionId");
            chat.voiceClearGhostUser();
            chat.voiceSetAnnouncer("Voice mode ended");
            break;
          }
        }
      };
    },
    [chat, playAudioFrame, scheduleReconnect, teardown],
  );

  // Keep ref pointing at the latest openSocket so scheduleReconnect's
  // setTimeout callback resolves to the current closure.
  useEffect(() => {
    openSocketRef.current = openSocket;
  }, [openSocket]);

  const start = useCallback(async () => {
    if (
      state === "connecting" ||
      state === "listening" ||
      state === "user_speaking" ||
      state === "assistant_speaking"
    ) {
      return;
    }
    setError(null);
    setState("connecting");
    stopRequestedRef.current = false;
    sessionClosedByServerRef.current = false;
    reconnectAttemptsRef.current = 0;
    await openSocket(false);
  }, [state, openSocket]);

  // Escape key ends voice mode.
  useEffect(() => {
    if (state === "idle" || state === "error") return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        stop();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [state, stop]);

  // Unmount: mark stop FIRST so the ws.onclose handler doesn't trigger a
  // zombie reconnect after the component has gone away (e.g. user navigated
  // off /dashboard mid-call).
  useEffect(() => {
    return () => {
      stopRequestedRef.current = true;
      teardown();
    };
  }, [teardown]);

  return {
    state,
    error,
    start,
    stop,
    isActive: state !== "idle" && state !== "error",
  };
}
