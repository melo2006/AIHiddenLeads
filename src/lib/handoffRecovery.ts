/**
 * Handoff-leg recovery (2026-11-14): the three client-side defects
 * behind tonight's failed manager-handoff returns, and the pure
 * helpers that fix them. Forensics (homepage Aspen sessions,
 * 2026-11-14 ~21:00 EST, Edge route):
 *
 *  1. MIC DEATH ON RETURN. The handoff machinery pauses Gemini
 *     capture during the Twilio browser leg and retains the voice
 *     session for return — but a socket drop mid-leg (1006/1011)
 *     runs the FULL teardown, which stops the mic tracks, and the
 *     silent reconnect then re-acquires the microphone with a
 *     fresh getUserMedia — outside any user gesture, while the
 *     Twilio device is still releasing its own capture. That call
 *     rejected NotAllowedError: the return session's authorization
 *     row was created and the session NEVER STARTED, and the panel
 *     showed "Microphone permission was denied". The fix below
 *     retains the pre-handoff stream across a handoff-adjacent
 *     teardown (visit-scoped stash, the same pattern as the
 *     persona-chain stash) and lets the return start adopt the
 *     still-live stream instead of asking the browser again.
 *
 *  2. ANNOUNCEMENT REPLAY. A return that lands as a NEW session
 *     is built from the visit-memory recap, whose last assistant
 *     line is the transfer announcement itself ("I'll transfer you
 *     to Ron … now. I'll stay right here until you're through…").
 *     The drop-reconnect opening tells the model to continue from
 *     the recap, so the return session opened by RE-SPEAKING the
 *     announcement, concatenated with the welcome-back. The
 *     announcement is a say-it-once line: it is stripped from the
 *     recap, and a [visit fact] line (the teamIntroSeen pattern)
 *     tells the return session the transfer was already announced
 *     and how the leg ended.
 *
 *  3. NO HANDOFF OUTCOME ON THE RECORD. Whether the manager's
 *     phone rang, connected, or the return even started was
 *     unknowable from the session row. The handoffDiag stamp
 *     below (playoutDiag/micDiag's sibling — same `k=v;` line,
 *     same gemini-session diag channel, landing at
 *     config.handoffDiag) records: announced, leg started, leg
 *     outcome, return started / return failed, and the mic state
 *     on return. Sessions with no handoff never stamp, so their
 *     records stay byte-identical.
 */

import { RECAP_ELISION_LINE } from "../../supabase/functions/_shared/recap-builder";

/* ------------------------------------------------------------------ */
/* 1 — retained microphone stream (page-visit scope).                  */
/* ------------------------------------------------------------------ */

/** Structural minimum of a MediaStream for the retention logic —
 *  the real MediaStream satisfies it, and tests can fake it. */
export interface MicStreamLike {
  getAudioTracks(): { readyState: string; stop(): void }[];
}

/** True when the stream carries at least one audio track that has
 *  not ended. A retained stream whose track ended while stashed
 *  (permission revoked, device unplugged) is NOT reusable — the
 *  return start must fall back to a fresh getUserMedia. */
export function micStreamIsLive(stream: MicStreamLike | null | undefined): boolean {
  if (!stream) return false;
  try {
    return stream.getAudioTracks().some((t) => t.readyState === "live");
  } catch {
    return false;
  }
}

/** The stream a (re)start should capture from: the stream already
 *  wired in wins, then the retained handoff stream; null when
 *  neither is live and the caller must ask the browser again. */
export function reusableMicStream<T extends MicStreamLike>(
  current: T | null | undefined,
  retained: T | null | undefined,
): T | null {
  if (micStreamIsLive(current)) return current as T;
  if (micStreamIsLive(retained)) return retained as T;
  return null;
}

/** The start path's microphone request — ALWAYS a promise. A live
 *  retained stream is adopted as-is (wrapped in Promise.resolve);
 *  only a null retained stream runs the fresh-request factory.
 *  (2026-11-21, homepage-test item 11b: the composition used to be
 *  `retainedMic ?? getUserMedia(...)` annotated Promise<MediaStream> —
 *  with a retained stream the value WAS the raw stream, and the
 *  caller's .then() on it threw "dg.then is not a function" on every
 *  handoff return, killing the return session.) */
