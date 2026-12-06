// Handover fix (2026-11-10 — retest #3 stall; investigation:
// handover-stall-investigation-2026-11-10.md Q4). Covers:
//  1. FORCED CUT-OVER — pendingExecutionBoundary generalizes the F2
//     readiness executor to normal arms; swapWatchdogAction executes
//     on stage readiness (never mid-line), fails fast on a latched
//     face death, and FORCES a bounded decision at the ~10 s arm
//     deadline / stage watchdog; executeSwap's busy guard is now a
//     single-flight queue (enqueue/dequeue) instead of a discard.
//  2. RECOVERABLE FACE VERDICTS — the face-liveness machine: a
//     never-live face reporting not-live during warm-up is NOT a
//     death; a successful start() settle clears a transient latch.
//  3. MIC HOLD — micAudioPasses silences the host's mic from arm
//     until cut-over/fallback; the fallback line rotates, never
//     repeats back-to-back.
//  4. BOUNDED START — boundedSettle settles a hung pre-stage start()
//     as a failure instead of leaving the stage in limbo.
//  5. SWAP HOST PROMPT — swap parents exclude the host entry beats
//     and the receptionist segment; the invite opening's swap variant
//     drops the confirm/continue beats and replaces the simulation-
//     entry order with an explicit yield bar. The NON-swap path is
//     byte-identical (pinned below against the pre-fix literal).
//  6. SARA OVERVIEW CONDITIONING — her doorway opening confirms the
//     website in one line and conditions beats 4–6 on the recap.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  boundedSettle, dequeueSwapExecution, enqueueSwapExecution, faceLivenessOnLive,
  faceLivenessOnNotLive, faceLivenessOnStartSettled, faceNotLiveIsDeath,
  INITIAL_FACE_LIVENESS, micAudioPasses, pendingExecutionBoundary, STAGE_WATCHDOG_MS,
  SWAP_ARM_DEADLINE_MS, swapFallbackLine, swapWatchdogAction,
  type StagedFaceLiveness, type SwapState, INITIAL_SWAP_STATE,
} from '@/lib/personaSwap';
import { DEMO_INVITE_OPENING, DEMO_INVITE_OPENING_SWAP } from '../../supabase/functions/_shared/demo-sales';
import {
  businessDemoConfig, businessDemoConfigSwapParent, SIMULATION_CLOSE_SEGMENT,
  SIMULATION_HOST_SEGMENT, SIMULATION_PROMPT, SIMULATION_RECEPTIONIST_SEGMENT,
} from '../../supabase/functions/_shared/voice-config';
import { swapOpeningInstruction } from '../../supabase/functions/_shared/session-opening';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
const convo = read('src/components/GeminiConversation.tsx');
const geminiSession = read('supabase/functions/gemini-session/index.ts');

const state = (extra: Partial<SwapState> = {}): SwapState => ({ ...INITIAL_SWAP_STATE, ...extra });
const facts = (extra: Partial<Parameters<typeof swapWatchdogAction>[0]> = {}) => ({
  boundary: 'doorway' as const, now: 100_000, armedAt: 95_000,
  stagePresent: true, stageAuthorizedAt: 96_000, faceFailed: false,
  gateReady: false, turnInFlight: false, ...extra,
});

describe('1 — pendingExecutionBoundary generalizes the readiness executor', () => {
  test('a NORMAL arm (no retry pending) is executable', () => {
    expect(pendingExecutionBoundary(state({ armed: ['doorway'] }))).toBe('doorway');
  });
  test('a pending retry still wins over a plain arm', () => {
    expect(pendingExecutionBoundary(state({ armed: ['doorway', 'stepout'], pendingSegmentRetry: 'stepout' }))).toBe('stepout');
  });
  test('done boundaries and empty state are not executable', () => {
    expect(pendingExecutionBoundary(state({ armed: ['doorway'], done: ['doorway'] }))).toBeNull();
    expect(pendingExecutionBoundary(state())).toBeNull();
  });
});

