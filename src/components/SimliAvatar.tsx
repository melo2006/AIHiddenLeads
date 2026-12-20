import "@/lib/ensureWebSocketUrlString";
import { installWebSocketUrlStringShim } from "@/lib/ensureWebSocketUrlString";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";
import { SimliClient, LogLevel } from "simli-client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { pcm24kTo16k, type VideoAvatar } from "../../supabase/functions/_shared/video-avatar";
import { PERSONAS, ASPEN_PORTRAIT_FACE_ID, type PersonaId } from "../../supabase/functions/_shared/personas";
import { startChromaKey, chromaKeyProfileForPersona } from "@/lib/chromaKey";
import { clampPlaybackVolume } from "@/lib/playbackVolume";
import { applySinkIdToElement } from "@/lib/speakerOutput";
import { PairedPlayout, pairedSoundAudible, type PairedPlaybackLevel } from "@/lib/pairedPlayout";
import { faceActivationReady } from "@/lib/avatarAudioTransition";
import { faceClientEventDiag, faceStartAttemptDiag } from "@/lib/faceWatchdog";
import { starveSimliStreamAudio, simliAudioTrackState, type SimliStreamAudioOutcome } from "@/lib/simliStreamAudio";
import type { PlayoutDiagSnapshot, PlayoutPath } from "@/lib/playoutDiag";

export interface SimliAvatarHandle {
  /** Resolves true once the face is on screen; false (with a visible reason) when Simli refuses or fails.
   *  `maxAttempts` bounds the internal startup-timeout retries for THIS
   *  call (default MAX_VIDEO_ATTEMPTS): the persona pre-stage passes 1
   *  so its settle is the REAL settle of a single attempt — the old
   *  default let one start() run 30–60 s+ of invisible retries while
   *  the client's bounded watch raced it at 10 s and manufactured a
   *  false failure verdict (voice-first batch, 2026-11-10). */
  start: (options?: { silent?: boolean; maxAttempts?: number }) => Promise<boolean>;
  /** Live state query (voice-first batch, 2026-11-10): a synchronous
   *  snapshot of this instance — whether it reports live, whether a
   *  frame is actually displayed, whether a start() is in flight, and
   *  whether the last start failed. The pre-stage watch polls it
   *  (readiness becomes observable instead of a single raced promise)
   *  and the cut-over samples it so a face that came live after its
   *  readiness record was orphaned can still attach. Optional: handles
   *  predating the query simply don't answer. */
  liveness?: () => { live: boolean; displayedFrame: boolean; starting: boolean; failed: boolean; failureReason: string | null };
  /** Frame-advancement probe (handoff face revival, 2026-11-24): a
   *  monotonically increasing count of the frames this instance's
   *  video element has actually DISPLAYED — the playback-quality
   *  total where the platform exposes it, the element's playhead
   *  (ms) as the fallback. A frozen face (the preserved last frame
   *  after a handoff leg) reads a counter that never moves even
   *  though liveness() still shows a displayed frame, which is why
   *  the return probe samples THIS instead of the liveness flags.
   *  Null when nothing is readable (no element / not ready).
   *  Optional: handles predating the probe simply don't answer. */
  frameCounter?: () => number | null;
  /** Call inside the visitor's tap: enables the paired voice of a silently prepared face.
   *  Resolves false when the face is NOT live (dead client / no audio
   *  stream) so callers can tell a silent no-op from a real activation
   *  (paired-audio guard, 2026-11-10); true once the live stream
   *  plays. (boolean | void: handles predating the signal resolve
   *  void, which callers treat as "no death reported", never as false.) */
  activate: () => Promise<boolean | void>;
  /** Sound-armed query (first-load silence fix, 2026-11-14): true when
   *  the paired playout is actually audible right now — the level asks
   *  for sound AND the carrying element (media tap playout, or the
   *  direct WebRTC element as fallback) is playing. A silently
   *  prepared face whose activation landed before it went live used to
   *  stay mute with no signal to the caller; activate() now RECORDS
   *  the sound request and the instance completes it when the face
   *  goes live, and this query lets the caller verify instead of
   *  assuming. Optional: handles predating the query don't answer. */
  soundArmed?: () => boolean;
  /** Playout telemetry snapshot (volume-stream fix, 2026-11-14): the
   *  audio graph as it stands right now — which path is audible, the
   *  tap's state and last refusal gate, the returned stream track's
   *  state. Optional: handles predating the query don't answer. */
  playoutSnapshot?: () => PlayoutDiagSnapshot;
  stop: () => void;
  /** Stops the session but keeps the last keyed frame on screen: the frozen
   * face covers the gap while a replacement instance mounts (avatar swap). */
  freeze?: () => void;
  /** Marks this instance as the one whose frozen frame stays visible; the
   * other instance clears its frame when IT freezes. */
  setFrameKeeper?: (keeper: boolean) => void;
  /** Planned-swap crossfade: dissolve this instance's painted frame out
   * over SWAP_CROSSFADE_MS (the incoming face dissolves in over it at
   * the same time). Purely visual — the session is already stopped by
   * freeze(); retire() afterwards clears what is left. */
  fadeOut?: () => void;
  /** Planned-swap retirement, called once the crossfade has landed:
   * stops the session AND clears any frame freeze() kept painted, so
   * the slot renders empty for its next use. */
  retire?: () => void;
  /** Persona cut-over audio sync: this instance was pre-staged SILENT
   *  (element muted, volume 0) and takes over as the audible face NOW.
   *  Applies, IN ORDER: the session's current mute state (so a visitor
   *  who muted the outgoing persona gets this one muted too), the
   *  session's selected speaker output (this instance's desired sink
   *  starts unset), then activate() — the designed unmute for a
   *  silently-started instance. Rejects with SOUND_BLOCKED when the
   *  platform refuses audible play() outside a user gesture. Resolves
   *  false when the face is NOT live (dead client / no audio stream) —
   *  the cut-over MUST abort on false while the outgoing persona's
   *  socket is still open (paired-audio guard, 2026-11-10); resolving
   *  true means a live stream was actually activated. */
  cutoverAudioSync?: (sync: { muted: boolean; deviceId: string | null; volume?: number }) => Promise<boolean>;
  /** Gemini's 24 kHz PCM16 chunk, base64. */
  sendPcm24k: (base64: string) => boolean;
  clear: () => void;
  setPlaybackMuted: (muted: boolean) => void;
  /** In-panel speaker volume (2026-11-13): the visitor's chosen level
   *  (0..1, default 1) for THIS instance's audio element. Applied at
   *  once and remembered, so every later unmute (start, activate,
   *  cut-over) restores the chosen level instead of unity — the paired
   *  Simli stream's element volume is the one lever the web platform
   *  guarantees for it (see lib/playbackVolume.ts). Mute still wins:
   *  while muted the element stays at 0 whatever the level is. */
  setPlaybackVolume?: (volume: number) => void;
  /** Speaker-output selection: retarget this element's audible stream via
   *  HTMLMediaElement.setSinkId ("" = platform default). Resolves true only
   *  when the platform actually applied it; the choice is remembered and
   *  re-applied at start()/activate() once the stream exists. */
  setOutputDevice?: (deviceId: string) => Promise<boolean>;
}
export interface SimliAvatarProps { avatar: VideoAvatar; agentId?: string; shareToken?: string; draft?: boolean; faceOverride?: string; inline?: boolean; unboxed?: boolean; onLiveChange?: (live: boolean) => void; /** Volume-stream fix (2026-11-14): 'muted' = local-first paired playout — this instance's returned stream audio is NEVER made audible (element held muted; the LiveKit audio publication is unsubscribed where the SDK internals allow, so no RTC audio receiver stays live in the page); the caller plays the Gemini voice through its local media-sink path instead, the shape proven media-classified on Android. Default 'audible' = the media-tap behavior. */ streamAudio?: "audible" | "muted"; /** Playout telemetry sink: fired at settle points (live, activation, starve outcome, tap transitions, stop) with a snapshot of the audio graph; the caller persists it to the voice session record. */ onPlayoutDiag?: (snapshot: PlayoutDiagSnapshot) => void; /** Face-diag sink (2026-12-14, lip-sync forensics F4): receives the faceDiag detail lines for this instance's post-live client death (ev=face-client) and per-attempt start outcomes (ev=face-start); the caller persists them to the voice session record at config.faceDiag. Wired on the main slot only — persona pre-stage faces report through the swap diag instead. */ onFaceDiag?: (detail: string) => void; /** Platform guide ('alex'): request the guide's fixed library face token instead of a tenant agent's face. */ guide?: "alex"; /** Persona pre-stage (avatar swap): start behind the live face — token request carries the persona selector + parent-session proof, and the element starts muted/hidden. */ persona?: "aspen" | "sara" | "alex" | "frank" | "latina" | "black-professional-lady" | "james" | "diego"; personaParentSessionId?: string; personaVisitorKey?: string; /** Example presenter (Frank batch): the main face of a solo-presenter demo — token request carries the persona + the PINNED example leadId instead of a parent session (the face starts concurrently with the parent authorization); simli-avatar authorizes it against its server-known presenter map. */ personaLeadId?: string; /** Client demo (2026-12-11): the main face of a /clients/:slug demo — the token request carries the leadId + clientDemo pair (the same pair the gemini-session mint sends), and simli-avatar resolves the face from the lead's OWN demo agent draft instead of the homepage snapshot. Only ever set together, only on the client-demo path. */ leadId?: string; clientDemo?: boolean; /** Pre-stage mode: mounted and live but not shown (opacity 0, no pointer events) until the cut-over reveals it. */ concealed?: boolean; /** Stacking layer inside the shared live box during a swap: the revealing/active face sits above the retiring frozen frame. */ layer?: number; }

