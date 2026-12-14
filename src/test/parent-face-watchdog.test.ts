// Parent-face establishment watchdog (2026-12-11 — Ron's EMD demo
// session 517f14d2): after the voice-first start gate, a parent
// face that never settled was never looked at again — no re-kick,
// no timeout, no stamp — and the session ran voice-only over the
// still portrait for its whole life. The watchdog (lib/
// faceWatchdog) samples the active face's liveness every ~10 s
// while armed and spends up to 3 revival starts through the shared
// runFaceRevivalStart machinery; the settlement itself (attach /
// fallback + classified reason) and every kick land on the session
// row at config.faceDiag. These tests pin the watch's decisions,
// the stamp shapes, the client wiring, the server channel, and
// the EMD mirror cleanup that rode along (footer social icons no
// longer reference EMD's /content/dam paths).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  FACE_WATCHDOG_INTERVAL_MS,
  FACE_WATCHDOG_MAX_KICKS,
  faceDiagPayload,
  faceDiagSignature,
  faceSettleDiag,
  faceWatchdogEndDiag,
  faceWatchdogKickDiag,
  runFaceWatchdog,
  type FaceWatchdogDeps,
} from '@/lib/faceWatchdog';
import type { FaceRevivalStartResult } from '@/lib/personaSwap';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

/** A watchdog rig: mutable liveness / leg / watching flags, a
 *  counting kick with a scripted result, a stamp collector, and a
 *  sleep that just counts samples (each test drives the watch by
 *  flipping the rig's flags inside the kick / sleep seams). */
function watchdogRig(opts: {
  live?: boolean;
  starting?: boolean;
  hasHandle?: boolean;
  kickResult?: FaceRevivalStartResult;
  onKick?: (rig: ReturnType<typeof watchdogRig>) => void;
  onSleep?: (rig: ReturnType<typeof watchdogRig>, tick: number) => void;
} = {}) {
  const stamps: string[] = [];
  let ticks = 0;
  const rig = {
    stamps,
    live: opts.live ?? false,
    starting: opts.starting ?? false,
    hasHandle: opts.hasHandle ?? true,
    leg: false,
    watching: true,
    kicks: 0,
    deps: null as unknown as FaceWatchdogDeps,
  };
  const kick = vi.fn(async (): Promise<FaceRevivalStartResult> => {
    rig.kicks += 1;
    opts.onKick?.(rig as ReturnType<typeof watchdogRig>);
    return opts.kickResult ?? 'failed';
  });
  rig.deps = {
    readLiveness: () => (rig.hasHandle ? { live: rig.live, starting: rig.starting } : null),
    kickRevival: kick,
    isWatching: () => rig.watching,
    inHandoffLeg: () => rig.leg,
    stamp: (detail: string) => { stamps.push(detail); },
    intervalMs: 10,
    sleep: async () => { ticks += 1; opts.onSleep?.(rig as ReturnType<typeof watchdogRig>, ticks); },
  };
  return rig;
}

describe('watchdog cadence — the convicted numbers', () => {
  it('samples every ~10 s and spends at most 3 kicks', () => {
    expect(FACE_WATCHDOG_INTERVAL_MS).toBe(10_000);
    expect(FACE_WATCHDOG_MAX_KICKS).toBe(3);
  });
});

