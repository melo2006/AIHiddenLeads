/**
 * Voice-first start gate for the moving face (parent session start,
 * 2026-11-21).
 *
 * Before this change, `startConversation` awaited the Simli face
 * start (first displayed frame, with its internal token/connect/
 * frame retries) inside the same Promise.all that produced the
 * voice session — the Gemini WebSocket was only created after the
 * face settled. On the demo page the prewarm runs that same start
 * at page load, so the held session's `ready` was also downstream
 * of the face: a slow face on a phone (heavy captured-site page,
 * LiveKit over a mobile network, rAF-driven frame checks starved
 * by a busy main thread) ate the tap's 15 s activation race, and
 * the visitor got "The voice service did not respond in time" even
 * though the voice service itself was healthy.
 *
 * The gate now decides from the face start's SETTLEMENT STATE at
 * the moment the voice side (mint + microphone + audio unlock) is
 * ready:
 *
 * - Face already settled → exactly the pre-change outcomes
 *   (proceed / voice-only fallback / fail the start).
 * - Face still starting → "voice-first": the conversation proceeds
 *   on the voice session alone; chunks route locally (the segment
 *   voice-first routing in playPcmChunk) and the face attaches when
 *   its start lands. A late settlement can never fail a start that
 *   already went through the gate — worst case it degrades to the
 *   voice-only fallback.
 */

/**
 * How long the start gate waits for a face start that has not
 * settled yet before proceeding voice-first. The window exists for
 * DEFINITIVE refusals — the Simli token endpoint's 4xx answers are
 * marked `final` by the token fetch (no retries), so a refusal is
 * one fast HTTP round trip, while a face that will actually start
 * needs a token + LiveKit connect + first displayed frame (seconds
 * at best). 1.5 s catches the refusal without meaningfully
 * delaying a slow-but-healthy face's voice-first start.
 */
export const FACE_REFUSAL_WINDOW_MS = 1500;

export interface FaceStartOutcome {
  /** The avatar start() resolved true: face live with a displayed frame. */
  started: boolean;
  /** The failure was a video-start failure (timeout / provider drop): degrade to voice-only. */
  fallback: boolean;
}

export interface FaceStartSettlement {
  /** True once the face start promise has resolved or rejected. */
  settled: boolean;
  /** The mapped outcome when the promise resolved; null while pending or when it rejected. */
  outcome: FaceStartOutcome | null;
  /** The rejection reason when the promise rejected with a non-video-start error; otherwise null. */
  error: unknown;
}

export type FaceGateAction =
  /** Face is live: proceed exactly as a face-first start always has. */
  | "proceed"
  /** Video-start failure: engage the voice-only fallback, then proceed. */
  | "fallback"
  /** Hard failure before the gate: abort the start with the original error (pre-change behavior). */
  | "fail"
  /** Face still starting: proceed on voice alone; the face attaches when it lands. */
  | "voice-first";

export function faceGateAction(s: FaceStartSettlement): FaceGateAction {
  if (!s.settled) return "voice-first";
  if (s.error != null) return "fail";
  if (s.outcome?.started) return "proceed";
  if (s.outcome?.fallback) return "fallback";
  // Settled without starting and not a video-start failure (e.g. the
  // avatar view never mounted): the pre-change start failed here
  // with "The moving face could not connect…".
  return "fail";
}

export type LateFaceAction =
  /** The face landed after the gate: attach it (routing flips paired from the next chunk). */
  | "attach"
  /** The face never landed: degrade to the voice-only fallback; the conversation continues. */
  | "fallback";

/**
 * Decision for a face start that settles AFTER the gate passed
 * voice-first. Never "fail": a conversation that is already
 * starting (or live) must not be aborted by its face.
 */
export function lateFaceAction(s: FaceStartSettlement): LateFaceAction {
  return s.error == null && s.outcome?.started ? "attach" : "fallback";
}

/* ------------------------------------------------------------------ */
/* GREETING FACE HOLD (2026-12-14 — lip-sync forensics, Defect 1).     */
/*                                                                     */
/* The gate above deliberately opens the voice socket without          */
/* waiting for the face (a phone start must not die on a slow          */
/* face). But the session's FIRST speech — the greeting — is           */
/* generated the moment the socket opens, which is always inside       */
/* the face-pending window unless the face was pre-staged, and         */
/* every chunk in that window routes LOCAL: heard, but never sent      */
/* to Simli, so the greeting plays with frozen lips (homepage          */
/* session 0eb1957e: face attached 7 s in, most of the greeting         */
/* already spoken; Pro Car 27ada7ac: 32 s — the greeting AND the       */
/* first exchange). The Dec 11 single-stream fix unified the           */
/* paired path only; it never covered this window.                     */
/*                                                                     */
/* The cure holds the opening chunks instead of playing them:          */
/* while the parent face is pending, chunks queue (the engine-         */
/* hold's shape) and replay through the normal chunk path the          */
/* moment the face settles — paired when it attached, local when       */
/* it fell back — so the greeting is the first thing the face          */
/* ever lip-syncs. The hold is bounded two ways (a deadline and        */
/* an audio-size cap): a face that out-stays them releases the         */
/* hold and the session continues exactly as it does today             */
/* (voice-first, face attaches when it lands). The socket, the         */
/* mic and the visitor's ability to speak are never held — only        */
/* the assistant's opening audio waits, and only while no               */
/* persona segment is pending (a segment's voice-first window       */
/* has its own hold — the SEGMENT SPEECH HOLD below).                 */
/* ------------------------------------------------------------------ */

