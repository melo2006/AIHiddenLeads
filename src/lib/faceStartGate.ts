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
/* persona segment is pending (a segment's voice-first window is       */
/* the takeover's own design, with its own re-sync).                   */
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
 *  segment pending (its takeover owns that window), the
 *  session not paused (a handoff leg's preserved frame must
 *  not be disturbed) and not a cached replay (replay is local
 *  by definition and never awaits a face). Once the hold has
 *  released — settle, deadline or cap — it never re-arms for
 *  this session. */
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