describe('runFaceWatchdog — a never-settled face earns bounded kicks, then the watch caps out', () => {
  it('kicks a down, idle face once per sample and stops at the cap, stamping every kick and the cap', async () => {
    const rig = watchdogRig({ kickResult: 'failed' });
    const outcome = await runFaceWatchdog(rig.deps);
    expect(outcome).toEqual({ end: 'capped', kicks: 3 });
    expect(rig.kicks).toBe(3);
    expect(rig.stamps).toEqual([
      'ev=face-watchdog;act=kick;n=1;res=failed',
      'ev=face-watchdog;act=kick;n=2;res=failed',
      'ev=face-watchdog;act=kick;n=3;res=failed',
      'ev=face-watchdog;act=capped;n=3',
    ]);
  });

  it('a kick that lands the face ends the watch live at the next sample — no further kicks', async () => {
    const rig = watchdogRig({
      kickResult: 'started',
      onKick: (r) => { r.live = true; },
    });
    const outcome = await runFaceWatchdog(rig.deps);
    expect(outcome).toEqual({ end: 'live', kicks: 1 });
    expect(rig.stamps).toEqual([
      'ev=face-watchdog;act=kick;n=1;res=started',
      'ev=face-watchdog;act=live;n=1',
    ]);
  });

  it('a kick whose own read finds the face already live ends the watch at once', async () => {
    const rig = watchdogRig({ kickResult: 'already-live' });
    const outcome = await runFaceWatchdog(rig.deps);
    expect(outcome).toEqual({ end: 'live', kicks: 1 });
    expect(rig.stamps).toEqual([
      'ev=face-watchdog;act=kick;n=1;res=already-live',
      'ev=face-watchdog;act=live;n=1',
    ]);
  });
});

describe('runFaceWatchdog — a live or starting face is never kicked', () => {
  it('a face already live at the first sample: zero kicks, live outcome', async () => {
    const rig = watchdogRig({ live: true });
    const outcome = await runFaceWatchdog(rig.deps);
    expect(outcome).toEqual({ end: 'live', kicks: 0 });
    expect(rig.kicks).toBe(0);
    expect(rig.stamps).toEqual(['ev=face-watchdog;act=live;n=0']);
  });

  it('a face still starting is left alone until it reports live (the defect-1 trap)', async () => {
    const rig = watchdogRig({
      starting: true,
      onSleep: (r, tick) => { if (tick >= 3) { r.starting = false; r.live = true; } },
    });
    const outcome = await runFaceWatchdog(rig.deps);
    expect(outcome).toEqual({ end: 'live', kicks: 0 });
    expect(rig.kicks).toBe(0);
  });

  it('no handle answering (face not mounted): the watch waits, never kicks blind', async () => {
    const rig = watchdogRig({
      hasHandle: false,
      onSleep: (r, tick) => { if (tick >= 2) { r.hasHandle = true; r.live = true; } },
    });
    const outcome = await runFaceWatchdog(rig.deps);
    expect(outcome).toEqual({ end: 'live', kicks: 0 });
    expect(rig.kicks).toBe(0);
  });
});

describe('runFaceWatchdog — the handoff leg and the session end own their windows', () => {
  it('never kicks during a connected handoff leg; kicks resume when the leg ends', async () => {
    const rig = watchdogRig({
      kickResult: 'failed',
      onSleep: (r, tick) => { r.leg = tick <= 2; },
    });
    const outcome = await runFaceWatchdog(rig.deps);
    // Two leg samples spent no kicks; the cap is reached only
    // after three post-leg kicks.
    expect(outcome).toEqual({ end: 'capped', kicks: 3 });
    expect(rig.stamps.filter((s) => s.includes('act=kick'))).toHaveLength(3);
  });

  it('a face that comes live during the leg still ends the watch (sampling continues)', async () => {
    const rig = watchdogRig({
      onSleep: (r, tick) => { r.leg = true; if (tick >= 2) r.live = true; },
    });
    const outcome = await runFaceWatchdog(rig.deps);
    expect(outcome).toEqual({ end: 'live', kicks: 0 });
    expect(rig.kicks).toBe(0);
  });

  it('the session ending mid-watch stops it silently — no more kicks, no terminal stamp', async () => {
    const rig = watchdogRig({
      kickResult: 'failed',
      onSleep: (r, tick) => { if (tick >= 2) r.watching = false; },
    });
    const outcome = await runFaceWatchdog(rig.deps);
    expect(outcome).toEqual({ end: 'stopped', kicks: 1 });
    expect(rig.stamps).toEqual(['ev=face-watchdog;act=kick;n=1;res=failed']);
  });

  it('a throwing kick reads as failed and the watch carries on to its cap', async () => {
    const rig = watchdogRig({});
    rig.deps.kickRevival = async () => { rig.kicks += 1; throw new Error('boom'); };
    const outcome = await runFaceWatchdog(rig.deps);
    expect(outcome).toEqual({ end: 'capped', kicks: 3 });
    expect(rig.stamps[0]).toBe('ev=face-watchdog;act=kick;n=1;res=failed');
  });
});

