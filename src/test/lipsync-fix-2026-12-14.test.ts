// Lip-sync fix (2026-12-14 — Ron's Dec 14 live tests; forensics in
// research_notes/lipsync-forensics-2026-12-14/report.md). Two
// confirmed defects:
//   1. The greeting is generated the moment the voice socket
//      opens — always inside the face-pending window — and
//      chunks in that window route local, never reaching Simli:
//      the greeting played with frozen lips. Cure: the greeting
//      face hold (lib/faceStartGate) queues opening chunks until
//      the face settles.
//   2. A mid-session Simli death was terminal: the paired-audio
//      guard degraded to the voice-only fallback instantly, the
//      establishment watchdog had already disarmed at first
//      live, and the handoff return's reset/probe were gated on
//      the very flag the degrade cleared. Cure: the whole-life
//      session watch + revive-before-degrade ledger + the
//      face-requested-at-start latch (lib/faceSessionRecovery),
//      plus the faceDiag death/attempt stamps (SimliAvatar).
// These tests pin the pure decisions, the watch's behavior, the
// stamp shapes, and the component wiring.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { greetingHoldActive, GREETING_FACE_HOLD_MAX_SEC, GREETING_FACE_HOLD_MS } from '@/lib/faceStartGate';
import {
  degradeRevivalBegin,
  degradeRevivalDecision,
  degradeRevivalSettle,
  faceDegradeRevivalDiag,
  faceSessionWatchEndDiag,
  faceSessionWatchKickDiag,
  runFaceSessionWatch,
  FACE_DEGRADE_REVIVAL_MAX_TOTAL,
  FACE_SESSION_WATCH_INTERVAL_MS,
  FACE_SESSION_WATCH_MAX_KICKS,
  INITIAL_DEGRADE_REVIVAL_LEDGER,
  type DegradeRevivalLedger,
  type FaceSessionWatchDeps,
} from '@/lib/faceSessionRecovery';
import { faceClientEventDiag, faceStartAttemptDiag } from '@/lib/faceWatchdog';
import type { FaceRevivalStartResult } from '@/lib/personaSwap';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

describe('greeting face hold decision (Defect 1)', () => {
  const base = { released: false, parentFacePending: true, segmentFacePending: false, paused: false, replaying: false };
  it('holds an opening chunk while the parent face is pending', () => {
    expect(greetingHoldActive(base)).toBe(true);
  });
  it('never holds after the hold released (settle, deadline or cap)', () => {
    expect(greetingHoldActive({ ...base, released: true })).toBe(false);
  });
  it('never holds once the face settled (pending cleared)', () => {
    expect(greetingHoldActive({ ...base, parentFacePending: false })).toBe(false);
  });
  it('never holds a segment pending — the takeover owns that window', () => {
    expect(greetingHoldActive({ ...base, segmentFacePending: true })).toBe(false);
  });
  it('never holds while paused (a handoff leg owns the face) or on replay', () => {
    expect(greetingHoldActive({ ...base, paused: true })).toBe(false);
    expect(greetingHoldActive({ ...base, replaying: true })).toBe(false);
  });
  it('the hold bounds are the forensics values (~3.5 s deadline, 4 s of audio)', () => {
    expect(GREETING_FACE_HOLD_MS).toBe(3_500);
    expect(GREETING_FACE_HOLD_MAX_SEC).toBe(4);
  });
});

describe('degrade-revival ledger (Defect 2, chunk path)', () => {
  const fresh = (): DegradeRevivalLedger => ({ ...INITIAL_DEGRADE_REVIVAL_LEDGER });
  it('a face-requested session with an unspent episode revives first', () => {
    expect(degradeRevivalDecision(fresh(), true)).toBe('revive');
  });
  it('a session that never requested a face falls back immediately', () => {
    expect(degradeRevivalDecision(fresh(), false)).toBe('fallback');
  });
  it('while a revival is in flight, chunks hold the fallback', () => {
    expect(degradeRevivalDecision({ inFlight: true, episodeSpent: true, total: 1 }, true)).toBe('hold');
  });
  it('a spent episode falls back — one attempt per death', () => {
    expect(degradeRevivalDecision({ inFlight: false, episodeSpent: true, total: 1 }, true)).toBe('fallback');
  });
  it('begin spends the episode attempt and counts the session total', () => {
    expect(degradeRevivalBegin(fresh())).toEqual({ inFlight: true, episodeSpent: true, total: 1 });
  });
  it('a landed revival closes the episode (the next death earns a fresh attempt)', () => {
    const begun = degradeRevivalBegin(fresh());
    expect(degradeRevivalSettle(begun, true)).toEqual({ inFlight: false, episodeSpent: false, total: 1 });
  });
  it('a failed revival leaves the episode spent, so the fallback is final for this death', () => {
    const begun = degradeRevivalBegin(fresh());
    expect(degradeRevivalSettle(begun, false)).toEqual({ inFlight: false, episodeSpent: true, total: 1 });
  });
  it('the session-wide cap forces the fallback however fresh the episode is', () => {
    const ledger: DegradeRevivalLedger = { inFlight: false, episodeSpent: false, total: FACE_DEGRADE_REVIVAL_MAX_TOTAL };
    expect(degradeRevivalDecision(ledger, true)).toBe('fallback');
  });
});