export function micRequestPromise<T>(
  retained: T | null | undefined,
  freshRequest: () => Promise<T>,
): Promise<T> {
  return retained ? Promise.resolve(retained) : freshRequest();
}

let retainedHandoffMic: MicStreamLike | null = null;

/** Stash the live pre-handoff stream instead of stopping its
 *  tracks at teardown. A non-live stream is never stashed. A
 *  previously stashed stream it replaces is stopped (it was
 *  superseded without being consumed). */
export function retainHandoffMic(stream: MicStreamLike | null | undefined): void {
  if (retainedHandoffMic && retainedHandoffMic !== stream) clearRetainedHandoffMic();
  retainedHandoffMic = micStreamIsLive(stream) ? (stream as MicStreamLike) : null;
}

/** Consume the stash for a return start: returns the stream when
 *  its track is still live; an ended stash is stopped and dropped
 *  (returns null → the caller re-acquires). One-shot: a second
 *  take returns null. */
export function takeRetainedHandoffMic<T extends MicStreamLike>(): T | null {
  const stream = retainedHandoffMic;
  retainedHandoffMic = null;
  if (!stream) return null;
  if (!micStreamIsLive(stream)) {
    try { stream.getAudioTracks().forEach((t) => t.stop()); } catch { /* already gone */ }
    return null;
  }
  return stream as T;
}

/** Stop and drop any stashed stream (a deliberate end of the
 *  conversation: the mic must not stay hot on the visitor's say-so
 *  ending). */
export function clearRetainedHandoffMic(): void {
  const stream = retainedHandoffMic;
  retainedHandoffMic = null;
  if (stream) {
    try { stream.getAudioTracks().forEach((t) => t.stop()); } catch { /* already gone */ }
  }
}

/** Test hook: is a stream currently stashed? */
export function hasRetainedHandoffMic(): boolean {
  return retainedHandoffMic !== null;
}

/* ------------------------------------------------------------------ */
/* 2 — recap hygiene: the announcement is said ONCE.                   */
/* ------------------------------------------------------------------ */

/** Structural minimum of a transcript turn for recap building —
 *  GeminiConversation's Turn satisfies it. */
export interface RecapTurnLike {
  role: string;
  text: string;
}

/** Every server-built transfer announcement opens with this
 *  invariant prefix (see managerTransferAnnouncement in
 *  supabase/functions/_shared/manager-transfer.ts — role, realtor,
 *  named-manager and generic variants all share it). The client
 *  only ever treats a line carrying it as the announcement. */
export const HANDOFF_ANNOUNCEMENT_PREFIX = "I'll transfer you to ";

/** True when a line of text is the transfer announcement (the
 *  model's spoken line may carry surrounding whitespace). */
export function isHandoffAnnouncement(text: string): boolean {
  return typeof text === "string" && text.trimStart().startsWith(HANDOFF_ANNOUNCEMENT_PREFIX);
}

/**
 * Remove the announcement turn(s) from the turns a return
 * session's recap is built from. Only ASSISTANT turns whose text
 * matches the captured announcement exactly (trimmed) are cut —
 * a visitor quoting the line, or any other assistant line, is
 * untouched. Returns the input array unchanged when nothing
 * matches, so non-handoff recaps stay byte-identical.
 */
export function stripHandoffAnnouncement<T extends RecapTurnLike>(turns: T[], announcement: string | null | undefined): T[] {
  const target = typeof announcement === "string" ? announcement.trim() : "";
  if (!target) return turns;
  const kept = turns.filter((t) => !(t.role === "assistant" && t.text.trim() === target));
  return kept.length === turns.length ? turns : kept;
}

export type HandoffOutcomeFact = "completed" | "unavailable" | "unknown";