describe('faceDiag stamps — the settlement and the kicks are provable from the record', () => {
  it('the settlement stamp names the outcome and the classified reason', () => {
    expect(faceSettleDiag('attach', null)).toBe('ev=face-settle;out=attach;reason=none');
    expect(faceSettleDiag('fallback', 'timeout')).toBe('ev=face-settle;out=fallback;reason=timeout');
    expect(faceSettleDiag('fallback', 'provider-drop')).toBe('ev=face-settle;out=fallback;reason=provider-drop');
  });

  it('kick and terminal stamps carry the attempt count and the machinery’s answer', () => {
    expect(faceWatchdogKickDiag(2, 'started')).toBe('ev=face-watchdog;act=kick;n=2;res=started');
    expect(faceWatchdogKickDiag(1, 'no-handle')).toBe('ev=face-watchdog;act=kick;n=1;res=no-handle');
    expect(faceWatchdogEndDiag('live', 2)).toBe('ev=face-watchdog;act=live;n=2');
    expect(faceWatchdogEndDiag('capped', 3)).toBe('ev=face-watchdog;act=capped;n=3');
  });

  it('the payload is the micDiag sibling shape, detail bounded at 400, signature session-scoped', () => {
    const payload = faceDiagPayload('11111111-1111-1111-1111-111111111111', 'x'.repeat(500), 42);
    expect(payload.sessionId).toBe('11111111-1111-1111-1111-111111111111');
    expect(payload.detail).toHaveLength(400);
    expect(payload.at).toBe(42);
    expect(faceDiagSignature(payload)).toBe(`11111111-1111-1111-1111-111111111111|${payload.detail}`);
  });
});