const POSITION: Record<VideoAvatar["position"], string> = {
  "bottom-right": "bottom-28 right-3", "bottom-left": "bottom-28 left-3", "top-right": "top-20 right-3", "top-left": "top-20 left-3",
  center: "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
};
const SHAPE: Record<VideoAvatar["shape"], string> = { circle: "rounded-full", rounded: "rounded-3xl", square: "rounded-md" };

export const SOUND_BLOCKED = "Your browser blocked Aspen’s sound. Tap play to try again.";

/** A tiny silent WAV so the audio element can play (and be unlocked) before the stream exists. */
function silentWav() {
  const samples = 800, bytes = new Uint8Array(44 + samples * 2), view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i); };
  text(0, 'RIFF'); view.setUint32(4, 36 + samples * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, samples * 2, true);
  let binary = ''; bytes.forEach(b => { binary += String.fromCharCode(b); });
  return `data:audio/wav;base64,${btoa(binary)}`;
}

/**
 * Must run synchronously within the visitor's tap. Playing each element once under
 * the gesture unlocks it, so the later provider stream may start after a slow connect.
 */
export function unlockMediaElements(video: HTMLVideoElement, audio: HTMLAudioElement) {
  const attempt = (element: HTMLMediaElement) => { try { const result = element.play?.(); if (result && typeof result.catch === 'function') result.catch(() => {}); } catch { /* Best effort. */ } };
  try {
    if (!audio.srcObject && !audio.getAttribute('src')) audio.src = silentWav();
    attempt(audio);
  } catch { /* Best effort. */ }
  try {
    let placeholder: MediaStream | null = null;
    if (!video.srcObject) {
      const canvas = document.createElement('canvas'); canvas.width = 2; canvas.height = 2;
      const capture = (canvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream;
      if (typeof capture === 'function') { placeholder = capture.call(canvas, 1); video.srcObject = placeholder; }
    }
    attempt(video);
    // The unlock happens inside play(); drop the placeholder so readiness checks see only Simli's frames.
    if (placeholder && video.srcObject === placeholder) { video.srcObject = null; placeholder.getTracks().forEach(track => track.stop()); }
  } catch { /* Best effort. */ }
}

export const VIDEO_SLOW = "Aspen’s video is taking longer than usual to connect. Tap play to try again.";

/**
 * Bounded video-start attempts per start() call. Only a startup timeout (the provider
 * connect stalled, or no displayed frame arrived in time) is retried, always with a
 * fresh single-use token — a token is not a paid session until its stream connects.
 * Provider refusals/errors and browser sound blocks stay final, exactly as before.
 */
const MAX_VIDEO_ATTEMPTS = 3;
const videoTimeoutError = (message: string) => Object.assign(new Error(message), { videoTimeout: true });
const isVideoTimeout = (e: unknown) => (e as { videoTimeout?: boolean } | null)?.videoTimeout === true;

/**
 * Failures that mean the video itself could not start: a startup timeout (stalled
 * connect or no displayed frame) after the bounded retries, or the provider dropping
 * the session mid-startup. GeminiConversation degrades just these to a voice-only
 * call. Token refusals (4xx), SOUND_BLOCKED and cancels are NOT video-start
 * failures — they stay hard errors with no fallback.
 */
const VIDEO_START_FAILURE_MESSAGES: ReadonlySet<string> = new Set([
  'Video disconnected during startup',
  'Video connection failed',
  'Websocket Failed',
  'Connection Timed Out',
  'Too Many Retry Attempts Failed to connect',
]);
export const isVideoStartFailure = (e: unknown): boolean => {
  if (typeof e === 'string') return VIDEO_START_FAILURE_MESSAGES.has(e);
  if (!e || typeof e !== 'object') return false;
  const err = e as { videoTimeout?: unknown; message?: unknown };
  return err.videoTimeout === true || (typeof err.message === 'string' && VIDEO_START_FAILURE_MESSAGES.has(err.message));
};

/**
 * WHY a face start failed, in the small vocabulary the persona-swap
 * diagnostics persist (Sara pre-stage fix, 2026-11-23 — the
 * overnight findings' telemetry gap #2: the swap record carried
 * only 'failed', so a doorway face that failed two sessions in a
 * row could not be told apart — token refusal, stall, or provider
 * drop). Classified from the SAME signals start() already
 * distinguishes internally:
 *  - 'token-refused': the token endpoint refused (4xx, marked
 *    `final` by sessionToken — it never retries those);
 *  - 'timeout': a startup timeout (tagged videoTimeout) or the
 *    token leg never answering (VIDEO_SLOW after its retries);
 *  - 'provider-drop': the provider dropped/errored the session
 *    mid-startup (the VIDEO_START_FAILURE_MESSAGES set);
 *  - 'sound-blocked' / 'cancelled' / 'not-ready': the browser-side
 *    finals; 'unknown': anything else.
 */
export type FaceStartFailureReason = 'token-refused' | 'timeout' | 'provider-drop' | 'sound-blocked' | 'cancelled' | 'not-ready' | 'unknown';
export const classifyFaceStartFailure = (e: unknown): FaceStartFailureReason => {
  if (!e) return 'unknown';
  const err = e as { final?: unknown; videoTimeout?: unknown; message?: unknown };
  const msg = typeof err.message === 'string' ? err.message : typeof e === 'string' ? e : '';
  if (msg === SOUND_BLOCKED) return 'sound-blocked';
  if (err.final === true) return 'token-refused';
  if (err.videoTimeout === true || msg === VIDEO_SLOW) return 'timeout';
  if (msg === 'Video startup cancelled') return 'cancelled';
  if (msg === 'Avatar view is not ready') return 'not-ready';
  if (VIDEO_START_FAILURE_MESSAGES.has(msg)) return 'provider-drop';
  return 'unknown';
};

/**
 * SimliClient creates both `websocketPromise` and `connectionPromise` in its constructor,
 * and rejects BOTH with the raw string `"Websocket Failed"` on `wsConnection.onerror` while
 * only awaiting `websocketPromise` first — leaving `connectionPromise` as an unhandled rejection
 * and retrying internally on an already-consumed single-use token.
 */
function disarmSimliClient(client: SimliClient | null | undefined) {
  if (!client || typeof client !== 'object') return;
  const internal = client as unknown as {
    MAX_RETRY_ATTEMPTS?: number;
    connectionPromise?: Promise<unknown>;
    connection?: { websocketPromise?: Promise<unknown> };
  };
  internal.MAX_RETRY_ATTEMPTS = 0;
  internal.connectionPromise?.catch(() => {});
  internal.connection?.websocketPromise?.catch(() => {});
}

function stopSimliClient(client: SimliClient | null | undefined) {
  if (!client) return;
  disarmSimliClient(client);
  const internal = client as unknown as { connectionTimeout?: ReturnType<typeof setTimeout> };
  if (internal.connectionTimeout) clearTimeout(internal.connectionTimeout);
  void client.stop().catch(() => {});
}

/**
 * Asks the server for a single-use video token. A token is not a paid session, so a slow
 * cold start or dropped phone request is retried once before the visitor sees an error.
 */
export async function sessionToken(body: Record<string, unknown>, cancel?: AbortSignal, attempts = 2, timeoutMs = 12000) {
  let lastError: Error = new Error(VIDEO_SLOW);
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (cancel?.aborted) throw new Error('Video startup cancelled');
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), timeoutMs);
    const onCancel = () => controller.abort();
    cancel?.addEventListener('abort', onCancel);
    try {
      const { data, error } = await supabase.functions.invoke("simli-avatar", { body: { action: "session", ...body }, signal: controller.signal });
      if (!error && data?.sessionToken) return { token: String(data.sessionToken), chromaKey: data.chromaKey === true, faceId: typeof data.faceId === "string" && data.faceId ? data.faceId : undefined };
      if (error instanceof FunctionsHttpError) {
        const status = error.context?.status ?? 0;
        const detail = await error.context.json().catch(() => null);
        const message = typeof detail?.error === "string" ? detail.error : VIDEO_SLOW;
        // A refusal (not enabled, access denied, bad request) will not change on retry.
        if (status > 0 && status < 500) throw Object.assign(new Error(message), { final: true });
        lastError = new Error(message);
      } else {
        lastError = new Error(VIDEO_SLOW);
      }
    } catch (e) {
      if ((e as { final?: boolean })?.final) throw e;
      lastError = new Error(VIDEO_SLOW);
    } finally {
      clearTimeout(deadline);
      cancel?.removeEventListener('abort', onCancel);
    }
    if (cancel?.aborted) throw new Error('Video startup cancelled');
  }
  throw lastError;
}