/**
 * The combined budget for a handoff-return resumeContext (recap +
 * visit fact): Publish #63 raised gemini-session's resumeContext
 * cap to 16,000, and the recap itself now caps at 14,000
 * (_shared/recap-builder.ts), so the fact rides appended without
 * trimming in practice. The old 1,600 budget TAIL-SLICED the recap
 * to make room — structurally cutting the conversation's opening
 * (the visitor's name, the first criteria) out of the return
 * session's memory. This fit is the safety net for an over-budget
 * recap: whole lines drop from the MIDDLE (just before the elision
 * marker when one is present, else the middle line), so the
 * opening and the freshest exchanges are the last things to go.
 */
export const HANDOFF_RECAP_MAX_CHARS = 15_900;

export function fitHandoffRecap(recap: string, fact: string, maxChars: number = HANDOFF_RECAP_MAX_CHARS): string {
  if (`${recap}\n${fact}`.length <= maxChars) return `${recap}\n${fact}`;
  const lines = recap.split("\n");
  while (lines.length > 4 && `${lines.join("\n")}\n${fact}`.length > maxChars) {
    const marker = lines.indexOf(RECAP_ELISION_LINE);
    const idx = marker > 0 ? marker - 1 : Math.floor(lines.length / 2);
    lines.splice(idx, 1);
  }
  return `${lines.join("\n")}\n${fact}`;
}

/** The [visit fact] line appended to a return session's recap
 *  (the teamIntroSeen pattern in GeminiConversation): data for
 *  the opening instruction, telling the return session the
 *  transfer was ALREADY announced and how the leg ended — so it
 *  never re-announces a transfer the visitor already heard
 *  about, and the welcome-back comes from the handoff_ended
 *  injection, not from re-running the transfer beat. */
export function handoffVisitFact(outcome: HandoffOutcomeFact): string {
  const outcomeText = outcome === "completed"
    ? "the visitor spoke with the manager and the call ended"
    : outcome === "unavailable"
      ? "no manager answered, or the connection was unavailable"
      : "the leg was interrupted before its outcome was known";
  return `[visit fact] managerHandoff: a manager transfer was already announced to the visitor word for word and the browser handoff leg has ended (${outcomeText}). Do not announce a transfer again.`;
}

/* ------------------------------------------------------------------ */
/* 3 — handoffDiag stamp (config.handoffDiag record).                  */
/* ------------------------------------------------------------------ */

export type HandoffDiagEvent = "announced" | "leg-started" | "ended" | "interrupted" | "return-ok" | "return-failed" | "face-revival";
/** The leg outcome as the stamping side knows it: the terminal
 *  outcome the handoff component reported, or 'unknown' when the
 *  leg was cut before any outcome existed. '-' before the leg. */
export type HandoffDiagOutcome = "completed" | "unavailable" | "unknown" | "-";
/** Mic state at stamp time: 'live' = a capture track is live;
 *  'reused' = the return start adopted the retained pre-handoff
 *  stream; 'denied' = the return start's fresh getUserMedia was
 *  refused; otherwise the micDiag track vocabulary. */
export type HandoffDiagMic = "live" | "reused" | "denied" | "muted" | "ended" | "none" | "unknown";

export interface HandoffDiagStamp {
  event: HandoffDiagEvent;
  outcome: HandoffDiagOutcome;
  mic: HandoffDiagMic;
  /** Face-revival outcome (2026-11-24): present ONLY on the
   *  'face-revival' stamp — the handoffFaceRevivalDiag value for
   *  the return probe. Stamps without it render byte-identically
   *  to before, so older records and tests stay comparable. */
  face?: string;
}

/** The compact one-line form stored in the session record, in
 *  the same `k=v;` style as playoutDiagDetail / micDiagDetail so
 *  a SQL eyeball reads all three the same way. */
export function handoffDiagDetail(s: HandoffDiagStamp): string {
  return [`ev=${s.event}`, `out=${s.outcome}`, `mic=${s.mic}`, ...(s.face ? [`face=${s.face}`] : [])].join(";");
}

export interface HandoffDiagPayload {
  sessionId: string;
  detail: string;
  at: number;
}

export function handoffDiagPayload(sessionId: string, stamp: HandoffDiagStamp, at: number): HandoffDiagPayload {
  return { sessionId, detail: handoffDiagDetail(stamp).slice(0, 400), at };
}

