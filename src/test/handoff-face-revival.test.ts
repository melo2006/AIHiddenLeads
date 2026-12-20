// Face revival on handoff return (2026-11-24 — Ron's session
// 4656e8c4): after a ~67 s phone handoff leg Aspen resumed speaking
// in the browser but her lips never moved. On leg start the client
// pauses capture, clears playback and suspends the playback
// context, starving the Simli face; on leg end it unpaused, resumed
// and sent handoff_ended — but NEVER checked or revived the face,
// so the preserved last frame stayed up while her voice played
// over it. The fix gives the return path the persona-swap path's
// treatment: at the first post-return audio chunk a probe watches
// the face's frame counter (~2 s); a frozen face earns ONE revival
// start through the SHARED personaSwap machinery
// (runFaceRevivalStart); the outcome is stamped into handoffDiag.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  HANDOFF_FACE_PROBE_MS,
  HANDOFF_FACE_RESET_CAP_MS,
  HANDOFF_FACE_RESET_RETRY_DELAY_MS,
  handoffDiagDetail,
  handoffDiagPayload,
  handoffFaceResetDiag,
  handoffFaceResetRetryDiag,
  handoffFaceRevivalDiag,
  runHandoffFaceReset,
  runHandoffFaceRevivalProbe,
  shouldRetryHandoffFaceReset,
  type HandoffFaceProbeDeps,
} from '@/lib/handoffRecovery';
import { runFaceRevivalStart, type FaceRevivalHandleLike } from '@/lib/personaSwap';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

/** A probe rig: a mutable frame counter + liveness, a counting
 *  kick, and a sleep that advances the rig's clock (and, when
 *  `advanceOnPoll` is set, its frames) one poll at a time. */
function probeRig(opts: {
  frames?: number | null;
  advanceOnPoll?: number;
  live?: boolean;
  starting?: boolean;
  kick?: { attempted: boolean; succeeded: boolean };
} = {}) {
  let frame = opts.frames === undefined ? 100 : opts.frames;
  const kick = vi.fn(async () => opts.kick ?? { attempted: true, succeeded: true });
  const deps: HandoffFaceProbeDeps = {
    readFrame: () => frame,
    readLiveness: () => ({ live: opts.live ?? true, starting: opts.starting ?? false }),
    kickRevival: kick,
    probeMs: 120,
    pollMs: 20,
    sleep: async () => { if (opts.advanceOnPoll) frame = (frame ?? 0) + opts.advanceOnPoll; },
  };
  return { deps, kick, setFrame: (v: number | null) => { frame = v; } };
}