/** The persona a server-resolved face belongs to, from the persona
 *  registry (the single source of truth for persona → face bindings).
 *  Surfaces that mount a face WITHOUT a persona prop — client demos,
 *  whose face the simli-avatar function resolves from the lead's own
 *  demo agent and returns in the token response — otherwise keyed a
 *  profiled face (Sara above all) with the shared defaults and lost
 *  her fringe mitigations: her shifted key band, narrowed black band,
 *  dark-core fill, and the keyed backdrop (2026-12-11, Ron's EMD demo
 *  screenshots: white rim on her hair/lashes, live). Aspen's binding
 *  carries no constant faceId (snapshot-resolved), so the registry
 *  loop cannot name her — but her portrait face IS a constant, and
 *  wherever that exact face renders the face on screen is Aspen:
 *  the portrait match below routes her measured key profile (and
 *  only hers — the keyed backdrop stays Sara-only) to her on
 *  persona-less surfaces too. Without it her live Meridian session
 *  keyed on the shared defaults and showed every pre-profile defect
 *  at once (2026-12-11, Ron's Meridian retest: rim, notch sparkle,
 *  hair stipple). Unknown faces keep the shared defaults. */
export function personaForResolvedFaceId(faceId?: string | null): PersonaId | undefined {
  if (!faceId) return undefined;
  for (const binding of Object.values(PERSONAS)) if (binding.faceId === faceId) return binding.id;
  if (faceId === ASPEN_PORTRAIT_FACE_ID) return 'aspen';
  return undefined;
}