/** Dedupe key (session-scoped, like micDiagSignature): a new
 *  session's first stamp always lands; identical repeats within
 *  a session post once. */
export function handoffDiagSignature(payload: HandoffDiagPayload): string {
  return `${payload.sessionId}|${payload.detail}`;
}

/* ------------------------------------------------------------------ */
/* 4 — face revival on handoff return (2026-11-24).                    */
/*                                                                     */
/* Ron's session 4656e8c4: after a ~67 s phone handoff leg Aspen       */
/* resumed speaking in the browser but her lips never moved. On leg    */
/* start the client pauses capture, clears playback and suspends the   */
/* playback context — starving the Simli face — and on leg end it      */
/* unpauses, resumes and sends handoff_ended, but NEVER checked or     */
/* revived the face: the preserved last frame just stayed up while     */
/* her voice played over it. The persona-swap path already owns the    */
/* cure (ONE bounded revival start on a dead instance — see            */
/* runFaceRevivalStart in lib/personaSwap.ts); the return path now     */
/* probes for the disease and applies that same cure:                  */
/*                                                                     */
/*   - the probe starts at the FIRST post-return audio chunk (the      */
/*     caller arms it at leg end and fires it from the chunk path),    */
/*     so it overlaps the welcome-back line instead of delaying it;    */
/*   - it samples the face's frame counter for up to                   */
/*     HANDOFF_FACE_PROBE_MS, exiting the moment frames advance;       */
/*   - a face whose own liveness reads dead (not live, not starting)   */
/*     is declared frozen at once — it cannot advance on its own,      */
/*     so waiting out the window would only delay the revival;         */
/*   - a frozen face earns exactly ONE revival start through the       */
/*     caller's kick (the shared personaSwap machinery);               */
/*   - the outcome is stamped into handoffDiag (section 3) so a        */
/*     future occurrence is provable from the record.                  */
/* The last frame stays visible throughout — nothing here stops,       */
/* blanks or replaces the face; a revival start on the SAME instance   */
/* is the only mutation, exactly as on the swap path.                  */
/* ------------------------------------------------------------------ */

/** How long the return probe watches for face frames to advance
 *  after the first post-return audio before calling the face
 *  frozen. Shorter than the swap path's FACE_REVIVAL_HOLD_MS: the
 *  probe runs CONCURRENTLY with the welcome-back line (it never
 *  holds audio), and the dead-liveness fast path below usually
 *  resolves it in one poll — the full window is spent only on a
 *  face that claims to be live while its frames stand still. */
export const HANDOFF_FACE_PROBE_MS = 2_000;
/** Poll cadence for the return probe (the swap gate-wait's 150 ms
 *  cadence: fine enough to catch the revival window, coarse enough
 *  to cost nothing on the main thread). */
export const HANDOFF_FACE_PROBE_POLL_MS = 150;

export interface HandoffFaceRevivalKickResult {
  /** A revival start was actually run (the shared kick gates out
   *  live / already-starting instances, so attempted can be false
   *  even for a frozen verdict — the stamp records why). */
  attempted: boolean;
  /** The revival start landed (the face reported live again). */
  succeeded: boolean;
}

