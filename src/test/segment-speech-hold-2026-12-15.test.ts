// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  greetingHoldActive,
  segmentHoldActive,
  SEGMENT_FACE_HOLD_MAX_SEC,
  SEGMENT_FACE_HOLD_MS,
} from "../lib/faceStartGate";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const conversation = read("../components/GeminiConversation.tsx");
const personaSwap = read("../lib/personaSwap.ts");
const geminiSessionFn = read("../../supabase/functions/gemini-session/index.ts");

/**
 * SEGMENT SPEECH HOLD (2026-12-15 — handoff face-lag forensics).
 * A voice-first cut-over used to release the incoming persona's
 * voice immediately, over the outgoing persona's portrait, for as
 * long as the incoming face took to attach. When Simli dropped
 * Sara's staged start in Ron's 2026-12-15 session, the post-drop
 * cold re-start took 17.7 s — Sara spoke behind Aspen's face the
 * whole time. Ron's rule: the outgoing avatar announces, then the
 * incoming avatar must be actually loaded on screen before they
 * start talking. The hold queues the segment's opening chunks in
 * playPcmChunk (keyed on the existing segmentFacePendingRef) and
 * releases them paired at the face takeover; on deadline/cap
 * expiry it releases voice-first exactly as before — the
 * 2026-11-10 invariant survives as the fallback, not the default.
 */
describe("segment speech hold decision", () => {
  const armed = { released: false, segmentFacePending: true, paused: false, replaying: false };

  it("holds a segment chunk while its face attach is pending and the hold is armed", () => {
    expect(segmentHoldActive(armed)).toBe(true);
  });

  it("never holds after the hold released (takeover, deadline or cap)", () => {
    expect(segmentHoldActive({ ...armed, released: true })).toBe(false);
  });

  it("never holds without a segment face pending (parent windows keep the greeting hold)", () => {
    expect(segmentHoldActive({ ...armed, segmentFacePending: false })).toBe(false);
  });

  it("never holds while paused — a Twilio handoff leg owns the session (the greeting hold's exclusion, mirrored)", () => {
    expect(segmentHoldActive({ ...armed, paused: true })).toBe(false);
  });

  it("never holds a cached replay (replay is local by definition)", () => {
    expect(segmentHoldActive({ ...armed, replaying: true })).toBe(false);
  });

  it("the bounds are the forensics values (~20 s deadline covering the 17.7 s post-drop recovery, 4 s of audio)", () => {
    expect(SEGMENT_FACE_HOLD_MS).toBe(20_000);
    expect(SEGMENT_FACE_HOLD_MS).toBeGreaterThan(17_700);
    expect(SEGMENT_FACE_HOLD_MAX_SEC).toBe(4);
  });

  it("the two holds are disjoint: a segment pending belongs to the segment hold, never the greeting hold", () => {
    const segmentWindow = { parentFacePending: true, segmentFacePending: true, paused: false, replaying: false };
    expect(greetingHoldActive({ released: false, ...segmentWindow })).toBe(false);
    expect(segmentHoldActive({ released: false, segmentFacePending: true, paused: false, replaying: false })).toBe(true);
  });
});

