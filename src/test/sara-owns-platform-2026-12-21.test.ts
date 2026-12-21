import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  INITIAL_SWAP_STATE,
  noteAlexIntent,
  noteAspenIntent,
  visitorRequestsAspen,
  type SwapState,
} from '../lib/personaSwap';
import { personaSegmentPrompt, rewriteSaraReceptionistSegment, SARA_OWNS_CLOSE } from '../../supabase/functions/_shared/personas';
import { SIMULATION_PROMPT, SIMULATION_RECEPTIONIST_SEGMENT } from '../../supabase/functions/_shared/voice-config';
import { swapOpeningInstruction } from '../../supabase/functions/_shared/session-opening';

// Sara-owns-platform fix (2026-12-21 — Ron's live Tabacalera run).
// Two mechanical triggers tore Sara out of her own simulation
// mid-sentence, and her segment prompt taught the third:
//   1. visitorRequestsAspen substring-matched a platform-phrase
//      family ('your product' above all): Ron's in-role line "I'd
//      like to sell your products on my convenience store" armed
//      pendingAspen, and Sara's next finalized line executed the
//      summon swap whatever its content — mid-capture.
//   2. noteAlexIntent armed pendingAlex + pendingStepout in
//      simulation, and the client's visitorSignalsStepOut fold
//      armed pendingStepout on wrap-up phrases in role.
//   3. Her segment's platform beat ordered a hand-back for every
//      AI Hidden Leads topic, and the doorway opening repeated it.
// The fix: only Aspen's NAME summons her; nothing arms in
// simulation; Sara answers platform questions herself from the
// approved facts and owns the close.

const here = path.dirname(fileURLToPath(import.meta.url));
const conversationSrc = fs.readFileSync(path.resolve(here, '../components/GeminiConversation.tsx'), 'utf8');

const simState = (overrides: Partial<SwapState> = {}): SwapState => ({
  ...INITIAL_SWAP_STATE,
  phase: 'simulation',
  persona: 'sara',
  ...overrides,
});

describe('visitorRequestsAspen — name only (Defect B fix 1)', () => {
  it('does NOT fire on Ron\u2019s exact in-role line', () => {
    expect(visitorRequestsAspen("I'd like to sell your products on my convenience store")).toBe(false);
  });
  it('does NOT fire on platform topics phrased at the platform', () => {
    expect(visitorRequestsAspen('how much do you charge for your service?')).toBe(false);
    expect(visitorRequestsAspen('what are your plans and pricing?')).toBe(false);
    expect(visitorRequestsAspen('tell me about ai hidden leads')).toBe(false);
    expect(visitorRequestsAspen('how does your product work?')).toBe(false);
    expect(visitorRequestsAspen('what does your service cost?')).toBe(false);
  });
  it('fires only on the Aspen name as a whole word', () => {
    expect(visitorRequestsAspen('can I talk to Aspen?')).toBe(true);
    expect(visitorRequestsAspen('bring Aspen back')).toBe(true);
    expect(visitorRequestsAspen('I want Aspen, not you')).toBe(true);
    // Whole word: "Aspenwood" the business name is not the host.
    expect(visitorRequestsAspen('we are aspenwood plumbing')).toBe(false);
  });
  it('noteAspenIntent in simulation arms pendingAspen on the name only', () => {
    const s0 = simState();
    expect(noteAspenIntent(s0, "I'd like to sell your products")).toBe(s0);
    expect(noteAspenIntent(s0, 'what are your plans?')).toBe(s0);
    const named = noteAspenIntent(s0, 'get me Aspen please');
    expect(named).not.toBe(s0);
    expect(named.pendingAspen).toBe(true);
  });
});

describe('noteAlexIntent — never armed in simulation (Defect B fix 2)', () => {
  it('a setup/Alex ask to Sara changes nothing', () => {
    const s0 = simState();
    expect(noteAlexIntent(s0, 'how does the setup work?')).toBe(s0);
    expect(noteAlexIntent(s0, 'can I talk to Alex?')).toBe(s0);
    expect(noteAlexIntent(s0, 'I want to meet someone from your team')).toBe(s0);
  });
  it('host and close still arm meet-alex as before', () => {
    const host = { ...INITIAL_SWAP_STATE, phase: 'host' as const };
    expect(noteAlexIntent(host, 'how does the setup work?').pendingAlex).toBe(true);
    const close = { ...INITIAL_SWAP_STATE, phase: 'close' as const };
    expect(noteAlexIntent(close, 'bring Alex in').pendingAlex).toBe(true);
  });
});

describe('client step-out fold removed (Defect B fix 3)', () => {
  it('GeminiConversation no longer folds visitorSignalsStepOut into pendingStepout', () => {
    expect(conversationSrc).not.toContain('visitorSignalsStepOut(userLineRef.current)');
    expect(conversationSrc).not.toContain('pendingStepout: true');
  });
});