describe('return probe — fires after the first post-return audio and decides from frame advancement', () => {
  it('the probe window is ~2 s', () => {
    expect(HANDOFF_FACE_PROBE_MS).toBe(2000);
  });

  it('frames advance → no revival is kicked', async () => {
    const { deps, kick } = probeRig({ advanceOnPoll: 3 });
    const outcome = await runHandoffFaceRevivalProbe(deps);
    expect(outcome).toEqual({ probe: 'advanced', revivalAttempted: false, revivalSucceeded: null });
    expect(kick).not.toHaveBeenCalled();
    expect(handoffFaceRevivalDiag(outcome)).toBe('advanced');
  });

  it('frames never advance (face claims live, frames stand still) → exactly ONE revival, success stamped', async () => {
    const { deps, kick } = probeRig({ frames: 42, kick: { attempted: true, succeeded: true } });
    const outcome = await runHandoffFaceRevivalProbe(deps);
    expect(outcome).toEqual({ probe: 'frozen', revivalAttempted: true, revivalSucceeded: true });
    expect(kick).toHaveBeenCalledTimes(1);
    expect(handoffFaceRevivalDiag(outcome)).toBe('frozen-revived');
  });

  it('a failed revival is stamped as failed, never retried inside the probe', async () => {
    const { deps, kick } = probeRig({ frames: 42, kick: { attempted: true, succeeded: false } });
    const outcome = await runHandoffFaceRevivalProbe(deps);
    expect(outcome).toEqual({ probe: 'frozen', revivalAttempted: true, revivalSucceeded: false });
    expect(kick).toHaveBeenCalledTimes(1);
    expect(handoffFaceRevivalDiag(outcome)).toBe('frozen-failed');
  });

  it('a dead face (liveness not live, not starting) is declared frozen on the first poll — the revival is not delayed by the full window', async () => {
    let polls = 0;
    const { deps, kick } = probeRig({ frames: 7, live: false });
    deps.sleep = async () => { polls += 1; };
    const outcome = await runHandoffFaceRevivalProbe(deps);
    expect(outcome.probe).toBe('frozen');
    expect(polls).toBe(1);
    expect(kick).toHaveBeenCalledTimes(1);
  });

  it('a face that is still starting is NOT declared dead — the probe waits and sees frames advance', async () => {
    let frame = 5;
    let polls = 0;
    const kick = vi.fn(async () => ({ attempted: true, succeeded: true }));
    const outcome = await runHandoffFaceRevivalProbe({
      readFrame: () => frame,
      readLiveness: () => ({ live: false, starting: polls < 2 }),
      kickRevival: kick,
      probeMs: 120,
      pollMs: 20,
      sleep: async () => { polls += 1; if (polls >= 2) frame += 4; },
    });
    expect(outcome.probe).toBe('advanced');
    expect(kick).not.toHaveBeenCalled();
  });

  it('no readable frame counter → no blind revival (a healthy face is never restarted on a guess)', async () => {
    const { deps, kick } = probeRig({ frames: null });
    deps.readFrame = () => null;
    const outcome = await runHandoffFaceRevivalProbe(deps);
    expect(outcome).toEqual({ probe: 'unavailable', revivalAttempted: false, revivalSucceeded: null });
    expect(kick).not.toHaveBeenCalled();
    expect(handoffFaceRevivalDiag(outcome)).toBe('no-counter');
  });

  it('a counter that only appears mid-probe becomes the baseline, then advancement wins', async () => {
    let frame: number | null = null;
    let polls = 0;
    const kick = vi.fn(async () => ({ attempted: true, succeeded: true }));
    const outcome = await runHandoffFaceRevivalProbe({
      readFrame: () => frame,
      readLiveness: () => ({ live: true, starting: false }),
      kickRevival: kick,
      probeMs: 120,
      pollMs: 20,
      sleep: async () => { polls += 1; if (polls === 1) frame = 10; if (polls >= 3) frame = 25; },
    });
    expect(outcome.probe).toBe('advanced');
    expect(kick).not.toHaveBeenCalled();
  });

  it('the session ending mid-probe aborts it — no revival for a dead session', async () => {
    let live = true;
    const { deps, kick } = probeRig({ frames: 9 });
    deps.isSessionLive = () => live;
    deps.sleep = async () => { live = false; };
    const outcome = await runHandoffFaceRevivalProbe(deps);
    expect(outcome.probe).toBe('aborted');
    expect(kick).not.toHaveBeenCalled();
    expect(handoffFaceRevivalDiag(outcome)).toBe('aborted');
  });

  it('a frozen face whose kick is gated out (already live/starting at kick time) stamps frozen-nokick', async () => {
    const { deps } = probeRig({ frames: 3, kick: { attempted: false, succeeded: false } });
    const outcome = await runHandoffFaceRevivalProbe(deps);
    expect(outcome).toEqual({ probe: 'frozen', revivalAttempted: false, revivalSucceeded: null });
    expect(handoffFaceRevivalDiag(outcome)).toBe('frozen-nokick');
  });
});

