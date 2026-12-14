/**
 * Whole-life face recovery (2026-12-14 — the lip-sync forensics on
 * Ron's Dec 14 live tests, sessions 3fa71aea / 0eb1957e / 27ada7ac;
 * see research_notes/lipsync-forensics-2026-12-14/report.md).
 *
 * The establishment watchdog (lib/faceWatchdog) guards a parent
 * face only until it first reads live, then disarms. Pro Car #1
 * proved the hole that leaves: the face attached cleanly, died
 * mid-session at ~221 s (the Simli client's returned track went
 * absent, its element paused), and NOTHING watched an established
 * face — the next chunk tripped the paired-audio guard into the
 * session-wide voice-only fallback, and the face stayed dead for
 * the rest of the session, transfer return included.
 *
 * This module is the second half of the cure, built on the same
 * shape as the establishment watch (injected reads / kick / stamp,
 * pure decisions, every outcome stamped through faceDiag):
 *
 *  1. runFaceSessionWatch — a watch armed the moment a parent
 *     face is ESTABLISHED (the start gate's proceed, a late
 *     settle's attach, the warm activation's re-kick) and left
 *     armed for the session's whole life. It samples the active
 *     face's liveness; a face that reads dead earns ONE bounded
 *     revival start per sample through the shared machinery
 *     (runFaceRevivalStart — liveness-gated, never a second Simli
 *     session), up to a session-wide kick budget. It never kicks
 *     while recovery is owned elsewhere: a connected handoff leg
 *     (the return reset/probe own that window) or a live persona
 *     chain (the swap machinery owns its faces). When the session
 *     has already degraded to the voice-only fallback, the watch
 *     ends — the fallback is the sanctioned terminal state, and
 *     reviving against it would fight the degrade.
 *
 *  2. The degrade-revival ledger — the chunk path's decision
 *     (lib/avatarAudioTransition decides WHETHER a chunk degrades;
 *     this decides what happens INSTEAD of the immediate fallback):
 *     on a post-establishment not-live report, ONE bounded revival
 *     attempt runs BEFORE engageVideoFallback; the fallback waits
 *     for the revival's verdict. One attempt per death episode
 *     (an episode closes when a revival lands the face live
 *     again), a small session-wide cap, and never for a session
 *     that did not request a face at its start (the latch the
 *     handoff return also reads — see faceRequestedAtStart in
 *     GeminiConversation).
 *
 * Every kick, verdict and terminal outcome is stamped through the
 * faceDiag channel (config.faceDiag on the session row), in the
 * same `k=v;` style as the establishment watch's stamps, so the
 * next dead face explains itself from the record.
 */

import type { FaceRevivalStartResult } from "./personaSwap";

/* ------------------------------------------------------------------ */
/* 1 — the whole-life session watch.                                   */
/* ------------------------------------------------------------------ */

/** How often the armed session watch samples the established face.
 *  Tighter than the establishment watch's 10 s: a mid-session
 *  death should be caught (and its revival started) inside one
 *  visitor sentence, not two. The read itself is a synchronous
 *  liveness snapshot — the cost of a sample is negligible. */
export const FACE_SESSION_WATCH_INTERVAL_MS = 5_000;

/** The most revival starts one session watch may spend across
 *  the whole session. Bounded so a face that cannot stay up is
 *  retried a few times and then left to the sanctioned fallback
 *  instead of burning Simli starts on a flapping client. */
export const FACE_SESSION_WATCH_MAX_KICKS = 3;

export interface FaceSessionWatchDeps {
  /** The active face's liveness; null when no handle answers
   *  (the face is not mounted — nothing to kick, the watch
   *  waits). */
  readLiveness: () => { live: boolean; starting: boolean } | null;
  /** One bounded revival start through the shared machinery. */
  kickRevival: () => Promise<FaceRevivalStartResult>;
  /** False once the session ended or its generation moved on:
   *  the watch stops silently (no stamp — the record's other
   *  channels already say the session ended). */
  isWatching: () => boolean;
  /** True while face recovery is owned elsewhere — a connected
   *  handoff leg (the return reset/probe own that window) or a
   *  live persona chain (the swap machinery owns its faces):
   *  the watch samples but never kicks. */
  kickSuppressed: () => boolean;
  /** True once the session has degraded to the voice-only
   *  fallback (the face is no longer the session's audio path):
   *  the watch ends — the fallback is terminal by design. */
  sessionDegraded: () => boolean;
  /** The faceDiag stamp sink: every kick and terminal outcome. */
  stamp: (detail: string) => void;
  intervalMs?: number;
  maxKicks?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface FaceSessionWatchOutcome {
  /** degraded — the session fell back to voice-only (terminal);
   *  capped — the kick budget was spent with the face still
   *  down; stopped — the session ended / the watch was disarmed
   *  first. (There is no 'live' end: the watch lives as long as
   *  the session does.) */
  end: "degraded" | "capped" | "stopped";
  /** Revival starts spent before the watch ended. */
  kicks: number;
}

export async function runFaceSessionWatch(deps: FaceSessionWatchDeps): Promise<FaceSessionWatchOutcome> {
  const intervalMs = deps.intervalMs ?? FACE_SESSION_WATCH_INTERVAL_MS;
  const maxKicks = deps.maxKicks ?? FACE_SESSION_WATCH_MAX_KICKS;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); }));
  let kicks = 0;
  while (deps.isWatching()) {
    await sleep(intervalMs);
    if (!deps.isWatching()) break;
    if (deps.sessionDegraded()) {
      deps.stamp(faceSessionWatchEndDiag("degraded", kicks));
      return { end: "degraded", kicks };
    }
    const snap = deps.readLiveness();
    // Live: the healthy steady state — keep watching, no stamp.
    if (snap?.live) continue;
    // Recovery owned elsewhere, no handle mounted yet, or a
    // start already in flight (a revival, the handoff reset, a
    // re-kick): nothing safe to kick — restarting a starting
    // face is the defect-1 trap. Wait for the next sample.
    if (deps.kickSuppressed() || !snap || snap.starting) continue;
    if (kicks >= maxKicks) {
      deps.stamp(faceSessionWatchEndDiag("capped", kicks));
      return { end: "capped", kicks };
    }
    kicks += 1;
    let result: FaceRevivalStartResult;
    try {
      result = await deps.kickRevival();
    } catch {
      result = "failed";
    }
    deps.stamp(faceSessionWatchKickDiag(kicks, result));
    // The kick landed the face (or found it already live): the
    // episode closes and the watch simply keeps watching — a
    // later death earns its own kick against the same budget.
  }
  return { end: "stopped", kicks };
}