/** Owns one Simli session: the face lip-syncs Gemini's audio; Gemini remains the only conversation brain. */
const SimliAvatar = forwardRef<SimliAvatarHandle, SimliAvatarProps>(({ avatar, agentId, shareToken, draft, faceOverride, inline = false, unboxed = false, onLiveChange, streamAudio, onPlayoutDiag, onFaceDiag, guide, persona, personaParentSessionId, personaVisitorKey, personaLeadId, leadId, clientDemo, concealed = false, layer }, ref) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const keyStopRef = useRef<(() => void) | null>(null);
  const [keyed, setKeyed] = useState(false);
  // Persona resolved from the token response's faceId when no persona
  // prop was given (client demos) — drives the keyed backdrop below;
  // the key profile itself is resolved in runAttempt from the same id.
  const [resolvedPersona, setResolvedPersona] = useState<PersonaId | undefined>(undefined);
  const pendingRef = useRef<Uint8Array>(new Uint8Array(0));
  const flushRef = useRef<ReturnType<typeof setTimeout>>();
  const sentBytesRef = useRef(0);
  const flushAudio = (client: SimliClient) => { const data = pendingRef.current; pendingRef.current = new Uint8Array(0); if (data.length) { client.sendAudioData(data); sentBytesRef.current += data.length; } };
  // ?avatarDebug=1 shows Simli's raw frame and counters so device tests can report what actually arrives.
  const debug = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('avatarDebug');
  const [stats, setStats] = useState('');
  useEffect(() => {
    if (!debug) return;
    const id = window.setInterval(() => {
      const v = videoRef.current as (HTMLVideoElement & { getVideoPlaybackQuality?: () => { totalVideoFrames: number } }) | null;
      setStats(v ? `${v.videoWidth}x${v.videoHeight} · frames ${v.getVideoPlaybackQuality?.().totalVideoFrames ?? '?'} · t ${v.currentTime.toFixed(1)}s · sent ${(sentBytesRef.current / 32000).toFixed(1)}s audio` : 'no video');
    }, 500);
    return () => window.clearInterval(id);
  }, [debug]);
  const debugCanvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!debug) return;
    let raf = 0;
    const tick = () => { const v = videoRef.current, c = debugCanvasRef.current; if (v && c && v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')?.drawImage(v, 0, 0); } raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [debug]);
  const clientRef = useRef<SimliClient | null>(null);
  const startingRef = useRef(false);
  /** Mirror of the last start()'s failure verdict for the liveness()
   *  query (React state would be stale inside the handle closure). */
  const startFailedRef = useRef(false);
  /** The classified reason for the last start() failure
   *  (classifyFaceStartFailure), mirrored for the liveness() query
   *  like startFailedRef — the persona-swap record persists it so a
   *  failed pre-stage explains itself (2026-11-23). */
  const startFailureReasonRef = useRef<string | null>(null);
  const liveRef = useRef(false);
  const audioReadyRef = useRef(false);
  const lifecycleRef = useRef(0);
  const startupRejectRef = useRef<((error: Error) => void) | null>(null);
  const tokenAbortRef = useRef<AbortController | null>(null);
  const frozenFrameRef = useRef(false);
  const frameKeeperRef = useRef(true);
  const activatedRef = useRef(false);
  const playbackMutedRef = useRef(false);
  // In-panel speaker volume for this instance (0..1, default unity);
  // owned by GeminiConversation, pushed via setPlaybackVolume and the
  // cut-over sync. Every unmute applies THIS level, never a hardcoded 1.
  const playbackVolumeRef = useRef(1);
  // Paired playout tap (hardware-volume root fix, 2026-11-14): the
  // WebRTC stream LiveKit attaches to the element above is re-routed
  // through WebAudio into this plain media element, so on Android the
  // playout rides the MEDIA stream the hardware volume keys govern
  // instead of the voice-communication classification WebRTC playout
  // gets while mic capture is live (see lib/pairedPlayout.ts). The
  // Simli element keeps playing (volume 0) — lip-sync, the caption
  // clock and the tap itself all depend on the stream rendering.
  const playoutRef = useRef<HTMLAudioElement | null>(null);
  const pairedRef = useRef<PairedPlayout | null>(null);
  const pairedPlayout = () => (pairedRef.current ??= new PairedPlayout());
  // Local-first paired playout (volume-stream fix, 2026-11-14): in
  // 'muted' stream-audio mode the returned stream is never audible —
  // the element is held muted and its LiveKit audio publication is
  // unsubscribed (starved) once live, so the page holds NO live RTC
  // audio receiver; the caller plays the voice locally instead. The
  // prop is mirrored into refs because the imperative handle and the
  // interval below read it outside render.
  const streamAudioRef = useRef(streamAudio);
  streamAudioRef.current = streamAudio;
  const streamMuted = () => streamAudioRef.current === "muted";
  const onPlayoutDiagRef = useRef(onPlayoutDiag);
  onPlayoutDiagRef.current = onPlayoutDiag;
  const onFaceDiagRef = useRef(onFaceDiag);
  onFaceDiagRef.current = onFaceDiag;
  const starveRef = useRef<SimliStreamAudioOutcome | "pending">("pending");
  const starveAttemptsRef = useRef(0);
  /** The audio graph as it stands right now (telemetry). */
  const playoutSnapshot = (): PlayoutDiagSnapshot => {
    const audio = audioRef.current;
    const tap = pairedRef.current;
    const engaged = tap?.engaged ?? false;
    const path: PlayoutPath = !liveRef.current ? "none" : streamMuted() ? "local" : engaged ? "tap" : "direct";
    return {
      path,
      mode: streamMuted() ? "local" : "stream",
      engaged,
      ctxState: tap?.contextState ?? "none",
      engageError: tap?.lastEngageError ?? null,
      srcPaused: audio?.paused ?? true,
      srcMuted: audio?.muted ?? true,
      srcVolume: audio?.volume ?? 0,
      track: clientRef.current ? simliAudioTrackState(clientRef.current) : "absent",
      starve: streamMuted() ? starveRef.current : "n/a",
      playoutPaused: playoutRef.current?.paused ?? true,
      gain: tap?.gainValue ?? null,
      tapCtxRate: tap?.contextRate ?? null,
    };
  };
  const emitPlayoutDiag = () => {
    try { onPlayoutDiagRef.current?.(playoutSnapshot()); } catch { /* diagnostics never break the call */ }
  };
  /** Face-diag emit (2026-12-14, lip-sync forensics F4): the
   *  post-live client death and the per-attempt start outcomes,
   *  through the caller's faceDiag sink. Same contract as the
   *  playout emit — diagnostics never break the call. */
  const emitFaceDiag = (detail: string) => {
    try { onFaceDiagRef.current?.(detail); } catch { /* diagnostics never break the call */ }
  };
  /** Unsubscribe/detach the returned stream's audio (muted mode):
   *  once an outcome lands it is recorded for telemetry; the live
   *  interval retries while it hasn't settled and re-starves if a
   *  fresh audio track reappears after a reconnect. */
  const runStarve = () => {
    if (!streamMuted() || starveRef.current !== "pending") return;
    starveAttemptsRef.current += 1;
    starveRef.current = starveSimliStreamAudio(clientRef.current);
    emitPlayoutDiag();
  };
  const currentLevel = (): PairedPlaybackLevel => ({ muted: playbackMutedRef.current, volume: playbackVolumeRef.current });
  // Sound-request latch (first-load silence fix, 2026-11-14): set by a
  // non-silent start and by activate() — INCLUDING an activate() that
  // lands before the face is live. The request is completed by
  // completeSound() when the face goes live (and retried while live),
  // instead of the old behavior where a too-early activate() resolved
  // false into a caller that never retried and the element stayed at
  // its silent-prewarm level until a page reload renegotiated it.
  const wantSoundRef = useRef(false);
  const soundAttemptsRef = useRef(0);
  const applyPlaybackLevel = () => {
    const audio = audioRef.current;
    if (!audio) return;
    // Never let a re-created element inherit a muted DEFAULT: the
    // muted property is managed explicitly everywhere below.
    audio.defaultMuted = false;
    // Local-first mode: the returned stream is NEVER the audible
    // path — the element stays muted whatever the session level is
    // (the caller's local gain carries the level instead).
    if (streamMuted()) { audio.muted = true; audio.volume = 0; return; }
    if (pairedPlayout().engaged) { pairedPlayout().applyLevel(audio, currentLevel()); return; }
    audio.muted = playbackMutedRef.current;
    audio.volume = playbackMutedRef.current ? 0 : playbackVolumeRef.current;
  };
  /** Is the paired sound actually audible right now? */
  const soundArmedNow = (): boolean => {
    // Local-first mode: audibility lives on the caller's local path
    // (its context state is verified by the caller before begin);
    // this instance's armed state is the face being live with its
    // returned audio starved/muted.
    if (streamMuted()) return liveRef.current;
    const audio = audioRef.current;
    if (!audio || !liveRef.current) return false;
    return pairedSoundAudible({
      level: currentLevel(),
      engaged: pairedPlayout().engaged,
      sourcePaused: audio.paused,
      playoutPaused: playoutRef.current?.paused ?? true,
    });
  };
  /** Complete a recorded sound request: engage the media tap (the
   *  hardware-key path); if the tap cannot engage, make sure the
   *  direct element is playing at level as the fallback. Best-effort
   *  by design — it never throws, and it never silences a path that
   *  is already audible. Resolves with the armed verdict. */
  const completeSound = async (): Promise<boolean> => {
    if (!wantSoundRef.current || !liveRef.current) return false;
    if (streamMuted()) {
      // Local-first completion: keep the returned stream inaudible
      // (mute is the floor) and starve its audio subscription; the
      // audible voice is the caller's local path. The tap NEVER
      // engages in this mode — engaging it would put a live
      // RTC-fed MediaStreamSource back into an AudioContext.
      applyPlaybackLevel();
      runStarve();
      return liveRef.current;
    }
    const audio = audioRef.current, playout = playoutRef.current;
    if (!audio || !playout) return false;
    if (soundArmedNow() && pairedPlayout().engaged) return true;
    applyPlaybackLevel();
    const tapped = await pairedPlayout().engage(audio, playout, currentLevel());
    if (!tapped) {
      applyPlaybackLevel();
      if (audio.paused) {
        try { await audio.play(); } catch { return soundArmedNow(); }
      }
    }
    return soundArmedNow();
  };
  /** Level changes are gesture-adjacent (slider, mute toggles): if a
   *  sound request is still uncompleted and the tap has not engaged,
   *  they are a fresh chance to complete it AND a fresh attempt
   *  budget. Once the tap is engaged a level change is just a gain
   *  write (applyPlaybackLevel above), so this stays out of the
   *  per-chunk mute path's way. */
  const retrySoundCompletion = () => {
    if (wantSoundRef.current && liveRef.current && !pairedPlayout().engaged) {
      soundAttemptsRef.current = 0;
      void completeSound();
    }
  };
  // Speaker-output selection (session-scoped, owned by GeminiConversation):
  // undefined = no preference stated; a string ("" = platform default) is
  // applied to the audio element now and again when the stream (re)starts.
  // In tap mode the audible element is the playout element, so the
  // selection is applied there (and to the tap context) as well.
  const desiredSinkIdRef = useRef<string | undefined>(undefined);
  const applyDesiredSink = async (): Promise<boolean> => {
    if (desiredSinkIdRef.current === undefined) return false;
    const [elementApplied, tapApplied] = await Promise.all([
      applySinkIdToElement(audioRef.current, desiredSinkIdRef.current),
      pairedPlayout().applySink(playoutRef.current, desiredSinkIdRef.current),
    ]);
    return elementApplied || tapApplied;
  };
  const [state, setState] = useState<"idle" | "connecting" | "live" | "failed" | "stopped">("idle");
  // Planned-swap crossfade: once fadeOut() lands, the painted (frozen)
  // frame dissolves away over the same 300ms the incoming face uses to
  // dissolve in. Reset by start() and retire().
  const [fadedOut, setFadedOut] = useState(false);
  const [reason, setReason] = useState("");
  const setLive = (live: boolean) => { liveRef.current = live; onLiveChange?.(live); };

  // While the face is live with an uncompleted sound request, keep
  // completing it: the request may have been recorded before the
  // stream attached, and a browser-paused element recovers here
  // instead of staying mute for the whole session. "Completed" means
  // armed ON THE TAP — a session audible only via the direct WebRTC
  // element still owes the hardware-key fix, so the tap keeps being
  // attempted (bounded) even while direct sound plays.
  useEffect(() => {
    if (state !== "live") return;
    const id = window.setInterval(() => {
      if (streamMuted()) {
        // Local-first maintenance: re-assert the element mute (cheap
        // and idempotent — nothing may unmute the returned stream),
        // retry the starve while it hasn't settled, and re-starve
        // when a fresh audio track reappears (a LiveKit reconnect
        // re-subscribes automatically).
        applyPlaybackLevel();
        const settled = starveRef.current === "unsubscribed" || starveRef.current === "detached";
        if (!settled) {
          if (starveAttemptsRef.current < 20) { starveRef.current = "pending"; runStarve(); }
        } else if (simliAudioTrackState(clientRef.current) === "live") {
          starveRef.current = "pending";
          starveAttemptsRef.current = 0;
          runStarve();
        }
        return;
      }
      if (!wantSoundRef.current) return;
      if (soundArmedNow() && pairedPlayout().engaged) return;
      if (soundAttemptsRef.current >= 20) return;
      soundAttemptsRef.current += 1;
      void completeSound();
    }, 1000);
    return () => window.clearInterval(id);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const stopKey = () => { keyStopRef.current?.(); keyStopRef.current = null; frozenFrameRef.current = false; setKeyed(false); };
  const stop = () => {
    // Final playout snapshot BEFORE teardown (telemetry): the record
    // shows the path the session actually ended on.
    if (liveRef.current) emitPlayoutDiag();
    lifecycleRef.current++;
    activatedRef.current = false;
    wantSoundRef.current = false;
    soundAttemptsRef.current = 0;
    starveRef.current = "pending";
    starveAttemptsRef.current = 0;
    pairedPlayout().release(playoutRef.current);
    startupRejectRef.current?.(new Error('Video startup cancelled'));
    startupRejectRef.current = null;
    tokenAbortRef.current?.abort(); tokenAbortRef.current = null;
    if (audioRef.current) { audioRef.current.muted = true; audioRef.current.volume = 0; }
    const keepFrame = unboxed && frameKeeperRef.current && (frozenFrameRef.current || liveRef.current && keyStopRef.current !== null);
    frozenFrameRef.current = keepFrame;
    keyStopRef.current?.(); keyStopRef.current = null;
    if (!keepFrame) setKeyed(false);
    liveRef.current = false;
    audioReadyRef.current = false;
    onLiveChange?.(keepFrame);
    pendingRef.current = new Uint8Array(0);
    if (flushRef.current) clearTimeout(flushRef.current);
    flushRef.current = undefined;
    const client = clientRef.current; clientRef.current = null;
    stopSimliClient(client);
    setFadedOut(false);
    setReason(''); setState(keepFrame ? 'stopped' : 'idle');
  };
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    liveness: () => ({
      live: liveRef.current,
      displayedFrame: !!(videoRef.current && videoRef.current.readyState >= 2 && videoRef.current.videoWidth > 0),
      starting: startingRef.current,
      failed: startFailedRef.current,
      failureReason: startFailureReasonRef.current,
    }),
    frameCounter: () => {
      const video = videoRef.current as (HTMLVideoElement & { getVideoPlaybackQuality?: () => { totalVideoFrames: number } }) | null;
      if (!video || video.readyState < 2 || video.videoWidth <= 0) return null;
      const quality = video.getVideoPlaybackQuality?.();
      if (quality && typeof quality.totalVideoFrames === 'number') return quality.totalVideoFrames;
      return Math.floor(video.currentTime * 1000);
    },
    start: async (options?: { silent?: boolean; maxAttempts?: number }) => {
      if (clientRef.current) {
        if (liveRef.current) return true;
        if (startingRef.current) return liveRef.current;
        // A provider 'stop'/'error' leaves its client behind with live=false; tear the
        // stale client down so this call can make a fresh attempt instead of giving up.
        const stale = clientRef.current; clientRef.current = null;
        stopSimliClient(stale);
      }
      startingRef.current = true;
      startFailedRef.current = false;
      startFailureReasonRef.current = null;
      // A non-silent start IS a sound request: if its final play() is
      // refused (or the tap cannot engage yet), completeSound keeps
      // working on it once the face is live instead of leaving the
      // session mute (first-load silence fix, 2026-11-14).
      if (!options?.silent) { wantSoundRef.current = true; soundAttemptsRef.current = 0; }
      const lifecycle = ++lifecycleRef.current;
      setState("connecting"); setReason("");
      try {
        // Wait one frame so the portal's video/audio elements exist.
        await new Promise((r) => requestAnimationFrame(r));
        if (!videoRef.current || !audioRef.current) throw new Error("Avatar view is not ready");
        // Stay silent until a displayed frame exists. Then this paired stream
        // is the ONLY audible output for video calls, using Gemini-generated PCM.
        // (defaultMuted is deliberately NOT latched true here: it made any
        // re-created element inherit a muted default. The muted PROPERTY
        // below is the silence switch; applyPlaybackLevel clears the default.)
        audioRef.current.muted = true;
        audioRef.current.volume = 0;
        // Still inside the visitor's tap: unlock both elements now. Phones and in-app
        // browsers refuse play() once the tap is a few seconds old (video startup is slower).
        // The unlock happens once here; retries below reuse the already-unlocked elements
        // and never need a second tap.
        unlockMediaElements(videoRef.current, audioRef.current);
        // A speaker-output choice made before this attempt should already
        // govern the element; re-apply again once the stream exists below.
        void applyDesiredSink();

        // One video attempt: fresh single-use token, provider connect, displayed-frame
        // check, then the paired-audio unlock. Throws on failure; startup timeouts are
        // tagged (videoTimeout) so start() can retry just those with a fresh token.
        const runAttempt = async (attemptIndex: number): Promise<boolean> => {
        let rejectStartup: ((error: Error) => void) | undefined;
        const startupFailure = new Promise<never>((_, reject) => { rejectStartup = reject; });
        // A stop can happen while token acquisition is pending, before the race attaches.
        void startupFailure.catch(() => {});
        startupRejectRef.current = error => rejectStartup?.(error);
        const tokenAbort = new AbortController(); tokenAbortRef.current = tokenAbort;
        const tokenBody = persona
          ? personaLeadId
            ? { persona, leadId: personaLeadId }
            : { persona, parentSessionId: personaParentSessionId, visitorKey: personaVisitorKey }
          : { agentId, shareToken, draft, faceId: faceOverride, guide, ...(clientDemo && leadId ? { leadId, clientDemo: true } : {}) };
        const { token, chromaKey, faceId: tokenFaceId } = attemptIndex === 0
          ? await sessionToken(tokenBody, tokenAbort.signal)
          : await sessionToken(tokenBody, tokenAbort.signal, 1, 8000);
        if (tokenAbortRef.current === tokenAbort) tokenAbortRef.current = null;
        if (lifecycle !== lifecycleRef.current) return false;
        installWebSocketUrlStringShim();
        const client = new SimliClient(token, videoRef.current, audioRef.current, null, LogLevel.ERROR, "livekit");
        disarmSimliClient(client);
        clientRef.current = client;
        // A fresh client means a fresh returned stream: the starve
        // verdict belongs to the previous room, never this one.
        starveRef.current = "pending";
        starveAttemptsRef.current = 0;
        // The provider signals START then SILENT before the browser displays
        // its first frame. Audio may flow now; displayed-frame readiness is separate.
        client.on('silent', () => {
          if (clientRef.current !== client || audioReadyRef.current) return;
          audioReadyRef.current = true;
        });
        // FACE-DEATH STAMP (2026-12-14, lip-sync forensics F4): a
        // 'stop'/'error' that arrives AFTER this client reached
        // live is the post-establishment death the record could
        // never explain (Pro Car 3fa71aea, ~221 s in) — stamp it
        // through faceDiag BEFORE the teardown below, while the
        // was-live fact is still readable. A startup stop/error
        // stamps nothing here: it already lands on the record as
        // the start's classified failure. Deliberate stops never
        // reach these handlers — every local teardown nulls
        // clientRef first, which this guard reads.
        client.on("stop", () => { if (clientRef.current === client) { const wasLive = liveRef.current; if (wasLive) emitFaceDiag(faceClientEventDiag("stop")); startupRejectRef.current?.(new Error('Video disconnected during startup')); stopKey(); setLive(false); startFailedRef.current = true; setState("failed"); setReason('Video disconnected'); } });
        client.on("warning" as never, ((m: unknown) => console.warn("Simli:", m)) as never);
        client.on("error", () => { if (clientRef.current === client) { const wasLive = liveRef.current; if (wasLive) emitFaceDiag(faceClientEventDiag("error")); startupRejectRef.current?.(new Error('Video connection failed')); audioReadyRef.current = false; stopKey(); setLive(false); startFailedRef.current = true; setState('failed'); setReason('Video connection failed'); stopSimliClient(client); } });
        let deadline: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            client.start().catch((err: unknown) => {
              const msg = err instanceof Error ? err.message : String(err || '');
              if (msg === 'Websocket Failed' || msg === 'Connection Timed Out' || msg === 'Too Many Retry Attempts Failed to connect') {
                throw videoTimeoutError('Video connection failed');
              }
              throw err instanceof Error ? err : new Error(msg || 'Video connection failed');
            }),
            startupFailure,
            // Cap each attempt before the SDK's own 15s retry cycle; a stall here is
            // tagged so start() can retry the whole attempt on a fresh token.
            new Promise<never>((_, reject) => { deadline = setTimeout(() => reject(videoTimeoutError("Aspen’s video did not arrive. No greeting was played. Please retry in Chrome and check your connection.")), attemptIndex === 0 ? 12000 : 8000); }),
          ]);
        } finally { if (deadline) clearTimeout(deadline); }
        if (clientRef.current !== client) return false;
        await Promise.race([startupFailure, new Promise<void>((resolve, reject) => {
          const started = performance.now();
          const frameTimeout = attemptIndex === 0 ? 8000 : 5000;
          const check = () => {
            if (lifecycle !== lifecycleRef.current) { reject(new Error('Video startup cancelled')); return; }
            const video = videoRef.current;
            const audio = audioRef.current;
            if (video && video.readyState >= 2 && video.videoWidth > 0 && audio?.srcObject) { resolve(); return; }
            if (performance.now() - started >= frameTimeout) { reject(videoTimeoutError('Video did not arrive. Please try again.')); return; }
            requestAnimationFrame(check);
          };
          check();
        })]);
        // Cut the green backdrop out so she floats over the page like her static photo.
        // Sara, Monica ('latina') and Aspen key with their own measured
        // profiles (see the *_CHROMA_KEY_PROFILE notes in lib/chromaKey);
        // everyone else uses the shared defaults. The persona is
        // the explicit prop when one was given (persona segments, example
        // presenters); on surfaces without one (client demos) it resolves
        // from the face the token response names, so a profiled face keeps
        // its profile wherever it is mounted (2026-12-11 EMD fix).
        if (chromaKey && canvasRef.current) { const keyPersona = persona ?? personaForResolvedFaceId(tokenFaceId); if (!persona) setResolvedPersona(keyPersona); const stopFn = startChromaKey(videoRef.current, canvasRef.current, chromaKeyProfileForPersona(keyPersona)); if (stopFn) { keyStopRef.current = stopFn; setKeyed(true); } }
        // Draw the first keyed frame before enabling the paired audio output.
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        if (lifecycle !== lifecycleRef.current) return false;
        // Prepared before any tap: keep the face live but silent until activate().
        if (options?.silent && !activatedRef.current) {
          startupRejectRef.current = null; setLive(true); setState("live");
          // A sound request recorded before this face went live (an
          // activate() that landed mid-start) completes now instead
          // of leaving the session mute (first-load silence fix,
          // 2026-11-14).
          if (wantSoundRef.current) void completeSound();
          emitPlayoutDiag();
          return true;
        }
        if (audioRef.current) {
          applyPlaybackLevel();
          await applyDesiredSink();
          try { await audioRef.current.play(); }
          catch (playError) {
            // Local-first mode: this element is muted and inaudible
            // BY DESIGN (the voice rides the caller's local path) —
            // a refused play() here must not fail a start whose
            // sound is not on this element at all.
            if (streamMuted()) { /* rendering is best-effort */ }
            // Not a microphone problem: the browser blocked the speaker for this tap.
            else if (playError instanceof Error && playError.name === 'NotAllowedError') throw new Error(SOUND_BLOCKED);
            else throw playError;
          }
        }
        startupRejectRef.current = null;
        setLive(true); setState("live");
        emitPlayoutDiag();
        // Sound is on the direct element; now move it onto the media
        // tap so the hardware volume keys govern it (pairedPlayout).
        // Fire-and-forget: engage() silences the direct element only
        // after the tap is confirmed playing, so this can never
        // interrupt sound that is already audible.
        void completeSound();
        return true;
        };

        // Bounded retry: only a startup timeout (stalled connect, or the video track
        // never became a displayed frame) earns another attempt, on a fresh token.
        // Anything else — a provider refusal/error, a sound block, a cancel — is final
        // and lands in the same failure teardown a single attempt always produced.
        // The caller may cap the attempts (the persona pre-stage passes 1:
        // its watch loop owns any re-kick, visibly, instead of retries
        // burning single-use tokens invisibly inside one start() call).
        const maxAttempts = Math.max(1, Math.min(MAX_VIDEO_ATTEMPTS, options?.maxAttempts ?? MAX_VIDEO_ATTEMPTS));
        let lastError: Error = new Error('Video did not arrive. Please try again.');
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          if (attempt > 0) {
            // Brief pause before the fresh token; a stop during it cancels the retry.
            await new Promise(r => setTimeout(r, 600));
            if (lifecycle !== lifecycleRef.current) return false;
            setState("connecting"); setReason("");
          }
          try {
            const started = await runAttempt(attempt);
            // Per-attempt outcome stamp (2026-12-14, lip-sync
            // forensics F4/F6): a landed attempt closes the
            // record for this start — a slow start's shape
            // (attempt 0 failed, attempt 1 landed at ~30 s, as
            // Pro Car 27ada7ac's 32 s attach suggested) is now
            // provable instead of inferred.
            // HONEST VERDICT (2026-12-19 — Palmetto session
            // 90325855): runAttempt can also RESOLVE false — a
            // lifecycle change mid-attempt (a stop() landing
            // while the start was in flight) cancels it without
            // throwing. That used to stamp ok=1 anyway, so the
            // record showed a landed start on the very attempt
            // the handoff reset read as failed, and the two
            // stamps contradicted each other. A false resolve
            // now stamps what it was: a cancelled attempt.
            if (started) {
              emitFaceDiag(faceStartAttemptDiag(attempt, true, null));
            } else {
              emitFaceDiag(faceStartAttemptDiag(attempt, false, 'cancelled'));
            }
            return started;
          } catch (e) {
            if (lifecycle !== lifecycleRef.current) return false;
            lastError = e instanceof Error ? e : new Error(String(e || 'Video connection failed'));
            emitFaceDiag(faceStartAttemptDiag(attempt, false, classifyFaceStartFailure(lastError)));
            // Tear this attempt's client down first; a retry needs a clean element pair.
            if (audioRef.current) { audioRef.current.muted = true; audioRef.current.volume = 0; }
            audioReadyRef.current = false;
            stopKey();
            const failedClient = clientRef.current; clientRef.current = null;
            stopSimliClient(failedClient);
            if (!isVideoTimeout(e)) throw lastError;
          }
        }
        throw lastError;
      } catch (e) {
        if (lifecycle !== lifecycleRef.current) return false;
        startupRejectRef.current = null;
        if (audioRef.current) { audioRef.current.muted = true; audioRef.current.volume = 0; }
        audioReadyRef.current = false;
        stopKey();
        const client = clientRef.current; clientRef.current = null;
        stopSimliClient(client);
        setLive(false); startFailedRef.current = true; setState("failed");
        startFailureReasonRef.current = classifyFaceStartFailure(e);
        setReason(e instanceof Error ? e.message : String(e || "Video avatar could not start"));
        throw e instanceof Error ? e : new Error(String(e || 'Video connection failed'));
      } finally {
        startingRef.current = false;
      }
    },
    activate: async () => {
      // Record the sound request FIRST (first-load silence fix,
      // 2026-11-14): an activation that lands before the face is live
      // still resolves false below — that contract stands — but the
      // request is no longer lost: completeSound() runs it when the
      // face goes live, and keeps working while live until the sound
      // is armed. Previously the false was swallowed by the caller
      // and the element stayed at its silent-prewarm level until a
      // page reload renegotiated the whole audio path.
      wantSoundRef.current = true;
      soundAttemptsRef.current = 0;
      activatedRef.current = true;
      const audio = audioRef.current, video = videoRef.current;
      if (!audio || !video) return false;
      // The verdict is mode-aware (faceActivationReady): in
      // local-first mode the returned audio is starved BY DESIGN
      // and its element's srcObject is null on a healthy live face,
      // so liveness alone decides there; stream mode keeps the
      // srcObject requirement (a missing stream = a dead client).
      if (!faceActivationReady({ live: liveRef.current, streamMuted: streamMuted(), hasAudioSource: !!audio.srcObject })) { unlockMediaElements(video, audio); return false; }
      if (streamMuted()) {
        // Local-first activation: the face is live and its returned
        // audio stays muted + starved; the caller's local path is
        // the sound. Activation succeeds on liveness alone — the
        // NOT-live false contract above is unchanged.
        applyPlaybackLevel();
        if (audio.paused) { try { await audio.play(); } catch { /* muted rendering is best-effort */ } }
        runStarve();
        emitPlayoutDiag();
        return true;
      }
      applyPlaybackLevel();
      await applyDesiredSink();
      try { await audio.play(); }
      catch (playError) {
        // The direct WebRTC element refused: LiveKit latches its room
        // audio-disabled when the pre-gesture attach-time play() is
        // refused, and nothing in simli-client ever calls
        // Room.startAudio() to recover it. The media tap is an
        // independent playout element — try it before declaring the
        // sound blocked.
        const playout = playoutRef.current;
        const tapped = playout ? await pairedPlayout().engage(audio, playout, currentLevel()) : false;
        if (tapped) return true;
        if (playError instanceof Error && playError.name === 'NotAllowedError') throw new Error(SOUND_BLOCKED);
        throw playError;
      }
      // Direct element plays: move the audible output onto the media
      // tap so the hardware volume keys govern it (pairedPlayout).
      const playout = playoutRef.current;
      if (playout) void pairedPlayout().engage(audio, playout, currentLevel());
      return true;
    },
    soundArmed: () => soundArmedNow(),
    playoutSnapshot: () => playoutSnapshot(),
    stop,
    freeze: () => {
      // Avatar-swap cover: end this persona's Simli session but leave the
      // last keyed frame painted (unboxed stop() semantics) so the visitor
      // keeps seeing a face while the incoming instance reveals itself.
      frozenFrameRef.current = true;
      stop();
    },
    setFrameKeeper: (keeper: boolean) => { frameKeeperRef.current = keeper; },
    fadeOut: () => { setFadedOut(true); },
    retire: () => {
      // Crossfade landed: clear the frozen frame freeze() kept painted
      // and leave the slot empty (stop() with keeper off clears keyed).
      frameKeeperRef.current = false;
      stop();
    },
    setPlaybackMuted: (muted) => { playbackMutedRef.current = muted; applyPlaybackLevel(); retrySoundCompletion(); },
    setPlaybackVolume: (volume) => { playbackVolumeRef.current = clampPlaybackVolume(volume); applyPlaybackLevel(); retrySoundCompletion(); },
    cutoverAudioSync: async ({ muted, deviceId, volume }) => {
      // Order is the contract: mute-sync first (activate() applies
      // playbackMutedRef to the element), speaker routing next (so the
      // stream lands on the visitor's chosen output), activate() last
      // (the only unmute door for a silently pre-staged instance — a
      // start() re-call would early-return on the live client).
      playbackMutedRef.current = muted;
      if (typeof volume === 'number') playbackVolumeRef.current = clampPlaybackVolume(volume);
      applyPlaybackLevel();
      if (deviceId) { desiredSinkIdRef.current = deviceId; await applyDesiredSink(); }
      activatedRef.current = true;
      const audio = audioRef.current, video = videoRef.current;
      if (!audio || !video) return false;
      // Paired-audio guard (2026-11-10): a dead face used to no-op
      // SILENTLY here, so the swap completed onto a face that could
      // never speak and the first PCM chunk killed the segment call.
      // Report not-live honestly — the caller aborts the cut-over
      // BEFORE the outgoing socket closes. The verdict is
      // mode-aware (faceActivationReady): in local-first mode the
      // starve has already unsubscribed this face's audio track
      // (srcObject null on a healthy live face — the 2026-11-15
      // presenter failure, where this check read a live Alex as
      // dead at every takeover attempt), so liveness alone decides
      // there; stream mode keeps the srcObject requirement.
      if (!faceActivationReady({ live: liveRef.current, streamMuted: streamMuted(), hasAudioSource: !!audio.srcObject })) { unlockMediaElements(video, audio); return false; }
      if (streamMuted()) {
        // Local-first cut-over: this face takes over audibly via the
        // caller's local path; its own returned stream stays muted
        // and starved. The dead-face false above is unchanged — the
        // cut-over still aborts on it.
        wantSoundRef.current = true;
        applyPlaybackLevel();
        if (audio.paused) { try { await audio.play(); } catch { /* muted rendering is best-effort */ } }
        runStarve();
        emitPlayoutDiag();
        return true;
      }
      applyPlaybackLevel();
      await applyDesiredSink();
      try { await audio.play(); }
      catch (playError) { if (playError instanceof Error && playError.name === 'NotAllowedError') throw new Error(SOUND_BLOCKED); throw playError; }
      return true;
    },
    setOutputDevice: async (deviceId) => { desiredSinkIdRef.current = deviceId; return applyDesiredSink(); },
    sendPcm24k: (base64) => {
      const client = clientRef.current;
      if (!client || !(audioReadyRef.current || liveRef.current)) return false;
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const pcm = new Uint8Array(pcm24kTo16k(new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2))).buffer);
      // Simli lip-syncs best with ~6000-byte PCM16 chunks; Gemini sends much smaller ones, so batch briefly.
      const pending = pendingRef.current;
      const merged = new Uint8Array(pending.length + pcm.length); merged.set(pending); merged.set(pcm, pending.length);
      pendingRef.current = merged;
      try {
        if (merged.length >= 6000) {
          if (flushRef.current) clearTimeout(flushRef.current);
          flushRef.current = undefined;
          flushAudio(client);
        } else if (!flushRef.current) flushRef.current = setTimeout(() => { flushRef.current = undefined; try { if (clientRef.current === client) flushAudio(client); } catch { /* Session closed. */ } }, 80);
        return true;
      } catch { stopKey(); setLive(false); setState('failed'); setReason('Video audio disconnected'); return false; }
    },
    clear: () => { pendingRef.current = new Uint8Array(0); if (flushRef.current) clearTimeout(flushRef.current); flushRef.current = undefined; try { clientRef.current?.ClearBuffer(); } catch { /* Session already closed. */ } },
  }), [agentId, shareToken, draft, faceOverride, persona, personaParentSessionId, personaVisitorKey, guide]); // eslint-disable-line react-hooks/exhaustive-deps
  // NOTE: persona props are handle deps on purpose — a face slot's
  // mounted instance is REUSED across personas (the main slot hosts the
  // standard face first, a persona segment after a swap), and start()
  // reads the persona selector from this closure; without the dep the
  // reused instance would request the wrong face's token.

  const visible = state !== "idle";
  // Planned-swap crossfade (owner transition spec): opacity is style-
  // driven so a concealed pre-stage dissolves IN and a frozen outgoing
  // frame dissolves OUT over the same 300ms (SWAP_CROSSFADE_MS in
  // src/lib/personaSwap.ts) — the widget frame, controls and captions
  // around the face never move; only the portrait area changes.
  const faceOpacity = concealed || fadedOut ? 0 : 1;
  const frame = (
    <div aria-label="Video avatar" role="img" className={`${unboxed ? 'absolute inset-0' : inline ? "relative mx-auto" : `fixed z-[120] ${POSITION[avatar.position]}`} ${visible ? "" : "hidden"} ${concealed ? 'pointer-events-none' : ''} ${unboxed ? '' : `overflow-hidden ${SHAPE[avatar.shape]} ${keyed ? '' : 'border-2 border-primary/50 bg-card shadow-2xl'}`}`} style={{ opacity: faceOpacity, transition: 'opacity 300ms ease-in-out', ...(layer !== undefined ? { zIndex: layer } : {}), ...(unboxed ? {} : { width: avatar.size, height: avatar.size, maxWidth: "70vw", maxHeight: "70vw" }) }}>
      {/* Light-theme backing for the keyed face (2026-11-20): the still
          portrait's soft backdrop, painted behind the keyed canvas so
          semi-transparent hair/edge pixels composite over a controlled
          mid-tone instead of raw page white (Ron's "page through her
          hair" on white demo sites). The CSS scopes the paint to the
          light theme; in the dark theme it paints nothing.
          SARA ONLY (2026-11-21, homepage-test item 3): the defect
          that motivated the backdrop was Sara's hair/eyes; painted
          behind EVERY keyed face it read on the homepage as a light
          translucent film/box around Aspen, who used to be fully
          transparent. The div now renders for persona==='sara' only —
          every other face keeps true transparency. The persona may
          also arrive via the token response's resolved face (client
          demos mount Sara's face with no persona prop — 2026-12-11),
          which resolvedPersona carries. */}
      {keyed && (persona ?? resolvedPersona) === 'sara' && <div aria-hidden className="simli-keyed-backdrop" />}
      <video ref={videoRef} data-live-face-source autoPlay playsInline muted className={`h-full w-full ${unboxed ? 'object-cover object-top aspen-person-live-media' : 'object-contain'} ${keyed || unboxed && state !== 'live' ? 'absolute inset-0 opacity-0 pointer-events-none' : ''}`} />
      <canvas ref={canvasRef} data-live-face-source aria-hidden className={`h-full w-full ${unboxed ? 'object-cover object-top aspen-person-live-media' : 'object-contain'} ${keyed ? 'relative' : 'hidden'}`} />
      <audio ref={audioRef} autoPlay muted />
      {/* Media-tap playout element (hardware-volume root fix,
          2026-11-14): once PairedPlayout engages, THIS plain media
          element produces the paired sound — fed by a WebAudio
          MediaStreamDestination tap of the WebRTC stream above — so
          Android puts it on the media stream the hardware volume
          keys govern. The Simli element keeps rendering the stream
          (volume 0) for lip-sync and the caption clock. */}
      <audio ref={playoutRef} autoPlay playsInline aria-hidden="true" className="hidden" />
      {state === "connecting" && !unboxed && !concealed && <div className="absolute inset-0 bg-card/70 flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
      {state === "failed" && <div role="status" className={unboxed || concealed ? 'sr-only' : 'absolute inset-0 bg-card/90 flex items-center justify-center p-2 text-center text-[11px] text-muted-foreground'}>{reason || "Video avatar unavailable"}</div>}
    </div>
  );
  const debugPanel = debug && visible ? createPortal(<div className="fixed left-2 top-16 z-[200] w-56 rounded-md border border-primary bg-card p-1 text-[10px] text-foreground"><canvas ref={debugCanvasRef} className="w-full bg-muted" /><p>{state} · {stats}</p></div>, document.body) : null;
  return <>{inline ? frame : createPortal(frame, document.body)}{debugPanel}</>;
});
SimliAvatar.displayName = "SimliAvatar";
export default SimliAvatar;
