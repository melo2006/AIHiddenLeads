/**
 * Parent-face establishment watchdog (2026-12-11 — Ron's EMD demo
 * session 517f14d2, 10:49 EST).
 *
 * The voice-first start gate (lib/faceStartGate) lets a parent
 * conversation proceed on voice alone while its Simli face is still
 * starting, on the promise that the face "attaches when it lands".
 * But when the face start NEVER settles — no resolution, no
 * rejection, the start promise simply never comes back — nothing
 * on the parent path ever looked at the face again: no re-kick, no
 * timeout, no stamp. The session ran voice-only over the still
 * portrait for its whole life (517f14d2: every playout stamp read
 * path=none, the face never live, her lips never moved while her
 * voice clipped on). The only re-kick machinery in the product —
 * runFaceRevivalStart plus the liveness/frame probe — was wired
 * exclusively to handoff-return and persona pre-stage triggers,
 * which a plain parent start never fires.
 *
 * The watchdog closes that hole for the PARENT face. It is armed
 * at the two moments a parent session is known to be running
 * without its face:
 *
 *  1. the start gate passes VOICE-FIRST with the face unsettled
 *     (parentFacePendingRef), or
 *  2. a late settlement lands FALLBACK (the face start failed
 *     after the gate — the voice-only fallback engaged, but the
 *     face instance is still mounted and a bounded revival may
 *     yet land it).
 *
 * While armed it samples the active face's liveness every
 * FACE_WATCHDOG_INTERVAL_MS. A face that reads not-live and
 * not-starting earns ONE revival start per sample through the
 * SHARED machinery (runFaceRevivalStart — liveness-gated, one
 * silent single-attempt start, never a second Simli session),
 * up to FACE_WATCHDOG_MAX_KICKS kicks. The watch disarms the
 * moment the face reads live, when the kick budget is spent, or
 * when the session ends / its generation moves on (the caller's
 * isWatching goes false). During a connected handoff leg it
 * samples but NEVER kicks — the handoff-return probe owns that
 * window and the leg's preserved frame must not be disturbed.
 *
 * Every kick and every terminal outcome is stamped through the
 * faceDiag channel (config.faceDiag on the session row, the
 * micDiag/handoffDiag sibling), and the parent face's settlement
 * itself — attach or fallback, with the classified failure reason
 * — is stamped at the gate and at a late settle, so a session
 * whose face never landed explains itself from the record instead
 * of leaving another silent portrait to guess at.
 */

import type { FaceRevivalStartResult } from "./personaSwap";

/** How often the armed watchdog samples the parent face. */
export const FACE_WATCHDOG_INTERVAL_MS = 10_000;

/** The most revival starts one armed watch may spend. Bounded so
 *  a face that cannot start is retried a few times across ~30 s
 *  and then left alone — the session continues voice-only, exactly
 *  as the fallback intends, instead of burning Simli starts. */
export const FACE_WATCHDOG_MAX_KICKS = 3;

export interface FaceWatchdogDeps {
  /** The active face's liveness; null when no handle answers (the
   *  face is not mounted — nothing to kick, the watch waits). */
  readLiveness: () => { live: boolean; starting: boolean } | null;
  /** One bounded revival start through the shared machinery. */
  kickRevival: () => Promise<FaceRevivalStartResult>;
  /** False once the session ended or its generation moved on:
   *  the watch stops silently (no stamp — the record's other
   *  channels already say the session ended). */
  isWatching: () => boolean;
  /** True while a handoff leg is connected: the return probe owns
   *  that window, so the watch samples but never kicks. */
  inHandoffLeg: () => boolean;
  /** The faceDiag stamp sink: every kick and terminal outcome. */
  stamp: (detail: string) => void;
  intervalMs?: number;
  maxKicks?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface FaceWatchdogOutcome {
  /** live — the face came live and the watch disarmed;
   *  capped — the kick budget was spent with the face still down;
   *  stopped — the session ended / the watch was disarmed first. */
  end: "live" | "capped" | "stopped";
  /** Revival starts spent before the watch ended. */
  kicks: number;
}

export async function runFaceWatchdog(deps: FaceWatchdogDeps): Promise<FaceWatchdogOutcome> {
  const intervalMs = deps.intervalMs ?? FACE_WATCHDOG_INTERVAL_MS;
  const maxKicks = deps.maxKicks ?? FACE_WATCHDOG_MAX_KICKS;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); }));
  let kicks = 0;
  while (deps.isWatching()) {
    await sleep(intervalMs);
    if (!deps.isWatching()) break;
    const snap = deps.readLiveness();
    if (snap?.live) {
      deps.stamp(faceWatchdogEndDiag("live", kicks));
      return { end: "live", kicks };
    }
    // A connected handoff leg owns the face: the return probe
    // samples and revives on ITS schedule, and the preserved
    // frame is all the visitor has during the call. Sample-only.
    if (deps.inHandoffLeg()) continue;
    // No handle yet (face not mounted) or a start already in
    // flight: nothing safe to kick — a revival start is gated on
    // exactly this read, and restarting a starting face is the
    // defect-1 trap. Wait for the next sample.
    if (!snap || snap.starting) continue;
    if (kicks >= maxKicks) {
      deps.stamp(faceWatchdogEndDiag("capped", kicks));
      return { end: "capped", kicks };
    }
    kicks += 1;
    let result: FaceRevivalStartResult;
    try {
      result = await deps.kickRevival();
    } catch {
      result = "failed";
    }
    deps.stamp(faceWatchdogKickDiag(kicks, result));
    // The kick's own read raced the sample: the face was already
    // live by the time the shared machinery looked. The watch's
    // work is done either way.
    if (result === "already-live") {
      deps.stamp(faceWatchdogEndDiag("live", kicks));
      return { end: "live", kicks };
    }
  }
  return { end: "stopped", kicks };
}