describe("segment speech hold wiring (source pins)", () => {
  const playBody = conversation.slice(
    conversation.indexOf("const playPcmChunk = useCallback"),
    conversation.indexOf("playPcmChunkRef.current = playPcmChunk;"),
  );
  const execBody = conversation.slice(
    conversation.indexOf("executeSwapRef.current = async"),
    conversation.indexOf("connectSegmentSocketRef.current(segment.token);", conversation.indexOf("executeSwapRef.current = async")),
  );
  const takeoverBody = conversation.slice(
    conversation.indexOf("runFaceTakeoverRef.current = async"),
    conversation.indexOf("executeSwapRef.current = async"),
  );

  it("playPcmChunk holds segment chunks behind the greeting hold and ahead of the engine hold", () => {
    expect(playBody).toContain("segmentHoldActive({ released: segmentHoldReleasedRef.current, segmentFacePending: segmentFacePendingRef.current != null, paused: captureRef.current.paused, replaying: captureRef.current.replaying })");
    expect(playBody).toContain("holdChunkForSegment(base64, reserved)");
    expect(playBody.indexOf("greetingHoldActive({")).toBeLessThan(playBody.indexOf("segmentHoldActive({"));
    expect(playBody.indexOf("segmentHoldActive({")).toBeLessThan(playBody.indexOf("holdChunkForEngine(base64, reserved)"));
  });

  it("executeSwap supersedes a previous hold before mode selection, then arms the new one with the pending record", () => {
    const supersedeAt = execBody.indexOf("resetSegmentSpeechHold();");
    const modeAt = execBody.indexOf("let mode = cutoverMode({");
    const pendAt = execBody.indexOf("segmentFacePendingRef.current = { boundary, persona: incoming, slot: staged.slot };");
    const armAt = execBody.indexOf("armSegmentSpeechHold(boundary, incoming);");
    expect(supersedeAt).toBeGreaterThan(-1);
    expect(supersedeAt).toBeLessThan(modeAt);
    expect(pendAt).toBeGreaterThan(-1);
    // Armed with the pending record, before the segment socket connects.
    expect(armAt).toBeGreaterThan(pendAt);
  });

  it("the takeover releases the held queue paired: the drain runs after the pending record clears", () => {
    const clearAt = takeoverBody.indexOf("segmentFacePendingRef.current = null;");
    const drainAt = takeoverBody.indexOf("drainSegmentHold();");
    expect(clearAt).toBeGreaterThan(-1);
    expect(drainAt).toBeGreaterThan(clearAt);
    expect(takeoverBody).toContain("resetSegmentSpeechHold();");
  });

  it("the session-wide fallback drains the segment hold instead of stranding its queue", () => {
    const fallbackBody = conversation.slice(
      conversation.indexOf("const engageVideoFallback = useCallback"),
      conversation.indexOf("const playPcmChunk = useCallback"),
    );
    expect(fallbackBody).toContain("drainSegmentHold();");
    expect(fallbackBody).toContain("resetSegmentSpeechHold();");
  });

  it("teardown resets the hold so no queue, timer or arm leaks into a later session", () => {
    // arm-internal reset + supersede + teardown + fallback + takeover.
    expect(conversation.match(/resetSegmentSpeechHold\(\);/g) ?? []).toHaveLength(5);
    const teardownAt = conversation.indexOf("Segment speech hold (2026-12-15): a held segment opening");
    expect(teardownAt).toBeGreaterThan(conversation.indexOf("faceHoldReleasedRef.current = false;"));
  });

  it("the deadline defers while the session is paused instead of draining into a Twilio leg", () => {
    expect(conversation).toContain("if (captureRef.current.paused) { tick(1_000); return; }");
    expect(conversation).toContain("tick(SEGMENT_FACE_HOLD_MS);");
  });

  it("the cap releases through the same latch-first release as the deadline", () => {
    expect(conversation).toContain("if (segmentHoldSecRef.current >= SEGMENT_FACE_HOLD_MAX_SEC) {");
    expect(conversation).toContain("releaseSegmentSpeechHold('cap');");
    expect(conversation).toContain("releaseSegmentSpeechHold('deadline');");
  });
});

describe("segment speech hold diag (client-trace only, by design)", () => {
  it("the swap diag union carries the arm and expiry events", () => {
    expect(personaSwap).toContain("'segment-speech-hold' | 'segment-speech-hold-expired'");
    expect(personaSwap).toContain("'face-revival-hold'");
  });

  it("the expiry event is NOT persisted — the gemini-session zod enum has no such event, so persisting would fail validation", () => {
    const persistList = personaSwap.slice(
      personaSwap.indexOf("export const SWAP_DIAG_PERSIST_EVENTS"),
      personaSwap.indexOf("];", personaSwap.indexOf("export const SWAP_DIAG_PERSIST_EVENTS")),
    );
    expect(persistList).not.toContain("segment-speech-hold");
    expect(geminiSessionFn).not.toContain("segment-speech-hold");
    // The persisted pair that brackets the held window server-side.
    expect(persistList).toContain("'voice-first-cutover'");
    expect(persistList).toContain("'face-takeover'");
  });
});