describe('shared revival start — the personaSwap machinery both paths run', () => {
  function fakeHandle(snap: { live: boolean; starting: boolean }, startResult: boolean | Error = true) {
    const start = vi.fn(async (_opts?: { silent?: boolean; maxAttempts?: number }) => {
      if (startResult instanceof Error) throw startResult;
      return startResult;
    });
    const handle: FaceRevivalHandleLike = { liveness: () => snap, start };
    return { handle, start };
  }

  it('a dead, idle face gets exactly one silent, single-attempt start', async () => {
    const { handle, start } = fakeHandle({ live: false, starting: false });
    await expect(runFaceRevivalStart(handle)).resolves.toBe('started');
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith({ silent: true, maxAttempts: 1 });
  });

  it('a live face is never restarted (the defect-1 trap)', async () => {
    const { handle, start } = fakeHandle({ live: true, starting: false });
    await expect(runFaceRevivalStart(handle)).resolves.toBe('already-live');
    expect(start).not.toHaveBeenCalled();
  });

  it('a starting face is left alone', async () => {
    const { handle, start } = fakeHandle({ live: false, starting: true });
    await expect(runFaceRevivalStart(handle)).resolves.toBe('already-starting');
    expect(start).not.toHaveBeenCalled();
  });

  it('a start that resolves false or throws reads as failed', async () => {
    await expect(runFaceRevivalStart(fakeHandle({ live: false, starting: false }, false).handle)).resolves.toBe('failed');
    await expect(runFaceRevivalStart(fakeHandle({ live: false, starting: false }, new Error('nope')).handle)).resolves.toBe('failed');
  });

  it('a missing or pre-liveness handle reads as no-handle', async () => {
    await expect(runFaceRevivalStart(null)).resolves.toBe('no-handle');
    await expect(runFaceRevivalStart({})).resolves.toBe('no-handle');
  });
});

describe('handoffDiag stamp — the probe outcome is provable from the record', () => {
  it('the face-revival stamp carries ev/out/mic plus the face outcome token', () => {
    expect(handoffDiagDetail({ event: 'face-revival', outcome: 'completed', mic: 'live', face: 'frozen-revived' }))
      .toBe('ev=face-revival;out=completed;mic=live;face=frozen-revived');
    expect(handoffDiagDetail({ event: 'face-revival', outcome: 'unavailable', mic: 'live', face: 'advanced' }))
      .toBe('ev=face-revival;out=unavailable;mic=live;face=advanced');
  });

  it('stamps without a face outcome render byte-identically to before', () => {
    expect(handoffDiagDetail({ event: 'ended', outcome: 'completed', mic: 'live' })).toBe('ev=ended;out=completed;mic=live');
    const payload = handoffDiagPayload('session-1', { event: 'face-revival', outcome: 'completed', mic: 'live', face: 'frozen-failed' }, 99);
    expect(payload.detail).toBe('ev=face-revival;out=completed;mic=live;face=frozen-failed');
    expect(payload.detail.length).toBeLessThanOrEqual(400);
  });
});