/* ------------------------------------------------------------------ */
/* Session-record stamps (config.faceDiag) — the micDiag sibling:      */
/* same `k=v;` detail line, same payload shape, same signature.        */
/* ------------------------------------------------------------------ */

/** One watchdog revival start: which attempt, and what the shared
 *  machinery answered. */
export function faceWatchdogKickDiag(attempt: number, result: FaceRevivalStartResult): string {
  return `ev=face-watchdog;act=kick;n=${attempt};res=${result}`;
}

/** The watch's terminal outcome: the face came live, or the kick
 *  budget ran out with the face still down. */
export function faceWatchdogEndDiag(end: "live" | "capped", kicks: number): string {
  return `ev=face-watchdog;act=${end};n=${kicks}`;
}

/** The parent face's settlement at the start gate / late settle:
 *  attach (the face landed) or fallback (voice-only), with the
 *  classified failure reason (classifyFaceStartFailure's
 *  vocabulary, or the liveness failureReason) — 'none' when the
 *  face attached. */
export function faceSettleDiag(outcome: "attach" | "fallback", reason: string | null): string {
  return `ev=face-settle;out=${outcome};reason=${reason ?? "none"}`;
}

/** A Simli client event ('stop' / 'error') that arrived AFTER
 *  the face had reached live (2026-12-14 — lip-sync forensics
 *  F4). Before this stamp, a post-establishment death left no
 *  trace of its own: Pro Car session 3fa71aea's face died at
 *  ~221 s and the record could not say whether the provider
 *  closed the session, the transport failed, or the room
 *  degraded — the client's own handlers stamped nothing. Only
 *  post-live events stamp (a startup stop/error already lands
 *  on the record as the start's classified failure), and the
 *  act token distinguishes a provider close ('stop') from a
 *  transport failure ('error') — the fork between the
 *  maxIdleTime suspect and the SDK-retry suspect. */
export function faceClientEventDiag(event: "stop" | "error"): string {
  return `ev=face-client;act=${event}`;
}

/** One start() attempt's outcome (2026-12-14 — lip-sync
 *  forensics F4/F6): which attempt, whether it landed, and the
 *  classified failure reason when it did not ('none' on a
 *  landing). Pro Car session 27ada7ac's face took 32 s to
 *  attach — consistent with one failed attempt plus a retry
 *  under the 12 s + 8 s deadlines — but no per-attempt outcome
 *  was stamped anywhere, so the failing attempt could not be
 *  named. With this stamp, the next slow start names it. */
export function faceStartAttemptDiag(attempt: number, ok: boolean, reason: string | null): string {
  return `ev=face-start;att=${attempt};ok=${ok ? 1 : 0};reason=${reason ?? "none"}`;
}

export interface FaceDiagPayload {
  sessionId: string;
  detail: string;
  at: number;
}

export function faceDiagPayload(sessionId: string, detail: string, at: number): FaceDiagPayload {
  return { sessionId, detail: detail.slice(0, 400), at };
}

export function faceDiagSignature(payload: FaceDiagPayload): string {
  return `${payload.sessionId}|${payload.detail}`;
}