describe('Sara segment — she owns platform questions and the close (Defect B fixes 4–6)', () => {
  const built = personaSegmentPrompt('sara', 'doorway', 'Tabacalera USA', SIMULATION_PROMPT);

  it('carries the approved platform facts and names Alex as onboarding engineer only', () => {
    expect(built.systemPrompt).toContain('QUESTIONS ABOUT AI HIDDEN LEADS ITSELF — YOURS TO ANSWER, BRIEFLY, YOURSELF');
    expect(built.systemPrompt).toContain('$99, $199 and $349 per month');
    expect(built.systemPrompt).toContain('$79, $119 or $179 per month');
    expect(built.systemPrompt).toContain('setup takes about 15 to 30 minutes');
    expect(built.systemPrompt).toContain('$1,200 to $2,500 one time');
    expect(built.systemPrompt).toContain('Alex is our onboarding engineer');
    expect(built.systemPrompt).toContain('never a person who joins this demo');
  });

  it('the old hand-back beat is gone from her build', () => {
    expect(built.systemPrompt).not.toContain('NOT YOURS TO SELL; BRING ASPEN BACK, LIVE');
    expect(built.systemPrompt).not.toContain('A REQUEST FOR A NAMED PERSON IS A TRANSFER — ALWAYS');
  });

  it('the named-person beat is tightened to an explicit Aspen-by-name ask', () => {
    expect(built.systemPrompt).toContain('ONLY an explicit ask for Aspen BY NAME');
    expect(built.systemPrompt).toContain('Of course — one moment.');
  });

  it('appends the Sara-owned close with the one capture ask and the measured-pace rule', () => {
    expect(built.systemPrompt).toContain('SARA OWNS THE CLOSE');
    expect(built.systemPrompt).toContain('request_platform_followup');
    expect(built.systemPrompt).toContain('may I have the best phone number for you, and your email?');
    expect(built.systemPrompt).toContain('MEASURED PACE (hard rule, this whole demo)');
    // Appended: the close block lands after the receptionist segment.
    expect(built.systemPrompt.indexOf('SARA OWNS THE CLOSE')).toBeGreaterThan(built.systemPrompt.indexOf('YOURS TO ANSWER, BRIEFLY, YOURSELF'));
  });

  it('the NEW Sara text carries NO swap anchor — she cannot arm a swap by speaking her new script', () => {
    // Scoped to the fix's own text (rewrite output + appended
    // close): the shared TRANSFER_ANNOUNCEMENT_RULE appended to
    // every build predates this fix and is out of its scope.
    const newText = `${rewriteSaraReceptionistSegment(SIMULATION_RECEPTIONIST_SEGMENT)}\n${SARA_OWNS_CLOSE}`.toLowerCase();
    expect(newText).not.toContain('stepping out of simulation mode');
    expect(newText).not.toContain('hand you back to aspen');
    expect(newText).not.toContain('bring aspen back');
  });

  it('the rewrite is needle-complete against the real segment (no silent no-op)', () => {
    const rewritten = rewriteSaraReceptionistSegment(SIMULATION_RECEPTIONIST_SEGMENT);
    expect(rewritten).not.toBe(SIMULATION_RECEPTIONIST_SEGMENT);
    expect(rewritten).toContain('YOURS TO ANSWER, BRIEFLY, YOURSELF');
    expect(rewritten).toContain('ONLY an explicit ask for Aspen BY NAME');
  });

  it('the shared SIMULATION_PROMPT stays byte-identical (legacy + presenter compositions untouched)', () => {
    expect(SIMULATION_PROMPT).toContain('NOT YOURS TO SELL; BRING ASPEN BACK, LIVE');
    expect(SIMULATION_PROMPT).toContain('A REQUEST FOR A NAMED PERSON IS A TRANSFER — ALWAYS');
    expect(SIMULATION_PROMPT).not.toContain('SARA OWNS THE CLOSE');
  });
});

describe('doorway opening tail — Sara keeps the visitor (Defect B fix 8)', () => {
  const opening = swapOpeningInstruction(
    { to: 'sara', boundary: 'doorway' },
    'recap',
    { segmentGreeting: 'Good morning — I\u2019m Sara, thanks for calling Tabacalera USA. How can I help you?', businessName: 'Tabacalera USA' },
  );
  it('teaches her to answer platform questions herself', () => {
    expect(opening).toContain('that topic is YOURS to answer');
    expect(opening).toContain('Only an explicit ask for Aspen BY NAME hands the visitor over');
  });
  it('no longer teaches the hand-back line', () => {
    expect(opening).not.toContain('use the one short hand-back line');
    expect(opening.toLowerCase()).not.toContain('bring aspen back');
  });
});