describe('client wiring — GeminiConversation', () => {
  const src = read('src/components/GeminiConversation.tsx');

  it('the return path arms the probe only for an in-session come-back on a face session', () => {
    const ret = src.slice(src.indexOf('const onHandoffActive'), src.indexOf('const liftContactDraft'));
    // 2026-12-14 (lip-sync forensics §4): the gate reads the
    // face-requested-at-start LATCH, not avatarRequestedRef —
    // a pre-leg degrade clears the routing flag, which used to
    // disarm this probe on exactly the returns that needed it.
    expect(ret).toContain('if (socketOpen && faceRequestedAtStartRef.current) {');
    expect(ret).toContain('handoffFaceProbeOutcomeRef.current = endedOutcome;');
    expect(ret).toContain('handoffFaceProbePendingRef.current = true;');
    // The come-back send itself is unchanged and still comes first.
    expect(ret.indexOf("type:'handoff_ended'")).toBeLessThan(ret.indexOf('handoffFaceProbePendingRef.current = true;'));
  });

  it('the probe fires at the first post-return chunk, at the head of playPcmChunk, and a replay never fires it', () => {
    const chunk = src.slice(src.indexOf('const playPcmChunk = useCallback'), src.indexOf('playPcmChunkRef.current = playPcmChunk'));
    expect(chunk).toContain('if (handoffFaceProbePendingRef.current && !captureRef.current.replaying) {');
    expect(chunk).toContain('handoffFaceProbeRef.current();');
    // Fired before the engine hold / scheduling, so it overlaps the line.
    expect(chunk.indexOf('handoffFaceProbeRef.current();')).toBeLessThan(chunk.indexOf('const captionRun'));
  });

  it('the probe reads the active face’s frame counter and kicks through the shared machinery', () => {
    // Voice-quality fix, 2026-12-11: the probe resolves the face
    // through activeFaceHandle (main slot first, like the playout
    // snapshot) — avatarRef alone can be null in a no-swap session
    // while the live face sits in the main slot.
    expect(src).toContain('const activeFaceHandle = () => mainSlotRef.current ?? avatarRef.current;');
    expect(src).toContain('readFrame: () => activeFaceHandle()?.frameCounter?.() ?? null,');
    expect(src).toContain('readLiveness: () => activeFaceHandle()?.liveness?.() ?? null,');
    expect(src).toContain('const result = await runFaceRevivalStart(activeFaceHandle());');
    expect(src).toContain('isSessionLive: () => liveRef.current,');
  });

  it('the probe outcome is stamped into handoffDiag as ev=face-revival', () => {
    expect(src).toContain('stampHandoffDiag("face-revival", handoffFaceProbeOutcomeRef.current, handoffMicState(), handoffFaceRevivalDiag(outcome));');
  });

  it('the swap-path kick now delegates to the same shared helper (no duplicated revival start)', () => {
    const kickStart = src.indexOf('kickFaceRevivalRef.current = (slot: FaceSlot)');
    const kick = src.slice(kickStart, src.indexOf('handoffFaceProbeRef.current = () => {', kickStart));
    expect(kick).toContain('void runFaceRevivalStart(handle);');
    expect(kick).not.toContain('handle.start({ silent: true, maxAttempts: 1 })');
  });

  it('by design preserved: the LEG START still keeps the last frame — the leg itself never stops or blanks the face', () => {
    const ret = src.slice(src.indexOf('const onHandoffActive'), src.indexOf('const liftContactDraft'));
    expect(ret).toContain('pauseCapture(); clearPlayback();');
    // The invariant is scoped to the leg-start branch (active=true):
    // while the visitor is on the phone call the preserved frame is
    // all they come back to, so that branch must not touch the face.
    // (The RETURN branch now deliberately resets the face — see the
    // face-reset suite below, Ron's 2026-12-03 report — which is why
    // this pin no longer covers the whole handler.)
    const legStart = ret.slice(ret.indexOf('if (active) {'), ret.indexOf('} else {'));
    expect(legStart).toContain('pauseCapture(); clearPlayback();');
    expect(legStart).not.toContain('avatarRef.current?.stop');
    expect(legStart).not.toContain('runHandoffFaceReset');
    expect(ret).not.toContain('engageVideoFallback');
    expect(ret).not.toContain('setFaceLive(false)');
    // Teardown disarms an un-fired probe so a later session's first chunk is not mistaken for a return.
    expect(src).toContain('handoffFaceProbePendingRef.current = false;');
  });

  it('SimliAvatar exposes the frame counter the probe samples', () => {
    const simli = read('src/components/SimliAvatar.tsx');
    expect(simli).toContain('frameCounter?: () => number | null;');
    expect(simli).toContain('frameCounter: () => {');
    expect(simli).toContain('totalVideoFrames');
  });
});

/* ------------------------------------------------------------------ */
/* Face RESET on handoff return (2026-12-03 — Ron's Pro Car test:      */
/* the voice resumed and her head/eyes kept moving, but her lips       */
/* never moved again). The probe above is blind to that failure:       */
/* the lips are driven only by audio bytes pushed over the Simli       */
/* client's signaling WebSocket, her picture rides the separate        */
/* LiveKit room, and the leg can kill/half-open the socket while       */
/* the room lives on — with the batched send flush swallowing the      */
/* errors, so sends report success into a dead socket and the          */
/* frame counter keeps ADVANCING on idle sway ('advanced', no          */
/* revival). The reset recreates the avatar session on return,         */
/* BEFORE the come-back is authored: a fresh client is a fresh         */
/* signaling socket and a fresh room.                                  */
/* ------------------------------------------------------------------ */