/* ------------------------------------------------------------------ */
/* 2 — the degrade-revival ledger (chunk path).                        */
/* ------------------------------------------------------------------ */

/** The most chunk-path revival attempts one session may spend
 *  across ALL its death episodes. A face that dies, revives and
 *  dies again earns a fresh episode each time — but a client
 *  that flaps forever must still land on the sanctioned
 *  fallback, so the session total is capped. */
export const FACE_DEGRADE_REVIVAL_MAX_TOTAL = 3;

export interface DegradeRevivalLedger {
  /** A revival attempt is running right now: the fallback
   *  waits for its verdict ('hold'). */
  inFlight: boolean;
  /** This death episode's one attempt has been spent: further
   *  degrading chunks fall back immediately. Reset when a
   *  revival lands the face live (a new episode begins). */
  episodeSpent: boolean;
  /** Revival attempts spent this session, all episodes. */
  total: number;
}

export const INITIAL_DEGRADE_REVIVAL_LEDGER: DegradeRevivalLedger = { inFlight: false, episodeSpent: false, total: 0 };

export type DegradeRevivalDecision =
  /** Run the one bounded revival attempt before degrading. */
  | "revive"
  /** Engage the voice-only fallback now (today's behavior). */
  | "fallback"
  /** A revival is already in flight: play this chunk locally
   *  and let the revival's verdict decide the fallback. */
  | "hold";

/**
 * What a post-establishment degrading chunk does. Revival comes
 * first only when the session requested a face at its start
 * (a voice-only session has nothing to revive) and this death
 * episode still has its attempt. A session whose face was never
 * requested, or whose episode/session budget is spent, degrades
 * exactly as it always has.
 */
export function degradeRevivalDecision(ledger: DegradeRevivalLedger, faceRequestedAtStart: boolean): DegradeRevivalDecision {
  if (!faceRequestedAtStart) return "fallback";
  if (ledger.inFlight) return "hold";
  if (ledger.episodeSpent || ledger.total >= FACE_DEGRADE_REVIVAL_MAX_TOTAL) return "fallback";
  return "revive";
}

/** Spend the episode's attempt: the revival is now in flight. */
export function degradeRevivalBegin(ledger: DegradeRevivalLedger): DegradeRevivalLedger {
  return { inFlight: true, episodeSpent: true, total: ledger.total + 1 };
}

/** Settle a finished revival. A revival that landed the face
 *  closes the episode (the next death earns a fresh attempt);
 *  a failed one leaves the episode spent, so the fallback the
 *  caller engages next is final for this death. */
export function degradeRevivalSettle(ledger: DegradeRevivalLedger, revived: boolean): DegradeRevivalLedger {
  return revived
    ? { inFlight: false, episodeSpent: false, total: ledger.total }
    : { ...ledger, inFlight: false };
}

/* ------------------------------------------------------------------ */
/* Session-record stamps (config.faceDiag) — the faceWatchdog         */
/* stamp family sibling: same `k=v;` detail line, same style.         */
/* ------------------------------------------------------------------ */

/** One session-watch revival start: which attempt, and what the
 *  shared machinery answered. */
export function faceSessionWatchKickDiag(attempt: number, result: FaceRevivalStartResult): string {
  return `ev=face-session-watch;act=kick;n=${attempt};res=${result}`;
}

/** The session watch's terminal outcome: the session degraded
 *  to voice-only, or the kick budget ran out with the face
 *  still down. */
export function faceSessionWatchEndDiag(end: "degraded" | "capped", kicks: number): string {
  return `ev=face-session-watch;act=${end};n=${kicks}`;
}

/** The chunk-path revival's verdict: 'revived' when the face is
 *  live again and the paired path is restored; otherwise the
 *  shared machinery's own result token (failed / no-handle /
 *  already-starting), so the record says why the fallback that
 *  followed was final. */
export function faceDegradeRevivalDiag(result: "revived" | FaceRevivalStartResult): string {
  return `ev=face-degrade-revival;res=${result}`;
}