/** A session-watch rig: mutable liveness / suppression /
 *  degraded / watching flags, a scripted kick, a stamp
 *  collector, and a sleep that counts samples and ends the
 *  watch after a scripted number of them. */
function sessionWatchRig(opts: {
  live?: boolean;
  starting?: boolean;
  hasHandle?: boolean;
  suppressed?: boolean;
  degraded?: boolean;
  kickResult?: FaceRevivalStartResult;
  kickLandsFace?: boolean;
  samples?: number;
  maxKicks?: number;
}) {
  const rig = {
    live: opts.live ?? false,
    starting: opts.starting ?? false,
    hasHandle: opts.hasHandle ?? true,
    suppressed: opts.suppressed ?? false,
    degraded: opts.degraded ?? false,
    watching: true,
    samples: 0,
    kicks: 0,
    stamps: [] as string[],
  };
  const deps: FaceSessionWatchDeps = {
    readLiveness: () => (rig.hasHandle ? { live: rig.live, starting: rig.starting } : null),
    kickRevival: async () => {
      rig.kicks += 1;
      if (opts.kickLandsFace) rig.live = true;
      return opts.kickResult ?? 'started';
    },
    isWatching: () => rig.watching,
    kickSuppressed: () => rig.suppressed,
    sessionDegraded: () => rig.degraded,
    stamp: (detail) => { rig.stamps.push(detail); },
    maxKicks: opts.maxKicks,
    sleep: async () => {
      rig.samples += 1;
      if (rig.samples >= (opts.samples ?? 3)) rig.watching = false;
    },
  };
  return { rig, deps };
}

describe('whole-life session watch (Defect 2a)', () => {
  it('kicks a dead established face once and stamps the kick; a landed face just keeps being watched', async () => {
    const { rig, deps } = sessionWatchRig({ live: false, kickResult: 'started', kickLandsFace: true, samples: 4 });
    const outcome = await runFaceSessionWatch(deps);
    expect(rig.kicks).toBe(1);
    expect(rig.stamps).toEqual([faceSessionWatchKickDiag(1, 'started')]);
    expect(outcome).toEqual({ end: 'stopped', kicks: 1 });
  });
  it('never kicks a live face and stamps nothing', async () => {
    const { rig, deps } = sessionWatchRig({ live: true, samples: 3 });
    const outcome = await runFaceSessionWatch(deps);
    expect(rig.kicks).toBe(0);
    expect(rig.stamps).toEqual([]);
    expect(outcome.end).toBe('stopped');
  });
  it('never kicks while recovery is owned elsewhere (handoff leg / persona chain)', async () => {
    const { rig, deps } = sessionWatchRig({ live: false, suppressed: true, samples: 3 });
    await runFaceSessionWatch(deps);
    expect(rig.kicks).toBe(0);
    expect(rig.stamps).toEqual([]);
  });
  it('never kicks a starting face or a missing handle', async () => {
    const starting = sessionWatchRig({ live: false, starting: true, samples: 2 });
    await runFaceSessionWatch(starting.deps);
    expect(starting.rig.kicks).toBe(0);
    const noHandle = sessionWatchRig({ live: false, hasHandle: false, samples: 2 });
    await runFaceSessionWatch(noHandle.deps);
    expect(noHandle.rig.kicks).toBe(0);
  });
  it('ends degraded (stamped) once the session has fallen back — the fallback is terminal', async () => {
    const { rig, deps } = sessionWatchRig({ live: false, degraded: true, samples: 3 });
    const outcome = await runFaceSessionWatch(deps);
    expect(outcome).toEqual({ end: 'degraded', kicks: 0 });
    expect(rig.stamps).toEqual([faceSessionWatchEndDiag('degraded', 0)]);
    expect(rig.kicks).toBe(0);
  });
  it('spends at most the session kick budget, then ends capped (stamped)', async () => {
    const { rig, deps } = sessionWatchRig({ live: false, kickResult: 'failed', samples: 12 });
    const outcome = await runFaceSessionWatch(deps);
    expect(rig.kicks).toBe(FACE_SESSION_WATCH_MAX_KICKS);
    expect(outcome).toEqual({ end: 'capped', kicks: FACE_SESSION_WATCH_MAX_KICKS });
    expect(rig.stamps[rig.stamps.length - 1]).toBe(faceSessionWatchEndDiag('capped', FACE_SESSION_WATCH_MAX_KICKS));
  });
  it('the cadence and budget are the forensics values (5 s, 3 kicks)', () => {
    expect(FACE_SESSION_WATCH_INTERVAL_MS).toBe(5_000);
    expect(FACE_SESSION_WATCH_MAX_KICKS).toBe(3);
    expect(FACE_DEGRADE_REVIVAL_MAX_TOTAL).toBe(3);
  });
});