describe('client wiring — GeminiConversation', () => {
  const src = read('src/components/GeminiConversation.tsx');

  it('the start gate arms the watchdog when it passes voice-first', () => {
    const gate = src.slice(src.indexOf("if (faceGate === 'voice-first' && avatarRequestedRef.current) {"));
    const block = gate.slice(0, gate.indexOf('let session = initialSession;'));
    expect(block).toContain('parentFacePendingRef.current = true;');
    expect(block).toContain('armFaceWatchdogRef.current(generation);');
  });

  it('a late settle stamps its verdict — and a late fallback also arms the watchdog', () => {
    const late = src.slice(src.indexOf('const applyLateFaceSettle = () => {'), src.indexOf('void faceReady.then('));
    expect(late).toContain("noteFaceSettlement(faceSettleDiag('fallback', faceSettleReason()));");
    expect(late).toContain('engageVideoFallback();');
    expect(late).toContain('armFaceWatchdogRef.current(generation);');
    expect(late).toContain("noteFaceSettlement(faceSettleDiag('attach', null));");
    // The fallback stamp precedes the fallback engage, while the
    // face is still "requested" — the stamp's own guard reads it.
    expect(late.indexOf("faceSettleDiag('fallback'")).toBeLessThan(late.indexOf('engageVideoFallback();'));
  });

  it('a face settled by the gate stamps attach / fallback-with-reason at the gate', () => {
    const gate = src.slice(src.indexOf('faceGatePassed = true;'), src.indexOf('let session = initialSession;'));
    // 2026-12-14: the proceed branch grew a block — it now
    // also arms the whole-life session watch on the
    // established face — but the attach stamp still lands at
    // the gate exactly as before.
    expect(gate).toContain("if (faceGate === 'proceed' && avatarRequestedRef.current) {");
    expect(gate).toContain("noteFaceSettlement(faceSettleDiag('attach', null));");
    expect(gate).toContain('armFaceSessionWatchRef.current(generation);');
    expect(gate).toContain("noteFaceSettlement(faceSettleDiag('fallback', faceSettleReason()));");
  });

  it('the fallback reason classifies the rejection, else reads the face’s own failure mirror', () => {
    const reason = src.slice(src.indexOf('const faceSettleReason = (): string => {'), src.indexOf('const applyLateFaceSettle'));
    expect(reason).toContain('classifyFaceStartFailure(faceSettlement.error)');
    expect(reason).toContain("(mainSlotRef.current ?? avatarRef.current)?.liveness?.()?.failureReason ?? 'video-start-failure'");
  });

  it('the parked settlement flushes onto the session row at its authorization', () => {
    const auth = src.slice(src.indexOf('stampMemoryDiag({ turns: memoryTurns.length'), src.indexOf('personaSwapEnabled === true'));
    expect(auth).toContain('if (pendingFaceSettleRef.current) {');
    expect(auth).toContain('stampFaceDiag(parkedFaceSettle);');
  });

  it('the watch samples the ACTIVE face and kicks through the shared machinery, never during a leg', () => {
    const arm = src.slice(src.indexOf('armFaceWatchdogRef.current = (generation: number) => {'), src.indexOf('/* FACE RESET ON HAND-BACK'));
    expect(arm).toContain('void runFaceWatchdog({');
    expect(arm).toContain('readLiveness: () => activeFaceHandle()?.liveness?.() ?? null,');
    expect(arm).toContain('kickRevival: () => runFaceRevivalStart(activeFaceHandle()),');
    expect(arm).toContain('inHandoffLeg: () => handoffRef.current,');
    expect(arm).toContain('stamp: (detail) => stampFaceDiagRef.current(detail),');
    // Watching is bounded by BOTH the arm token and this start's
    // generation — teardown moves either and the watch stops.
    expect(arm).toContain('isWatching: () => faceWatchdogTokenRef.current === token && generationRef.current === generation,');
  });

  it('teardown disarms the watch and drops a parked settlement', () => {
    const teardown = src.slice(src.indexOf('segmentFacePendingRef.current = null;'), src.indexOf('attemptSessionRef.current = {};'));
    expect(teardown).toContain('parentFacePendingRef.current = false;');
    expect(teardown).toContain('faceWatchdogTokenRef.current += 1;');
    expect(teardown).toContain('pendingFaceSettleRef.current = null;');
  });

  it('the face stamp travels the gemini-session diag channel as faceDiag', () => {
    expect(src).toContain("await supabase.functions.invoke('gemini-session', { headers, body: { visitorKey, faceDiag: payload } });");
    expect(src).toContain('const payload = faceDiagPayload(sessionId, detail, Date.now());');
  });
});

describe('server channel — gemini-session accepts and appends faceDiag', () => {
  const fn = read('supabase/functions/gemini-session/index.ts');

  it('the request schema carries the faceDiag sibling', () => {
    expect(fn).toContain('const faceDiagSchema=z.object({sessionId:z.string().uuid(),detail:z.string().max(400),at:z.number().optional()});');
    expect(fn).toContain('faceDiag:faceDiagSchema.optional()');
  });

  it('the write appends to config.faceDiag with the shared ownership check', () => {
    expect(fn).toContain("await appendDiagEntry(db, faceRow.id, 'faceDiag', faceEntry, faceConfig);");
    expect(fn).toContain("if(!faceRow || faceRow.visitor_hash!==faceVisitor) return json({error:'Session not found'},404);");
  });
});

describe('EMD mirror cleanup — no dead references to EMD origin paths', () => {
  const pages = ['index.html', 'company.html', 'expertise.html', 'research.html', 'patients-and-caregivers.html'];

  it.each(pages)('%s: the footer social icons keep their localized files and lose the /content/dam data-src', (page) => {
    const html = read(`public/mirrors/emd-serono/${page}`);
    expect(html).not.toContain('data-src="/content');
    expect(html).not.toContain('_service-worker');
    // The 8 icons (4 networks × grey + hover) still render — from
    // the mirror's own asset store, not EMD's origin paths.
    for (const alt of ['LinkedIn', 'Facebook', 'Instagram', 'YouTube']) {
      expect(html).toContain(`alt="${alt}"`);
    }
    expect(html.match(/src="assets\/[a-f0-9]+\.png" alt="(LinkedIn|Facebook|Instagram|YouTube)"/g)).toHaveLength(8);
  });
});