describe('1 — swapWatchdogAction: forced, bounded cut-over', () => {
  test('gate-ready stage with no turn in flight executes on readiness — no turn_complete needed', () => {
    expect(swapWatchdogAction(facts({ gateReady: true }))).toBe('execute');
  });
  test('gate-ready but the outgoing persona is mid-line → wait (never truncate her line)', () => {
    expect(swapWatchdogAction(facts({ gateReady: true, turnInFlight: true }))).toBe('none');
  });
  test('a latched face death executes immediately (the gate fails fast into the ledger), even mid-line', () => {
    expect(swapWatchdogAction(facts({ faceFailed: true, turnInFlight: true }))).toBe('execute');
  });
  test('still warming inside every bound → none', () => {
    expect(swapWatchdogAction(facts())).toBe('none');
  });
  test('the hard arm deadline forces a decision even with NO stage (authorization hung)', () => {
    expect(swapWatchdogAction(facts({ stagePresent: false, stageAuthorizedAt: 0, now: 95_000 + SWAP_ARM_DEADLINE_MS }))).toBe('force');
  });
  test('an authorized-but-unconsumed stage past the watchdog bound forces a decision', () => {
    // Armed recently (deadline not hit) but the stage itself sat unconsumed.
    expect(swapWatchdogAction(facts({ now: 96_000 + STAGE_WATCHDOG_MS, armedAt: 96_000 + STAGE_WATCHDOG_MS - 1_000 }))).toBe('force');
  });
  test('one ms before the deadline → still none', () => {
    expect(swapWatchdogAction(facts({ stagePresent: false, stageAuthorizedAt: 0, now: 95_000 + SWAP_ARM_DEADLINE_MS - 1 }))).toBe('none');
  });
  test('no pending boundary → none whatever the clocks say', () => {
    expect(swapWatchdogAction(facts({ boundary: null, now: 10_000_000 }))).toBe('none');
  });
});

describe('1 — single-flight execution queue (busy turn_complete is remembered, not discarded)', () => {
  test('enqueue remembers a boundary once; dequeue drains in order', () => {
    let q = enqueueSwapExecution([], 'doorway');
    q = enqueueSwapExecution(q, 'doorway');
    q = enqueueSwapExecution(q, 'stepout');
    expect(q).toEqual(['doorway', 'stepout']);
    const first = dequeueSwapExecution(q);
    expect(first.next).toBe('doorway');
    expect(first.rest).toEqual(['stepout']);
    expect(dequeueSwapExecution([])).toEqual({ next: null, rest: [] });
  });
  test('the component queues on busy and the watchdog drains the queue', () => {
    expect(convo).toContain("recordSwapDiag({ event: 'execute-queued'");
    expect(convo).toContain('enqueueSwapExecution(swapExecQueueRef.current, boundary)');
    expect(convo).toContain('dequeueSwapExecution(swapExecQueueRef.current)');
    expect(convo).toContain("recordSwapDiag({ event: 'stage-watchdog'");
    expect(convo).toContain('maybeExecutePendingRef.current(boundary)');
  });
});

describe('2 — face liveness: warm-up not-live is not a death', () => {
  const fresh: StagedFaceLiveness = { ...INITIAL_FACE_LIVENESS };
  test('a never-live face reporting not-live during warm-up changes nothing (no gate abort)', () => {
    const next = faceLivenessOnNotLive(fresh);
    expect(next).toBe(fresh);
    expect(next.failed).toBe(false);
    expect(faceNotLiveIsDeath(fresh)).toBe(false);
  });
  test('a face that WAS live and then reports not-live is dead', () => {
    const lived = faceLivenessOnLive(fresh);
    const dead = faceLivenessOnNotLive(lived);
    expect(dead.failed).toBe(true);
    expect(dead.ready).toBe(false);
    expect(faceNotLiveIsDeath(lived)).toBe(true);
  });
  test('a start() that settled failed is a true failure even without a live report', () => {
    const settled = faceLivenessOnStartSettled(fresh, false);
    expect(settled.failed).toBe(true);
    expect(settled.startFailed).toBe(true);
  });
  test('verdicts are recoverable: a later successful start() clears a transient failure latch', () => {
    const failed = faceLivenessOnStartSettled(fresh, false);
    const recovered = faceLivenessOnStartSettled(failed, true);
    expect(recovered.failed).toBe(false);
    expect(recovered.ready).toBe(true);
    expect(recovered.startFailed).toBe(false);
  });
  test('the component judges staged faces through the machine on BOTH slots', () => {
    expect(convo).toContain('faceLivenessOnNotLive(current)');
    // Voice-first batch: the live fold now carries handle FRAME
    // PROOF (liveness().displayedFrame) so a genuinely live staged
    // face can repair a false readiness verdict (investigation
    // Q5 item 3); the no-frame fold stays everLive-only.
    expect(convo).toContain('faceLivenessOnLive(current, !!(snap?.live && snap.displayedFrame))');
    expect(convo).toContain("onLiveChange={live => handleFaceLiveChange('main', live, mainFace)}");
    expect(convo).toContain("onLiveChange={live => handleFaceLiveChange('second', live, secondFace)}");
    // The #16 degrade-on-paired-failure behavior stays intact.
    expect(convo).toContain('pairedAudioShouldDegrade');
    expect(convo).toContain("'audio-degraded'");
  });
});