describe('return reset — the avatar session is recreated before the come-back', () => {
  /** A reset rig: order-recording stop/start/activate fakes and a
   *  sleep that never fires (the start always wins the race) unless
   *  the rig is built with `capFirst`. */
  function resetRig(opts: {
    startResult?: boolean | Error | 'never';
    activateError?: Error;
    live?: boolean;
  } = {}) {
    const order: string[] = [];
    let live = opts.live ?? true;
    const deps = {
      stop: () => { order.push('stop'); },
      start: async () => {
        order.push('start');
        if (opts.startResult === 'never') return new Promise<boolean>(() => {});
        if (opts.startResult instanceof Error) throw opts.startResult;
        return opts.startResult ?? true;
      },
      activate: async () => {
        order.push('activate');
        if (opts.activateError) throw opts.activateError;
      },
      isSessionLive: () => live,
      capMs: 50,
      sleep: async () => { if (opts.startResult !== 'never') await new Promise<void>((r) => setTimeout(r, 5)); },
    };
    return { deps, order, setLive: (v: boolean) => { live = v; } };
  }

  it('the reset cap is 10 s', () => {
    expect(HANDOFF_FACE_RESET_CAP_MS).toBe(10_000);
  });

  it('stop runs before start, and a live fresh face is activated before the verdict', async () => {
    const { deps, order } = resetRig();
    const outcome = await runHandoffFaceReset(deps);
    expect(outcome).toEqual({ succeeded: true, timedOut: false, aborted: false });
    expect(order).toEqual(['stop', 'start', 'activate']);
    expect(handoffFaceResetDiag(outcome)).toBe('reset-ok');
  });

  it('a start that resolves false or throws is a failed reset — activate never runs', async () => {
    const a = resetRig({ startResult: false });
    await expect(runHandoffFaceReset(a.deps)).resolves.toEqual({ succeeded: false, timedOut: false, aborted: false });
    expect(a.order).toEqual(['stop', 'start']);
    const b = resetRig({ startResult: new Error('token refused') });
    const outcome = await runHandoffFaceReset(b.deps);
    expect(outcome.succeeded).toBe(false);
    expect(handoffFaceResetDiag(outcome)).toBe('reset-failed');
    expect(b.order).toEqual(['stop', 'start']);
  });

  it('a refused activation does NOT fail the reset — the lips are what it restores', async () => {
    const { deps, order } = resetRig({ activateError: new Error('blocked') });
    const outcome = await runHandoffFaceReset(deps);
    expect(outcome.succeeded).toBe(true);
    expect(order).toEqual(['stop', 'start', 'activate']);
  });

  it('a start still in flight at the cap is a timeout — the come-back is never held hostage', async () => {
    const { deps, order } = resetRig({ startResult: 'never' });
    deps.sleep = async () => {};
    const outcome = await runHandoffFaceReset(deps);
    expect(outcome).toEqual({ succeeded: false, timedOut: true, aborted: false });
    expect(handoffFaceResetDiag(outcome)).toBe('reset-timeout');
    expect(order).toEqual(['stop', 'start']);
  });

  it('a session already over never even stops the face', async () => {
    const { deps, order } = resetRig({ live: false });
    const outcome = await runHandoffFaceReset(deps);
    expect(outcome).toEqual({ succeeded: false, timedOut: false, aborted: true });
    expect(order).toEqual([]);
    expect(handoffFaceResetDiag(outcome)).toBe('reset-aborted');
  });

  it('a session that dies mid-reset aborts — no activation, no success', async () => {
    const rig = resetRig();
    rig.deps.start = async () => { rig.order.push('start'); rig.setLive(false); return true; };
    const outcome = await runHandoffFaceReset(rig.deps);
    expect(outcome.aborted).toBe(true);
    expect(rig.order).toEqual(['stop', 'start']);
    expect(handoffFaceResetDiag(outcome)).toBe('reset-aborted');
  });

  it('the reset outcome rides the same face-revival stamp as the probe tokens', () => {
    expect(handoffDiagDetail({ event: 'face-revival', outcome: 'completed', mic: 'live', face: 'reset-ok' }))
      .toBe('ev=face-revival;out=completed;mic=live;face=reset-ok');
    expect(handoffDiagDetail({ event: 'face-revival', outcome: 'unavailable', mic: 'live', face: 'reset-timeout' }))
      .toBe('ev=face-revival;out=unavailable;mic=live;face=reset-timeout');
  });
});

