import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handoffEndRoute } from '@/lib/handoffRecovery';

// Return-leg fix (2026-12-14) — session c79bdca7 forensics:
// the transfer worked and the leg ended cleanly, but ~0.5 s later
// the client tore its own session down (end_session, user_ended)
// inside the window where the come-back was deferred behind the
// face reset, pre-empting BOTH return paths. These suites pin the
// five-part fix:
//  1. handoff_ended is delivered BEFORE the face reset, with the
//     delivery idempotent and the guard's disarm in a finally.
//  2. While a return is owed, a non-deliberate end routes into
//     the return path instead of sending end_session; a
//     deliberate visitor close still closes.
//  3. The leg-end sequence is stamped over the voice socket
//     (leg-ended → return-delivered → face-reset-start).
//  4. An owed return auto-starts the existing return session
//     instead of waiting at "Press play".
//  5. The proxy logs a return-owed end when end_session arrives
//     with a joined/just-completed handoff row (diagnosis only).

const read = (p: string) => readFileSync(p, 'utf8');

describe('handoffEndRoute — teardown routing while a return is owed', () => {
  it('a deliberate visitor end always closes, guard armed or not', () => {
    expect(handoffEndRoute({ deliberate: true, returnGuardArmed: true, recoveryInProgress: false })).toBe('close');
    expect(handoffEndRoute({ deliberate: true, returnGuardArmed: false, recoveryInProgress: false })).toBe('close');
  });

  it('an internal end inside the guard window routes into the return path', () => {
    expect(handoffEndRoute({ deliberate: false, returnGuardArmed: true, recoveryInProgress: false })).toBe('return');
  });

  it('an internal end with no return owed closes as before', () => {
    expect(handoffEndRoute({ deliberate: false, returnGuardArmed: false, recoveryInProgress: false })).toBe('close');
  });

  it('a drop recovery in progress keeps its teardown — its return rides the fresh session', () => {
    expect(handoffEndRoute({ deliberate: false, returnGuardArmed: true, recoveryInProgress: true })).toBe('close');
    expect(handoffEndRoute({ deliberate: false, returnGuardArmed: false, recoveryInProgress: true })).toBe('close');
  });
});