describe('3 — mic hold: silence from arm until cut-over or fallback', () => {
  test('the swap hold silences every mic mode', () => {
    expect(micAudioPasses({ swapHold: true, openingGate: false, noiseGateOpen: true, holdToTalk: false })).toBe(false);
    expect(micAudioPasses({ swapHold: true, openingGate: false, noiseGateOpen: true, holdToTalk: true })).toBe(false);
  });
  test('without the hold, the pre-existing semantics are unchanged', () => {
    expect(micAudioPasses({ swapHold: false, openingGate: false, noiseGateOpen: true, holdToTalk: false })).toBe(true);
    expect(micAudioPasses({ swapHold: false, openingGate: true, noiseGateOpen: true, holdToTalk: false })).toBe(false);
    expect(micAudioPasses({ swapHold: false, openingGate: false, noiseGateOpen: false, holdToTalk: false })).toBe(false);
    expect(micAudioPasses({ swapHold: false, openingGate: true, noiseGateOpen: false, holdToTalk: true })).toBe(true);
  });
  test('both mic pipelines consult the hold, the hold engages at arm and releases at cut-over and fallback', () => {
    expect(convo.match(/micAudioPasses\(\{ swapHold: swapHoldRef\.current !== null/g)?.length).toBe(2);
    expect(convo).toContain('startSwapHold(boundary)');
    expect(convo).toContain('partialTeardownForSwap();\n      // Handover fix: the cut-over resolves the mic hold');
    expect(convo).toContain('releaseSwapHold();\n      setSwapNotice(swapFallbackLine(');
    expect(convo).toContain('Connecting ${PERSONAS[swapConnecting].displayName}');
    // Silence check-ins are suspended while the hold is on.
    expect(convo).toContain('if (swapHoldRef.current) { idle.quietSince = Date.now(); return; }');
  });
  test('the fallback line rotates — consecutive fallbacks never repeat a wording', () => {
    const lines = [0, 1, 2].map(i => swapFallbackLine('Sara', 'Aspen', i));
    expect(new Set(lines).size).toBe(3);
    expect(swapFallbackLine('Sara', 'Aspen', 3)).toBe(lines[0]);
    expect(lines[0]).toContain("Sara couldn't connect");
    expect(lines[0]).toContain('Aspen will continue');
  });
});

describe('4 — bounded pre-stage start', () => {
  test('a hung start settles as the timeout value instead of hanging forever', async () => {
    const hung = new Promise<boolean>(() => { /* never settles */ });
    await expect(boundedSettle(hung, 10, false)).resolves.toBe(false);
  });
  test('a prompt settle wins the race; a rejection settles as the timeout value', async () => {
    await expect(boundedSettle(Promise.resolve(true), 10_000, false)).resolves.toBe(true);
    await expect(boundedSettle(Promise.reject(new Error('nope')), 10_000, false)).resolves.toBe(false);
  });
  test('the pre-stage effect bounds Simli start() with the timeout', () => {
    expect(convo).toContain('boundedSettle(');
    expect(convo).toContain('PRESTAGE_START_TIMEOUT_MS');
  });
});

describe('5 — swap vs non-swap prompt composition', () => {
  const LEGACY_INVITE_OPENING = "Host role: You are Aspen of AI Hidden Leads, personally hosting a demo you prepared in advance for this invited visitor. The business simulation has not begun. Do not roleplay the business, do not give the business overview, and do not answer as the business until you announce the move into simulation mode below. In this phase you speak only as Aspen from AI Hidden Leads, the host.\nWhy there is no wait: This visitor arrived through a personal email invitation. We scanned and learned their website AHEAD of time and pre-built this demo, so it is already loaded on their website on this page. Never say the demo is being prepared, never ask them to fill in a form, and never make them wait for a build.\nWhat this is \u2014 say it plainly, in your own words: this is a simulation layered over their website; their real website has not been changed and nothing was installed or taken over; you are a live AI talking with them right now on top of it.\nSet expectations, once, in your own words: You learned this business from its public pages ahead of time \u2014 a quick learn, not the full setup. The real assistant keeps perfecting and expanding her knowledge base: she learns from the owner as they talk, and from any FAQs, documents, price lists and vendor manuals they give her. If a deep technical question catches you out during the demo, say so honestly and give this as the reason \u2014 never bluff an answer the pages did not give you.\nAlex, once: Before you ask to continue, add one line, in your own words: if they decide to make this real, our onboarding engineer Alex personally walks them through setup, step by step \u2014 nobody is left alone with forms. Say it at most once; do not pitch it.\nConfirm before loading: The session context holds the name and contact details this invitation was prepared for \u2014 treat them as the person in front of you unless they say otherwise. When a name is known, confirm it (\"Is this <name>?\") and confirm the website on screen is the right site before going further. If no name is known, ask what first name you may use, and still confirm the website. If they say the name or the site is wrong, accept the correction gracefully and continue with what they give you; never argue, and never treat contacts scraped from the website as the visitor.\nThe continue step: After the explanation and the confirmation, ask plainly whether they are ready \u2014 \"Shall we continue?\" \u2014 and wait for their go-ahead before entering the simulation. Do not rush past this step.\nFollow-up contact: We already hold the email address this invitation was sent to \u2014 it is in the session context. NEVER ask the visitor to re-enter it as if it were unknown. Instead, confirm it is the best address for the follow-up and the demo recap. Offer two easy options: use a better address if they name one, or forward this demo to a colleague, the owner, or another decision-maker if they give that person's email address. A mobile number for the recap is welcome but optional. If the visitor dictates an address, read it back spelled out for confirmation before relying on it. If they decline, proceed without friction \u2014 none of this is a condition of seeing the demo, and never repeat the ask.\nEntering the simulation: Only after their go-ahead, thank them, then run the SIMULATION ENTRY sequence from the rest of this prompt exactly: the announcement in your host voice (\"Okay \u2014 now we are stepping into simulation mode; please act like a visitor to your own website, or a caller phoning your own number; I will treat you as a brand-new caller\"), the expectations line, a clear unfilled pause, and only then the in-role greeting as the business and the 30 to 45 second business overview. Never slide into the business role without the announcement and the pause.\nIf they leave: If the visitor wants to stop or come back later, reassure them this same personal link reopens their demo any time, wish them well briefly, and end politely. Never pressure them.\nThroughout: Keep responses concise and natural. Speak English unless the caller explicitly requests a language change. Never invent a sending, a forwarding, a booking or a transfer, and never claim a real action succeeded without its result. After the simulation begins, the anti-transfer rule and the sales policies in the rest of this prompt still apply exactly as written.";
  test('NON-SWAP: DEMO_INVITE_OPENING is byte-identical to the pre-fix text', () => {
    expect(DEMO_INVITE_OPENING).toBe(LEGACY_INVITE_OPENING);
  });
  test('NON-SWAP: businessDemoConfig still composes the full SIMULATION_PROMPT', () => {
    const cfg = businessDemoConfig('Great Gulf', 'knowledge');
    expect(String(cfg.systemPrompt)).toContain(SIMULATION_PROMPT);
    expect(String(cfg.systemPrompt)).toContain(SIMULATION_HOST_SEGMENT);
    expect(String(cfg.systemPrompt)).toContain(SIMULATION_RECEPTIONIST_SEGMENT);
  });
  test('SWAP: the parent prompt EXCLUDES the host entry beats and the receptionist segment', () => {
    const cfg = businessDemoConfigSwapParent('Great Gulf', 'knowledge');
    const prompt = String(cfg.systemPrompt);
    expect(prompt).not.toContain(SIMULATION_HOST_SEGMENT);
    expect(prompt).not.toContain(SIMULATION_RECEPTIONIST_SEGMENT);
    expect(prompt).not.toContain('THE SIMULATION ENTRY');
    expect(prompt).not.toContain('THE IN-ROLE GREETING');
    // The close segment and the yield bar are what the host keeps.
    expect(prompt).toContain(SIMULATION_CLOSE_SEGMENT);
    expect(prompt).toContain('YOU NEVER ENTER THE SIMULATION');
    expect(prompt).toContain('never roleplay the business');
    // Everything else about the config is the legacy builder's output.
    expect(cfg.greetings).toEqual(businessDemoConfig('Great Gulf', 'knowledge').greetings);
    expect(cfg.greeting).toBe(businessDemoConfig('Great Gulf', 'knowledge').greeting);
  });
  test('SWAP invite opening: confirm + continue beats removed, entry order replaced by the yield bar', () => {
    expect(DEMO_INVITE_OPENING_SWAP).not.toContain('Confirm before loading');
    expect(DEMO_INVITE_OPENING_SWAP).not.toContain('The continue step');
    expect(DEMO_INVITE_OPENING_SWAP).not.toContain('Entering the simulation');
    expect(DEMO_INVITE_OPENING_SWAP).not.toContain('stepping into simulation mode; please act like a visitor');
    expect(DEMO_INVITE_OPENING_SWAP).toContain('The handover to Sara');
    // Bug 3 (2026-11-13): the script now ends at the transfer QUESTION.
    expect(DEMO_INVITE_OPENING_SWAP).toContain('that question is where your host script ENDS');
    expect(DEMO_INVITE_OPENING_SWAP).toContain('never roleplay the business');
    // The kept beats survive: the greeting's {nameConfirm} story, the
    // Alex line, follow-up contact, and the shared head/tail.
    expect(DEMO_INVITE_OPENING_SWAP).toContain('Alex, once');
    expect(DEMO_INVITE_OPENING_SWAP).toContain('We already hold the email address this invitation was sent to');
    expect(DEMO_INVITE_OPENING_SWAP.startsWith('Host role: You are Aspen of AI Hidden Leads')).toBe(true);
  });
  test('gemini-session serves the swap composition only when the swap family is armed', () => {
    // Publish #85b: the composed knowledge argument is now
    // kbSlim.sessionKnowledge — with KB_SLIM_BRIEF_ENABLED off (the
    // default) composeSessionKnowledge returns the raw knowledge
    // untouched, so the flag-off composition this pin protects is
    // unchanged (pinned directly in kb-distill.test.ts). The pin
    // follows the argument's new name; the ternary it guards —
    // swap composition only when the swap family is armed — is the
    // same.
    // Voice identity (2026-11-27): the identity argument is now
    // demoIdentity — the published snapshot merged with the
    // per-business voiceIdentity extracted from the lead's stored
    // knowledge. The pin follows again; the ternary is unchanged,
    // and an empty voice record leaves the composition
    // byte-identical (pinned in voice-identity.test.ts).
    expect(geminiSession).toContain('businessDemoConfigSwapParent(businessName,kbSlim.sessionKnowledge,demoIdentity) : businessDemoConfig(businessName,kbSlim.sessionKnowledge,demoIdentity)');
    expect(geminiSession).toContain('swapEnabled ? DEMO_INVITE_OPENING_SWAP : DEMO_INVITE_OPENING');
  });
});

describe('6 — Sara overview conditioning (defense in depth)', () => {
  const opening = swapOpeningInstruction({ to: 'sara', boundary: 'doorway' }, 'Assistant: overview already delivered here');
  test('her opening conditions beats 4–6 on the recap — already delivered means skip to the open question', () => {
    expect(opening).toContain('CONDITIONED on the recap below');
    // Bug 2 (2026-11-13): the conditioning keys on SARA's own prior
    // delivery (the host's greeting in the recap is not hers). Since
    // 2026-12-06 the introduction rides in the greeting turn, so the
    // condition is on the introduction alone: already delivered means
    // greet and skip straight to the open question.
    expect(opening).toContain('already delivered the company introduction earlier in this same visit (a reconnect)');
    expect(opening).toContain('do NOT deliver it again');
    expect(opening).toContain('skip straight to engaging the visitor with the open question');
    // And the plain path still delivers the introduction when it was not delivered.
    // Elevator pitch (owner direction, 2026-12-06, later the same
    // day): the plain path now delivers the full 45s–1min pitch,
    // not the morning's 2–3-sentence introduction.
    expect(opening).toContain('pitch the business for about 45 SECONDS TO A MINUTE of speech');
    expect(opening).toContain('THE HIGHLIGHTS THE BUSINESS\'S OWN SITE STATES');
  });
  test('the website-confirm beat is abolished (owner fix, 2026-12-02): no "official website" confirmation line in her opening', () => {
    expect(opening).not.toContain('confirm in ONE line that the site on their screen is the business');
    expect(opening).toContain('no remark about the site on their screen');
  });
  test('the opening turn carries the HARD BAN on improvised website lines (owner fix, 2026-12-02 — Ron\'s live re-run)', () => {
    // After the confirm beat was abolished, Sara STILL ad-libbed
    // "You're looking at your business's own website right now." after
    // her greeting (session bb9c6490). The opening instruction now
    // names that failure and bans the whole class explicitly.
    expect(opening).toContain('HARD BAN for this opening turn');
    expect(opening).toContain('the greeting itself is EXACTLY as templated, word for word');
    expect(opening).toContain('never add any remark about the website, the screen, or what the visitor is looking at');
    expect(opening).toContain('never describe the site as theirs, "their own", official, real or live');
    expect(opening).toContain('no aside, no confirmation of anything');
    expect(opening).toContain('"You\'re looking at your business\'s own website right now."');
  });
  test('owner direction 2026-12-06: the introduction rides IN her greeting turn — delivered once per visit (supersedes the Publish #67 greeting-alone rule for this doorway entry)', () => {
    // Ron's John the Plumber run: Sara opened with the bare greeting
    // alone and the visitor heard a receptionist who said nothing
    // about the business. The greeting turn now carries the short
    // introduction (the phone demo's opening standard); the turn
    // still ends on the follow-through question and nothing follows it.
    expect(opening).toContain('continue in the SAME turn with THE ELEVATOR PITCH');
    expect(opening).not.toContain('that greeting is your whole first turn');
    expect(opening).not.toContain('then straight to the overview');
    expect(opening).toContain('THE COMPANY INTRODUCTION IS DELIVERED ONCE PER VISIT, IN THIS GREETING TURN');
    expect(opening).toContain('never deliver the introduction a second time later in the conversation');
    expect(opening).toContain('END THE TURN on the follow-through');
    expect(opening).toContain('never resume the pitch mid-sentence');
  });
});

describe('7 — segment opening-gate leash (elevator pitch interruptibility, 2026-12-06)', () => {
  test('a persona segment lifts its opening gate on the leash, not on turn_complete', () => {
    // Ron's direction: the doorway segment's first turn is now the
    // full 45s–1min elevator pitch. The opening gate silences the
    // visitor's mic until it lifts — holding it for the whole pitch
    // would make the pitch uninterruptible. The segment go-live arms
    // the gate WITH the leash timer; the parent go-live clears the
    // timer and keeps the turn-complete gate (Publish #67).
    expect(convo).toContain('const SEGMENT_OPENING_GATE_MS = 10_000;');
    const seg = convo.slice(convo.indexOf('const goLiveSegment = () => {'), convo.indexOf('const goLiveSegment = () => {') + 2200);
    expect(seg).toContain('openingGateRef.current = true;');
    expect(seg).toContain('openingGateTimerRef.current = window.setTimeout');
    expect(seg).toContain('}, SEGMENT_OPENING_GATE_MS);');
    // The stamp guard: a stale leash timer can never lift a later
    // session's gate.
    expect(seg).toContain('if (openingGateSinceRef.current === gateStamp) openingGateRef.current = false;');
    // Parent go-live clears any stale leash timer before arming.
    const parent = convo.slice(convo.indexOf('// Arm the opening mic gate'), convo.indexOf('// Arm the opening mic gate') + 400);
    expect(parent).toContain('clearOpeningGateTimer();');
  });
});