export interface HandoffFaceProbeDeps {
  /** The face's frame counter right now (SimliAvatar's
   *  frameCounter): strictly increasing while frames are being
   *  displayed; null when no counter is readable (no face handle,
   *  no video element, element not ready). */
  readFrame: () => number | null;
  /** The face instance's liveness snapshot, when it answers. A
   *  not-live, not-starting verdict is a face that cannot advance
   *  frames without a revival start. */
  readLiveness?: () => { live: boolean; starting: boolean } | null | undefined;
  /** ONE revival start, via the shared personaSwap machinery
   *  (runFaceRevivalStart bound to the active face handle). */
  kickRevival: () => Promise<HandoffFaceRevivalKickResult>;
  /** False once the conversation is over: the probe aborts and
   *  never revives a face for a dead session. */
  isSessionLive?: () => boolean;
  probeMs?: number;
  pollMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export interface HandoffFaceProbeOutcome {
  /** advanced: frames moved inside the window — no revival.
   *  frozen: frames never moved — one revival was kicked.
   *  unavailable: no frame counter could be read — nothing was
   *  kicked (there is no evidence the face is frozen, and a blind
   *  restart could kill a healthy face mid-line).
   *  aborted: the session ended mid-probe. */
  probe: "advanced" | "frozen" | "unavailable" | "aborted";
  revivalAttempted: boolean;
  /** Null when no revival was attempted. */
  revivalSucceeded: boolean | null;
}

/** Probe the returned face and revive it once if it is frozen.
 *  Pure orchestration over the injected reads/kick — the component
 *  owns the handles, this owns the decisions (and the tests). */
export async function runHandoffFaceRevivalProbe(deps: HandoffFaceProbeDeps): Promise<HandoffFaceProbeOutcome> {
  const probeMs = deps.probeMs ?? HANDOFF_FACE_PROBE_MS;
  const pollMs = deps.pollMs ?? HANDOFF_FACE_PROBE_POLL_MS;
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const startedAt = now();
  let baseline = deps.readFrame();
  let frozen = false;
  while (now() - startedAt < probeMs) {
    if (deps.isSessionLive && !deps.isSessionLive()) return { probe: "aborted", revivalAttempted: false, revivalSucceeded: null };
    await sleep(pollMs);
    if (deps.isSessionLive && !deps.isSessionLive()) return { probe: "aborted", revivalAttempted: false, revivalSucceeded: null };
    const frame = deps.readFrame();
    if (baseline === null && frame !== null) baseline = frame;
    else if (baseline !== null && frame !== null && frame > baseline) return { probe: "advanced", revivalAttempted: false, revivalSucceeded: null };
    const snap = deps.readLiveness?.();
    if (snap && !snap.live && !snap.starting) { frozen = true; break; }
  }
  if (!frozen) {
    if (baseline === null) return { probe: "unavailable", revivalAttempted: false, revivalSucceeded: null };
    // The window expired with a readable counter that never moved.
    frozen = true;
  }
  if (deps.isSessionLive && !deps.isSessionLive()) return { probe: "aborted", revivalAttempted: false, revivalSucceeded: null };
  const kick = await deps.kickRevival();
  return { probe: "frozen", revivalAttempted: kick.attempted, revivalSucceeded: kick.attempted ? kick.succeeded : null };
}

/** The handoffDiag `face=` value for a probe outcome — one token
 *  per distinguishable result, so the session record alone proves
 *  what the probe saw and what the revival did. */
export function handoffFaceRevivalDiag(outcome: HandoffFaceProbeOutcome): string {
  if (outcome.probe === "advanced") return "advanced";
  if (outcome.probe === "unavailable") return "no-counter";
  if (outcome.probe === "aborted") return "aborted";
  if (!outcome.revivalAttempted) return "frozen-nokick";
  return outcome.revivalSucceeded ? "frozen-revived" : "frozen-failed";
}

/* ------------------------------------------------------------------ */
/* 5 — face RESET on handoff return (2026-12-03).                      */
/*                                                                     */
/* Ron's Pro Car test (and his standing report across demos): after    */
/* the manager leg, Aspen's voice resumed and her head/eyes kept       */
/* moving — but her lips never moved again for the rest of the         */
/* session. That is a DIFFERENT failure from the frozen frame          */
/* section 4 probes for, and the probe is blind to it by              */
/* construction:                                                 */
/*                                                                     */
/*   - the face's audio and video arrive over SEPARATE channels.       */
/*     In the Simli client's livekit mode the returned video rides     */
/*     the LiveKit room, while every sendAudioData byte (the ONLY      */
/*     thing that moves her lips) rides the client's signaling         */
/*     WebSocket (simli-client: connection.signalingConnection.        */
/*     sendAudioData). One channel can die while the other lives.      */
/*   - the leg is exactly the kind of interval that kills that         */
/*     socket silently: the Twilio call takes the phone's audio        */
/*     focus, the browser tab backgrounds behind the call UI, the      */
/*     radio/network path changes. The signaling socket has NO         */
/*     reconnect and NO heartbeat in the SDK, and the app disarms      */
/*     the client's own start() retries (MAX_RETRY_ATTEMPTS = 0),     */
/*     so a dead or half-open socket is never re-established.          */
/*   - the client cannot even SEE the loss. sendPcm24k batches         */
/*     small chunks behind an 80 ms timer whose flush swallows         */
/*     send errors ("Session closed"), so sends keep reporting         */
/*     success into a dead socket: no degrade, no fallback, no         */
/*     stamp — the voice (played locally in local-first mode)          */
/*     continues over an idle-animating face whose frame counter       */
/*     ADVANCES (idle sway), so section 4's probe reads 'advanced'     */
/*     and correctly does nothing.                                     */
/*                                                                     */
/* The cure is the one Ron named: on return, recreate the avatar       */
/* session BEFORE the come-back is authored — a fresh SimliClient      */
/* is a fresh signaling socket AND a fresh media room, which cures     */
/* every variant of the class (dead socket, half-open socket, and      */
/* a server-side audio ingestion that expired over the silent leg,     */
/* none of which any client-side probe can distinguish). The           */
/* caller holds the handoff_ended send (and the capture unpause)       */
/* until the reset settles, so the first post-return chunk always      */
/* meets the face either freshly live or honestly not-live — never     */
/* a mid-reset face, whose first chunk would trip the paired-audio     */
/* guard into the session-wide portrait fallback and abort the         */
/* restart itself. The reset is raced against a cap: a reset that      */
/* cannot land inside it is reported (reset-timeout) and the           */
/* come-back proceeds anyway — the visitor is never held hostage       */
/* to a video reconnect, and a genuinely dead face degrades           */
/* through the existing sanctioned path on the first chunk.            */
/* The frozen last frame stays painted through the reset on            */
/* frame-keeping surfaces (stop()'s unboxed keepFrame); the           */
/* section-4 probe still arms after the come-back as the backstop      */
/* for a fresh face that freezes mid-line.                             */
/*                                                                     */
/* SEQUENCING UPDATE (2026-12-14, session c79bdca7 — see section       */
/* 6): the caller no longer holds the come-back for this reset.        */
/* Holding it made the reset a single point of failure in front of     */
/* the return — that session tore itself down ~0.5 s into the          */
/* leg-end sequence, before handoff_ended was sent, and the            */
/* come-back died with the session. The caller now delivers the        */
/* come-back FIRST and runs this reset in the background with the      */
/* face routing flag cleared for its duration. The invariant this      */
/* section protects is unchanged — the first post-return chunk         */
/* meets the face freshly live or honestly not-live, never             */
/* mid-reset — only the mechanism moved: from holding the send to      */
/* clearing the routing flag, so mid-reset chunks route local          */
/* instead of pairing into the half-recreated client.                  */
/* ------------------------------------------------------------------ */

/** Upper bound on the return reset: the come-back waits at most
 *  this long for the recreated face. A single-attempt Simli start
 *  typically lands in ~2–4 s (token + connect + first frame); the
 *  cap only trims the pathological tail (stalled token fetch,
 *  dead network), where holding the visitor longer buys nothing —
 *  the old face's audio channel was certainly dead too. */
export const HANDOFF_FACE_RESET_CAP_MS = 10_000;

export interface HandoffFaceResetDeps {
  /** Tear the active face's Simli session down (SimliAvatar's
   *  stop(): the last frame stays painted on frame-keeping
   *  surfaces; the client and its signaling socket are closed). */
  stop: () => void;
  /** ONE bounded silent start on the SAME instance (the caller
   *  binds start({ silent: true, maxAttempts: 1 })). Resolves
   *  true only when the fresh face is live. */
  start: () => Promise<boolean>;
  /** Complete the fresh face's sound (SimliAvatar's activate():
   *  records the sound request and arms the paired playout).
   *  Best-effort — the caller swallows its refusals (a
   *  SOUND_BLOCKED here is the tap-to-enable-sound prompt, not
   *  a reset failure: the lips are what the reset restores). */
  activate: () => Promise<unknown>;
  /** False once the conversation is over: a reset that settles
   *  after the session died reports 'aborted' and the caller
   *  delivers no come-back into the dead session. */
  isSessionLive?: () => boolean;
  capMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface HandoffFaceResetOutcome {
  /** The recreated face reported live inside the cap. Only
   *  then is activate() run and the routing latch set live. */
  succeeded: boolean;
  /** The start was still in flight when the cap fired. It is
   *  NOT awaited further; its own lifecycle decides its fate
   *  (a later chunk's degrade stops it, exactly as a slow
   *  revival start has always been treated). */
  timedOut: boolean;
  /** The session ended before or during the reset. */
  aborted: boolean;
}

/** Recreate the active face's Simli session on handoff return.
 *  Pure orchestration over the injected handle calls — the
 *  component owns the handle, this owns the sequencing, the
 *  cap and the verdict (and the tests). */
export async function runHandoffFaceReset(deps: HandoffFaceResetDeps): Promise<HandoffFaceResetOutcome> {
  const capMs = deps.capMs ?? HANDOFF_FACE_RESET_CAP_MS;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  if (deps.isSessionLive && !deps.isSessionLive()) return { succeeded: false, timedOut: false, aborted: true };
  deps.stop();
  const startPromise = (async () => {
    try { return await deps.start(); }
    catch { return false; }
  })();
  const verdict = await Promise.race([
    startPromise.then((ok) => ({ kind: "start" as const, ok })),
    sleep(capMs).then(() => ({ kind: "cap" as const, ok: false })),
  ]);
  if (deps.isSessionLive && !deps.isSessionLive()) return { succeeded: false, timedOut: verdict.kind === "cap", aborted: true };
  if (verdict.kind === "cap") return { succeeded: false, timedOut: true, aborted: false };
  if (!verdict.ok) return { succeeded: false, timedOut: false, aborted: false };
  // The fresh face is live: complete its sound before the
  // come-back is authored, so the first post-return line is
  // audible AND lip-synced, not one or the other. A refused
  // activation never fails the reset (see the deps contract).
  try { await deps.activate(); } catch { /* sound refusal is the caller's tap prompt, not a reset failure */ }
  if (deps.isSessionLive && !deps.isSessionLive()) return { succeeded: true, timedOut: false, aborted: true };
  return { succeeded: true, timedOut: false, aborted: false };
}

/** The handoffDiag `face=` value for a reset outcome — stamped
 *  under the same ev=face-revival event as the probe's tokens,
 *  so the session record distinguishes a return that reset
 *  cleanly (reset-ok) from one whose face could not be
 *  recreated before the come-back had to proceed. */
export function handoffFaceResetDiag(outcome: HandoffFaceResetOutcome): string {
  if (outcome.aborted) return "reset-aborted";
  if (outcome.timedOut) return "reset-timeout";
  return outcome.succeeded ? "reset-ok" : "reset-failed";
}

/* ------------------------------------------------------------------ */
/* 5b — ONE retry of a failed return reset (2026-12-19).               */
/*                                                                     */
/* Ron's Palmetto session 90325855: the return reset's single          */
/* silent start was invalidated mid-flight (its lifecycle was          */
/* bumped by the chunk path's session-wide fallback racing the         */
/* reset window — see the degrade gate the caller now applies          */
/* while the return guard is armed), the verdict landed               */
/* reset-failed, and NOTHING ever tried the face again: the            */
/* session watch had already ended on the cleared routing latch,      */
/* the return probe had spent itself reading no counter mid-          */
/* reset, and Frank spoke the remaining ~4 minutes over his            */
/* frozen last frame. A failed reset is exactly the transient          */
/* this machinery exists for — the leg's radio/audio-focus churn       */
/* settles within seconds — so a failed or timed-out first             */
/* attempt earns ONE bounded retry after a short settle delay,         */
/* run under the same return guard (the degrade gate stays             */
/* held, mid-retry chunks route local). An aborted attempt (the        */
/* session ended) never retries: there is nothing to restore           */
/* the face into. The retry's verdict stamps its own token              */
/* family so the record distinguishes a first-attempt cure             */
/* from a retry cure — and from a face that stayed down.               */
/* ------------------------------------------------------------------ */

/** Settle delay before the single return-reset retry: long
 *  enough for the leg's audio-focus / network churn to pass,
 *  short enough that the visitor's next sentence still meets a
 *  face that is coming back. */
export const HANDOFF_FACE_RESET_RETRY_DELAY_MS = 2_500;

/** Whether a settled return reset earns its one retry: only a
 *  genuine failure or timeout on a session that is still live.
 *  Success needs nothing; an abort means the session is gone. */
export function shouldRetryHandoffFaceReset(outcome: HandoffFaceResetOutcome, sessionLive: boolean): boolean {
  return sessionLive && !outcome.succeeded && !outcome.aborted;
}

/** The handoffDiag `face=` value for the RETRY's outcome — its
 *  own token family (reset-retry-*), so a record shows whether
 *  the face came back on the first attempt, on the retry, or
 *  not at all. */
export function handoffFaceResetRetryDiag(outcome: HandoffFaceResetOutcome): string {
  if (outcome.aborted) return "reset-retry-aborted";
  if (outcome.timedOut) return "reset-retry-timeout";
  return outcome.succeeded ? "reset-retry-ok" : "reset-retry-failed";
}

/* ------------------------------------------------------------------ */
/* 6 — teardown routing while a return is owed (2026-12-14).           */
/*                                                                     */
/* Session c79bdca7 (Dec 14, Ron's laptop test): the transfer          */
/* worked, the leg ended cleanly after ~13 s joined — and ~0.5 s       */
/* later the client ran its own full teardown and sent                 */
/* {type:'end_session', reason:'user_ended'}, killing the retained     */
/* session before either return path (the client's handoff_ended,      */
/* the proxy's handoff-clock tick) could deliver the come-back.        */
/* The trigger was the leg-end sequence itself: the come-back was      */
/* deferred behind this section's face reset (section 5), and the      */
/* teardown landed inside that window. Two changes follow:             */
/*                                                                     */
/*  - the caller now delivers the come-back FIRST (handoff_ended       */
/*    is sent before the face is touched) and runs the reset in        */
/*    the background with the face routing flag cleared, so a          */
/*    chunk arriving mid-reset routes local — the honestly             */
/*    not-live state section 5's invariant requires — instead of       */
/*    pairing into the half-recreated client;                          */
/*  - while that window is open (come-back delivered, reset not        */
/*    yet settled) the return guard is armed, and an end that is       */
/*    not the visitor's own is routed into the return path: the        */
/*    delivery (idempotent) runs, the teardown does not.               */
/*                                                                     */
/* This helper is the routing decision; the component owns the         */
/* refs it reads.                                                      */
/* ------------------------------------------------------------------ */

/** Where an end request goes: 'close' runs the normal teardown;
 *  'return' delivers the owed come-back instead and the session
 *  lives. A deliberate visitor end (panel close / explicit stop)
 *  always closes. A drop recovery already in progress keeps its
 *  teardown — its return rides the fresh-session recap path, not
 *  this session, so the guard never wedges it. */
export type HandoffEndRoute = "close" | "return";

export function handoffEndRoute(input: {
  /** The end was marked deliberate by a genuine visitor gesture
   *  (the transport End button, the shell's end control, Start
   *  Over). Programmatic callers never set this. */
  deliberate: boolean;
  /** The return guard is armed: a handoff return has been
   *  delivered and its face reset has not settled yet. */
  returnGuardArmed: boolean;
  /** A drop recovery is mid-teardown (sessionRecoveringRef):
   *  the socket is already gone and the return belongs to the
   *  fresh session the recovery is starting. */
  recoveryInProgress: boolean;
}): HandoffEndRoute {
  if (input.deliberate) return "close";
  if (input.returnGuardArmed && !input.recoveryInProgress) return "return";
  return "close";
}