/** How long the opening chunks may wait for the parent face to
 *  settle before the hold releases and they play voice-first.
 *  A healthy face start (token + LiveKit connect + first frame)
 *  lands in ~2–4 s; the cap trims the pathological tail so the
 *  greeting is never held hostage to a stuck face. */
export const GREETING_FACE_HOLD_MS = 3_500;

/** How much opening audio (seconds of PCM) may queue before
 *  the hold releases early — the burst backstop, mirroring the
 *  engine hold's size cap: a greeting delivered faster than
 *  real time must not pile up unbounded behind the wait. */
export const GREETING_FACE_HOLD_MAX_SEC = 4;

/** Should this chunk be held for the pending parent face?
 *  Only the parent start's own window holds: no persona
 *  segment pending (the segment speech hold below owns that
 *  window), the session not paused (a handoff leg's preserved
 *  frame must not be disturbed) and not a cached replay
 *  (replay is local by definition and never awaits a face).
 *  Once the hold has released — settle, deadline or cap — it
 *  never re-arms for this session. */
export function greetingHoldActive(input: {
  released: boolean;
  parentFacePending: boolean;
  segmentFacePending: boolean;
  paused: boolean;
  replaying: boolean;
}): boolean {
  return !input.released
    && input.parentFacePending
    && !input.segmentFacePending
    && !input.paused
    && !input.replaying;
}

/* ------------------------------------------------------------------ */
/* SEGMENT SPEECH HOLD (2026-12-15 — handoff face-lag forensics).     */
/*                                                                     */
/* A presenter handoff whose incoming face is not ready at cut-over    */
/* resolves VOICE-FIRST (lib/personaSwap cutoverMode): the segment     */
/* socket connects at once and the incoming persona starts speaking    */
/* over the OUTGOING persona's portrait, the face attaching whenever   */
/* it lands. When the staged face start is merely slow, the takeover   */
/* lands in a second or two and nobody notices. When Simli DROPS the   */
/* staged start (settled failure, classified provider-drop), the       */
/* post-drop cold re-start — fresh token, LiveKit reconnect, first     */
/* frame, internal retries — outruns every bound in the system: in     */
/* Ron's 2026-12-15 session Sara spoke for 17.7 s behind Aspen's       */
/* face before her own face took over. Ron's rule: the outgoing        */
/* avatar announces, then the incoming avatar must be ACTUALLY        */
/* LOADED on screen before they start talking.                         */
/*                                                                     */
/* The cure mirrors the greeting hold above: when a cut-over resolves  */
/* voice-first, the segment socket still connects (continuity, recap   */
/* and mic all proceed — the hold is on SPEECH, not the socket, so     */
/* watchdog-forced executions respect it too), but the incoming        */
/* persona's opening chunks QUEUE in playPcmChunk instead of playing   */
/* locally. The queue releases PAIRED at the face takeover             */
/* (runFaceTakeover — the held line becomes the first speech the       */
/* incoming face ever lip-syncs), or voice-first exactly as before     */
/* when a bound expires: the 2026-11-10 invariant ("a face can delay   */
/* its own picture, never the conversation") survives as the           */
/* FALLBACK, not the default. The pre-cut-over revival hold            */
/* (FACE_REVIVAL_HOLD_MS) is this hold's first phase: it can still     */
/* win a face-first cut-over outright, and the speech hold covers      */
/* whatever it could not recover.                                      */
/* ------------------------------------------------------------------ */

/** How long a voice-first segment's opening speech may wait for
 *  its face to take over before the hold releases and the speech
 *  plays voice-first exactly as it did before this hold existed.
 *  Measured from the cut-over (where the component arms it).
 *  Sized from the forensics session: a healthy cold face start
 *  lands in ~2–9.4 s, and the post-drop recovery that motivated
 *  this hold took 17.7 s — the deadline covers that recovery
 *  with a small margin instead of cutting it off mid-heal. */
export const SEGMENT_FACE_HOLD_MS = 20_000;

/** How much opening audio (seconds of PCM) may queue before
 *  the hold releases early — the burst backstop, the greeting
 *  hold's shape: a segment opening is one short line, and a
 *  model that overruns the cap releases rather than piling up
 *  unbounded behind the wait. */
export const SEGMENT_FACE_HOLD_MAX_SEC = 4;

/** Should this chunk be held for the pending segment face?
 *  Only the voice-first segment window holds: a segment face
 *  attach is pending and the hold armed for it has not
 *  released. The exclusions mirror the greeting hold's exactly:
 *  a paused session never holds (while a Twilio handoff leg is
 *  live the leg owns the session — its capture/playback pause
 *  must not be disturbed, and the leg's return path owns what
 *  plays next), and a cached replay never holds (replay is
 *  local by definition and never awaits a face). Once the hold
 *  has released — takeover, deadline or cap — it never re-arms
 *  for that segment. */
export function segmentHoldActive(input: {
  released: boolean;
  segmentFacePending: boolean;
  paused: boolean;
  replaying: boolean;
}): boolean {
  return !input.released
    && input.segmentFacePending
    && !input.paused
    && !input.replaying;
}
