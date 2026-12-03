// Hand-back face reset (2026-12-03 — Ron: after Sara or Alex hands
// back to Aspen in the /demo flow, her voice resumes but her lips
// stop or lag while the face just blinks, "every time or most of
// the time when you transfer back"). The incoming host face sat
// silent and concealed from pre-stage to cut-over — the same silent
// interval that kills the Simli signaling socket on the phone-
// handoff leg (handoffRecovery §5, PR #134): the picture rides the
// LiveKit room and keeps blinking/swaying while the lip-audio
// channel is dead, and the batched PCM sends report success into
// the dead socket, so nothing degrades, revives or stamps. The
// swap-path cure mirrors the handoff one: a hand-back cut-over
// recreates the incoming face's Simli session (runHandoffFaceReset)
// before the reveal, with the cut-over audio sync as its
// activation step, and stamps the verdict as a persisted
// 'face-reset' swap-diag event.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  BOUNDARY_TARGET, HANDBACK_BOUNDARIES, SWAP_DIAG_PERSIST_EVENTS, isHandbackBoundary,
  type PersonaBoundary,
} from '@/lib/personaSwap';

const ALL_BOUNDARIES = Object.keys(BOUNDARY_TARGET) as PersonaBoundary[];
const COMPONENT = fs.readFileSync(path.resolve(__dirname, '../components/GeminiConversation.tsx'), 'utf8');
const GEMINI_SESSION = fs.readFileSync(path.resolve(__dirname, '../../supabase/functions/gemini-session/index.ts'), 'utf8');

describe('hand-back boundaries — every host return, no forward swap', () => {
  test('the hand-back set is exactly the boundaries that target the host from another persona', () => {
    expect([...HANDBACK_BOUNDARIES].sort()).toEqual(
      ['intro-return-1', 'intro-return-2', 'offer-return', 'return', 'stepout', 'summon-aspen'].sort(),
    );
    for (const boundary of HANDBACK_BOUNDARIES) expect(BOUNDARY_TARGET[boundary]).toBe('aspen');
  });

  test('isHandbackBoundary covers all boundaries exhaustively', () => {
    for (const boundary of ALL_BOUNDARIES) {
      expect(isHandbackBoundary(boundary)).toBe(HANDBACK_BOUNDARIES.includes(boundary));
    }
    // Forward swaps never reset: their faces carry no silent-leg history.
    expect(isHandbackBoundary('doorway')).toBe(false);
    expect(isHandbackBoundary('meet-alex')).toBe(false);
    expect(isHandbackBoundary('intro-sara')).toBe(false);
    expect(isHandbackBoundary('intro-alex')).toBe(false);
    expect(isHandbackBoundary('offer-sara')).toBe(false);
  });
});

describe('hand-back face reset — component wiring (source pins)', () => {
  test('executeSwap recreates the incoming face on hand-back cut-overs only', () => {
    expect(COMPONENT).toContain('const handback = isHandbackBoundary(boundary) && incoming !== state.persona;');
    expect(COMPONENT).toContain('if (handback && incomingHandle) {');
    expect(COMPONENT).toContain('const outcome = await runSwapHandbackResetRef.current(incomingHandle, applyCutoverSync);');
    expect(COMPONENT).toContain('if (!outcome.succeeded) incomingFaceLive = false;');
    // The reset's restart lives OUTSIDE the cut-over body (delegated
    // ref, beside the revival kick): the pinned no-restart-inside-
    // executeSwap invariant stays absolute.
    expect(COMPONENT).toContain('runSwapHandbackResetRef.current = async (handle: SimliAvatarHandle, applySync: () => Promise<void>) => runHandoffFaceReset({');
    expect(COMPONENT).toContain('activate: async () => { await applySync(); },');
  });

  test('the reset verdict is stamped locally and persisted as face-reset', () => {
    expect(COMPONENT).toContain("recordSwapDiag({ event: 'face-reset', boundary, persona: incoming");
    expect(COMPONENT).toContain("persistSwapDiagRef.current({ event: 'face-reset', boundary, persona: incoming");
    expect(SWAP_DIAG_PERSIST_EVENTS).toContain('face-reset');
    // The server's swap-diag schema must accept the new event, or the
    // persisted stamp would 400 the whole diag request.
    expect(GEMINI_SESSION).toContain("'face-attach-failed','face-reset'");
  });
});