describe('client wiring — the come-back is delivered before the reset (2026-12-14)', () => {
  const src = read('src/components/GeminiConversation.tsx');
  const ret = src.slice(src.indexOf('const onHandoffActive'), src.indexOf('const liftContactDraft'));

  it('the reset runs only for an in-session come-back on a session with a face handle', () => {
    // Voice-quality fix, 2026-12-11: the gate resolves the face
    // through activeFaceHandle (see the probe suite) — the old
    // avatarRef-only gate silently skipped the reset whenever a
    // no-swap session never assigned avatarRef.
    expect(ret).toContain('const returnFaceHandle = activeFaceHandle();');
    // 2026-12-14: the gate reads the at-start latch (see the
    // probe suite above) — same reasoning, same fix.
    expect(ret).toContain('if (socketOpen && faceRequestedAtStartRef.current && returnFaceHandle) {');
    expect(ret).toContain('runHandoffFaceReset({');
    expect(ret).toContain('isSessionLive: () => liveRef.current,');
  });

  it('the reset recreates the SAME instance: stop, one silent single-attempt start, then activate', () => {
    expect(ret).toContain('stop: () => returnFaceHandle.stop(),');
    expect(ret).toContain('returnFaceHandle.start({ silent: true, maxAttempts: 1 })');
    expect(ret).toContain('await returnFaceHandle.activate();');
  });

  it('the come-back tail is shared: the reset path delivers it FIRST, before the reset runs', () => {
    expect(ret).toContain('const completeReturn = () => {');
    // completeReturn is defined before the branch and the
    // handoff_ended send lives inside it. PIN UPDATED 2026-12-14
    // (return-leg fix, session c79bdca7): the reset path used to
    // call completeReturn only AFTER the reset settled — and that
    // session tore itself down ~0.5 s into the leg-end sequence,
    // before the send, so the come-back never existed. The reset
    // branch now calls completeReturn() synchronously BEFORE
    // runHandoffFaceReset, arms the return guard for the reset's
    // window, and routes mid-reset chunks local via the cleared
    // avatarLiveRef. The plain path still calls it directly.
    const branch = ret.indexOf('if (socketOpen && faceRequestedAtStartRef.current && returnFaceHandle) {');
    const send = ret.indexOf("type:'handoff_ended'");
    expect(send).toBeGreaterThan(ret.indexOf('const completeReturn = () => {'));
    expect(send).toBeLessThan(branch);
    const branchBody = ret.slice(branch);
    expect(branchBody).toContain('completeReturn();');
    expect(branchBody.indexOf('completeReturn();')).toBeLessThan(branchBody.indexOf('runHandoffFaceReset({'));
    expect(branchBody).toContain('returnGuardRef.current = guard;');
    expect(branchBody).toContain("sendHandoffStamp('face-reset-start');");
    expect(branchBody.indexOf("sendHandoffStamp('face-reset-start');")).toBeLessThan(branchBody.indexOf('runHandoffFaceReset({'));
    expect(branchBody).toContain('avatarLiveRef.current = false;');
    expect(ret).toContain('stampHandoffDiag("face-revival", endedOutcome, handoffMicState(), handoffFaceResetDiag(outcome));');
    expect(ret).toContain('avatarLiveRef.current = outcome.succeeded;');
    // 2026-12-14: a landed reset also restores the routing
    // flag a pre-leg degrade cleared, so the come-back is
    // authored paired.
    expect(ret).toContain('if (outcome.succeeded) avatarRequestedRef.current = true;');
  });

  it('a session that died during the reset gets no face restore (the come-back was already delivered)', () => {
    expect(ret).toContain('if (!liveRef.current) return;');
  });

  it('the reset verdict is stamped BEFORE the dead-session gate (2026-12-03)', () => {
    // Session ceea423b closed seconds after its leg with no
    // face-revival stamp at all: the stamp sat behind the
    // liveness gate, so a session that died mid-reset left the
    // record unable to say whether the reset even ran. The
    // stamp is an HTTP post — it does not ride the voice
    // socket — so it now fires before the gate; only the
    // come-back delivery stays gated.
    const branch = ret.slice(ret.indexOf('if (socketOpen && faceRequestedAtStartRef.current && returnFaceHandle) {'));
    const stamp = branch.indexOf('stampHandoffDiag("face-revival", endedOutcome');
    const gate = branch.indexOf('if (!liveRef.current) return;');
    expect(stamp).toBeGreaterThan(-1);
    expect(gate).toBeGreaterThan(stamp);
  });
});