describe('faceDiag stamps (diagnostics, F4)', () => {
  it('stamp shapes read like the establishment watch family', () => {
    expect(faceSessionWatchKickDiag(2, 'failed')).toBe('ev=face-session-watch;act=kick;n=2;res=failed');
    expect(faceSessionWatchEndDiag('degraded', 1)).toBe('ev=face-session-watch;act=degraded;n=1');
    expect(faceDegradeRevivalDiag('revived')).toBe('ev=face-degrade-revival;res=revived');
    expect(faceDegradeRevivalDiag('no-handle')).toBe('ev=face-degrade-revival;res=no-handle');
    expect(faceClientEventDiag('stop')).toBe('ev=face-client;act=stop');
    expect(faceClientEventDiag('error')).toBe('ev=face-client;act=error');
    expect(faceStartAttemptDiag(0, false, 'timeout')).toBe('ev=face-start;att=0;ok=0;reason=timeout');
    expect(faceStartAttemptDiag(1, true, null)).toBe('ev=face-start;att=1;ok=1;reason=none');
  });
});

describe('component wiring (source pins)', () => {
  const conversation = read('src/components/GeminiConversation.tsx');
  const simli = read('src/components/SimliAvatar.tsx');
  it('playPcmChunk holds opening chunks for the pending parent face', () => {
    expect(conversation).toContain('greetingHoldActive({');
    expect(conversation).toContain('holdChunkForFace(base64, reserved)');
    // The face hold is checked before the engine hold, so a held
    // greeting cannot spill onto the sink graph first.
    expect(conversation.indexOf('holdChunkForFace(base64, reserved)')).toBeLessThan(conversation.indexOf('holdChunkForEngine(base64, reserved)'));
  });
  it('the degrade branch revives before degrading, on the ledger + latch', () => {
    expect(conversation).toContain('degradeRevivalDecision(degradeRevivalLedgerRef.current, faceRequestedAtStartRef.current)');
    expect(conversation).toContain('faceRevivalBeforeDegradeRef.current()');
    expect(conversation).toContain('runFaceSessionWatch({');
  });
  it('the handoff return reads the at-start latch, and a landed reset restores the routing flag', () => {
    expect(conversation).toContain('if (socketOpen && faceRequestedAtStartRef.current) {');
    expect(conversation).toContain('if (socketOpen && faceRequestedAtStartRef.current && returnFaceHandle) {');
    expect(conversation).toContain('if (outcome.succeeded) avatarRequestedRef.current = true;');
  });
  it('the latch is set with the routing flag at start and cleared in teardown', () => {
    expect(conversation).toContain('faceRequestedAtStartRef.current = avatarRequestedRef.current;');
    expect(conversation).toContain('faceRequestedAtStartRef.current = false;');
  });
  it('SimliAvatar stamps post-live client deaths and per-attempt start outcomes, wired on the main slot only', () => {
    expect(simli).toContain('faceClientEventDiag("stop")');
    expect(simli).toContain('faceClientEventDiag("error")');
    expect(simli).toContain('faceStartAttemptDiag(attempt, true, null)');
    expect(simli).toContain('faceStartAttemptDiag(attempt, false, classifyFaceStartFailure(lastError))');
    expect(conversation.match(/onFaceDiag=\{/g)).toHaveLength(2);
  });
});

describe('added scope — the /demo "Ask Aspen" launcher restarts a dropped session', () => {
  const conversation = read('src/components/GeminiConversation.tsx');
  const widget = read('src/components/GeminiAgentWidget.tsx');
  it('the shell state publishes needsReconnect: idle with an error showing', () => {
    expect(conversation).toContain('needsReconnect: phase === "idle" && error !== null,');
    expect(conversation).toContain('needsReconnect: boolean;');
  });
  it('the shell controls gain restart — the play-button action, guarded live/connecting', () => {
    expect(conversation).toContain('restart: () => void;');
    const restart = conversation.slice(conversation.indexOf('const restartConversation = useCallback'), conversation.indexOf('const restartConversation = useCallback') + 500);
    expect(restart).toContain('if (phase === "live" || phase === "connecting") return;');
    // Consent outstanding → surface the gate, never start bare.
    expect(restart).toContain('if (!consentReadyRef.current) { setConsentReady(false); return; }');
    expect(restart).toContain('void startConversationRef.current();');
    expect(conversation).toContain('restart: restartConversation,');
  });
  it('the widget forwards a start=true launcher event to restart only in the dropped state', () => {
    expect(widget).toContain('if(detail?.start===true && shellStateRef.current?.needsReconnect){shellControlsRef.current?.restart();}');
    // The state mirror is fed by the same publish path the
    // conversation reports through.
    expect(widget).toContain('onShellState={publishShellState}');
    expect(widget).toContain('const shellStateRef = useRef<GeminiShellState | null>(null);');
  });
});