describe('client wiring — return guard, stamps, auto-start', () => {
  const src = read('src/components/GeminiConversation.tsx');

  it('stopEverything routes through handoffEndRoute and delivers instead of tearing down', () => {
    const stop = src.slice(src.indexOf('const stopEverything = useCallback'), src.indexOf('const endByVisitor = useCallback'));
    expect(stop).toContain("handoffEndRoute({ deliberate: deliberateEndRef.current, returnGuardArmed: !!returnGuardRef.current, recoveryInProgress: sessionRecoveringRef.current }) === 'return'");
    expect(stop).toContain('returnGuardRef.current?.deliver();');
    // The route check precedes the teardown it can pre-empt.
    expect(stop.indexOf("=== 'return'")).toBeLessThan(stop.indexOf('teardown(true);'));
  });

  it('endByVisitor applies the same guard before falling through to stopEverything', () => {
    const end = src.slice(src.indexOf('const endByVisitor = useCallback'), src.indexOf('const restartAsNewVisitor = useCallback'));
    expect(end).toContain("=== 'return'");
    expect(end.indexOf("=== 'return'")).toBeLessThan(end.indexOf('stopEverything();'));
  });

  it('only the genuine gesture ends mark themselves deliberate', () => {
    // The transport End button.
    expect(src).toContain('onClick={() => { deliberateEndRef.current = true; endByVisitor(); }}');
    // The shell's end control.
    expect(src).toContain('end: () => { deliberateEndRef.current = true; endByVisitor(); },');
    // Start Over.
    const restart = src.slice(src.indexOf('const restartAsNewVisitor = useCallback'), src.indexOf('const suspendConversation = useCallback'));
    expect(restart).toContain('deliberateEndRef.current = true;');
    expect(restart.indexOf('deliberateEndRef.current = true;')).toBeLessThan(restart.indexOf('stopEverything();'));
  });

  it('teardown disarms the guard — a teardown that proceeds ends the window', () => {
    const td = src.slice(src.indexOf('const teardown = useCallback'), src.indexOf('const stopEverything = useCallback'));
    expect(td).toContain('returnGuardRef.current = null;');
  });

  it('the leg-end socket stamps fire in order: leg-ended, return-delivered, face-reset-start', () => {
    const ret = src.slice(src.indexOf('const onHandoffActive'), src.indexOf('const liftContactDraft'));
    const legEnded = ret.indexOf("sendHandoffStamp('leg-ended');");
    const delivered = ret.indexOf("sendHandoffStamp('return-delivered');");
    const resetStart = ret.indexOf("sendHandoffStamp('face-reset-start');");
    expect(legEnded).toBeGreaterThan(-1);
    expect(delivered).toBeGreaterThan(legEnded);
    expect(resetStart).toBeGreaterThan(delivered);
    // The return-delivered stamp rides the same send as handoff_ended.
    expect(ret).toContain("wsRef.current.send(JSON.stringify({type:'handoff_ended'");
  });

  it('completeReturn is idempotent — the guard can re-invoke it safely', () => {
    const ret = src.slice(src.indexOf('const onHandoffActive'), src.indexOf('const liftContactDraft'));
    expect(ret).toContain('let returnDelivered = false;');
    expect(ret).toContain('if (returnDelivered) return;');
    expect(ret).toContain('returnDelivered = true;');
  });

  it('the guard disarms in a finally, identity-checked, so no reset verdict leaves it stuck', () => {
    const ret = src.slice(src.indexOf('const onHandoffActive'), src.indexOf('const liftContactDraft'));
    expect(ret).toContain('if (returnGuardRef.current === guard) returnGuardRef.current = null;');
    expect(ret.indexOf('if (returnGuardRef.current === guard)')).toBeGreaterThan(ret.indexOf('runHandoffFaceReset({'));
  });

  it('an owed return auto-starts the existing return session, once per return cycle', () => {
    expect(src).toContain('if (phase !== \'idle\' || !handoffReturnRef.current || endedByVisitor || previewOnly || suspendedRef.current || returnAutoStartRef.current) return;');
    expect(src).toContain('const t = window.setTimeout(() => { startConversationRef.current(); }, 400);');
    // A new leg re-arms the once-per-cycle latch.
    const leg = src.slice(src.indexOf('const onHandoffActive'), src.indexOf('const onHandoffActive') + 4000);
    expect(leg).toContain('returnAutoStartRef.current = false;');
  });

  it('the socket stamp helper is best-effort and rides wsRef', () => {
    expect(src).toContain("wsRef.current.send(JSON.stringify({ type: 'handoff_stamp', stage }))");
  });
});

describe('proxy wiring — handoff_stamp logging + return-owed end (diagnosis only)', () => {
  const proxy = read('supabase/functions/gemini-live-proxy/index.ts');

  it('handoff_stamp frames are logged to the journal and never gated on session begin', () => {
    expect(proxy).toContain("msg.type === 'handoff_stamp'");
    expect(proxy).toContain("event: 'handoff_client_stamp'");
    // The handler sits BEFORE the client-message handler's
    // `if (!begun) return` gate, beside persona_handoff — a stamp
    // during the return window must land even if the session
    // state is mid-transition. (The gate is located relative to
    // the persona_handoff handler: an unrelated `if (!begun)`
    // exists earlier in the file.)
    const persona = proxy.indexOf("msg.type === 'persona_handoff'");
    const gate = proxy.indexOf('if (!begun) return', persona);
    expect(proxy.indexOf("msg.type === 'handoff_stamp'")).toBeGreaterThan(persona);
    expect(proxy.indexOf("msg.type === 'handoff_stamp'")).toBeLessThan(gate);
  });

  it('end_session with a joined/just-completed handoff row logs a return-owed end', () => {
    // The helper performs the owed-check: joined, or a terminal
    // status whose row updated within the last 10 s.
    expect(proxy).toContain("event: 'handoff_return_owed_end'");
    expect(proxy).toContain("status === 'joined'");
    expect(proxy).toContain('HANDOFF_TERMINAL_STATUSES.has(status)');
    expect(proxy).toContain('Date.now() - updatedAt < 10_000');
    // Diagnosis only: the end_session branch invokes the helper
    // BEFORE closeAll, and the close itself is unchanged.
    const endBranch = proxy.slice(proxy.indexOf("msg.type === 'end_session'"), proxy.indexOf("msg.type === 'end_session'") + 1200);
    expect(endBranch).toContain('logReturnOwedEnd(msg.reason)');
    expect(endBranch.indexOf('logReturnOwedEnd(msg.reason)')).toBeLessThan(endBranch.indexOf('closeAll()'));
  });
});