describe('return reset retry + the degrade gate (2026-12-19 — Palmetto session 90325855)', () => {
  // Ron's return: the reset's single start was invalidated
  // mid-flight, the verdict landed reset-failed, and nothing
  // ever tried the face again — Frank spoke ~4 more minutes
  // over his frozen frame. Two changes: the chunk path holds
  // its degrade decision while the return guard is armed (the
  // fallback's stop() racing the reset window was the
  // invalidator), and a failed first reset earns ONE retry
  // under the same guard.
  const src = read('src/components/GeminiConversation.tsx');

  it('only a genuine failure or timeout on a live session earns the retry', () => {
    expect(shouldRetryHandoffFaceReset({ succeeded: false, timedOut: false, aborted: false }, true)).toBe(true);
    expect(shouldRetryHandoffFaceReset({ succeeded: false, timedOut: true, aborted: false }, true)).toBe(true);
    expect(shouldRetryHandoffFaceReset({ succeeded: true, timedOut: false, aborted: false }, true)).toBe(false);
    expect(shouldRetryHandoffFaceReset({ succeeded: false, timedOut: false, aborted: true }, true)).toBe(false);
    expect(shouldRetryHandoffFaceReset({ succeeded: false, timedOut: false, aborted: false }, false)).toBe(false);
    expect(HANDOFF_FACE_RESET_RETRY_DELAY_MS).toBeGreaterThan(0);
  });

  it('the retry verdict stamps its own token family', () => {
    expect(handoffFaceResetRetryDiag({ succeeded: true, timedOut: false, aborted: false })).toBe('reset-retry-ok');
    expect(handoffFaceResetRetryDiag({ succeeded: false, timedOut: true, aborted: false })).toBe('reset-retry-timeout');
    expect(handoffFaceResetRetryDiag({ succeeded: false, timedOut: false, aborted: false })).toBe('reset-retry-failed');
    expect(handoffFaceResetRetryDiag({ succeeded: false, timedOut: false, aborted: true })).toBe('reset-retry-aborted');
  });

  it('the retry runs inside the guarded reset branch, after the first verdict', () => {
    const branch = src.slice(src.indexOf('if (socketOpen && faceRequestedAtStartRef.current && returnFaceHandle) {'));
    expect(branch).toContain('if (shouldRetryHandoffFaceReset(outcome, liveRef.current)) {');
    expect(branch).toContain('handoffFaceResetRetryDiag(retryOutcome)');
    expect(branch.indexOf('handoffFaceResetRetryDiag(retryOutcome)')).toBeGreaterThan(branch.indexOf('handoffFaceResetDiag(outcome)'));
    // The retry restores the same latches a first-attempt landing does.
    expect(branch).toContain('avatarLiveRef.current = retryOutcome.succeeded;');
    expect(branch).toContain('if (retryOutcome.succeeded) avatarRequestedRef.current = true;');
  });

  it('the chunk path holds its degrade decision while the return guard is armed', () => {
    const chunkStart = src.indexOf('const playPcmChunk = useCallback');
    const chunk = src.slice(chunkStart, chunkStart + 16000);
    const gate = chunk.indexOf('if (returnGuardRef.current) {');
    const decision = chunk.indexOf('degradeRevivalDecision(degradeRevivalLedgerRef.current, faceRequestedAtStartRef.current)');
    expect(gate).toBeGreaterThan(-1);
    expect(decision).toBeGreaterThan(gate);
    // The fallback call stays reachable only through the decision.
    expect(chunk.indexOf('engageVideoFallback();')).toBeGreaterThan(decision);
  });

  it('the return probe stands down while the reset owns the window', () => {
    const probeStart = src.indexOf('handoffFaceProbeRef.current = () => {');
    const probe = src.slice(probeStart, probeStart + 3000);
    expect(probe).toContain('if (returnGuardRef.current) return;');
    expect(probe.indexOf('if (returnGuardRef.current) return;')).toBeLessThan(probe.indexOf('runHandoffFaceRevivalProbe({'));
  });
});
