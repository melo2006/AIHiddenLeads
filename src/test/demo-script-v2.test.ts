// @vitest-environment node
/**
 * Demo Script v2 (Ron's spec 2026-11-09; audit ~/workspace/demo-entry-sequence-audit-2026-11-09.md §C).
 * Pins the new demo choreography: the entry doorway, the proxy turn-1 fix,
 * the resume-hijack fix, transfer honesty, the scripted step-out close and
 * the Alex seam — plus the phone-demo adaptation.
 */
import { expect, test } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DEMO_SITE_FOLLOW_UP_BEATS, SIMULATION_GREETING, SIMULATION_PROMPT } from '../../supabase/functions/_shared/voice-config';
import { DEMO_SALES_POLICY } from '../../supabase/functions/_shared/demo-sales';
import { PHONE_DEMO_HOST_POLICY } from '../../supabase/functions/_shared/phone-demo';
import { GATE_LINES } from '../lib/demoVerification';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

test('C1a: simulation greeting is the demo-site opening FIRST SEGMENT — welcome, disclaimer once, inviting question; pitch, Alex comfort and Sara intro run as follow-up beats (owner revision 2026-11-09; disclaimer placement 2026-11-15; Publish #67)', () => {
  // Disclaimer placement (owner, 2026-11-15, superseding the same-day
  // 2026-11-09 ownership decision): Aspen's greeting carries the
  // not-touched line ONCE, at the very beginning of the demo; the
  // in-role honesty-note repeat at the entry was removed. The longer
  // mock-up explanation sentences stay out of this variant.
  expect(SIMULATION_GREETING).toContain('thanks for trying the demo I built for {businessName}');
  expect(SIMULATION_GREETING).toContain("haven't touched your website or your server");
  expect(SIMULATION_GREETING).toContain('{timeGreeting}, {visitorFirstName}.');
  expect(SIMULATION_GREETING.endsWith('Shall we get started?')).toBe(true);
  expect(SIMULATION_GREETING).not.toContain('I read the public pages of {businessName} the way any visitor would');
  expect(SIMULATION_GREETING).not.toContain('Your own calendar and warm transfers require setup');
  // Publish #67: the sales material moved to the follow-up beats.
  expect(SIMULATION_GREETING).not.toContain('your partner for growth');
  expect(SIMULATION_GREETING).not.toContain('meet Sara');
  expect(DEMO_SITE_FOLLOW_UP_BEATS).toContain('your partner for growth');
  expect(DEMO_SITE_FOLLOW_UP_BEATS).toContain("you're about to see exactly that");
  expect(DEMO_SITE_FOLLOW_UP_BEATS).toContain('our onboarding engineer, Alex, walks you through everything personally');
  expect(DEMO_SITE_FOLLOW_UP_BEATS).toContain('meet Sara');
});

test('C1b: the entry sequence runs the beats in order (incl. the no-disclaimer-in-role rule, 2026-11-15)', () => {
  const beats = ['THE ANNOUNCEMENT', 'EXPECTATIONS', 'THE PAUSE', 'THE IN-ROLE GREETING', 'NO DISCLAIMER IN ROLE', 'THE COMPANY INTRODUCTION', 'THE CLOSING QUESTIONS'];
  let last = -1;
  for (const beat of beats) {
    const idx = SIMULATION_PROMPT.indexOf(beat);
    expect(idx, beat).toBeGreaterThan(last);
    last = idx;
  }
  expect(SIMULATION_PROMPT).toContain('now we are stepping into simulation mode');
  expect(SIMULATION_PROMPT).toContain('pricing, details, a manager, anything they want to know');
  expect(SIMULATION_PROMPT).toContain('about 2 minutes of learning');
  expect(SIMULATION_PROMPT).toContain('keeps perfecting and expanding my knowledge base');
  expect(SIMULATION_PROMPT).toContain('a slow count of 3 to 5 in silence');
  // Bug 2 (2026-11-13, Ron's Andriot retest) supersedes the old
  // "never open the role with how can I help you" law: the in-role
  // greeting now CLOSES with the question — a bare opening with it,
  // detached from the greeting, is still banned.
  // Defect-3 fix (2026-11-22): the greeting now NAMES the business as the
  // business being called — the old pin ("thanks for calling. How can I
  // help you?") encoded the shape that greeted the business as the caller.
  expect(SIMULATION_PROMPT).toContain('thanks for calling {businessName}. How can I help you?');
  expect(SIMULATION_PROMPT).toContain('never a bare opening on its own');
  // Elevator pitch (owner direction, 2026-12-06, later the same day —
  // supersedes the 2–3-sentence introduction): the business opening
  // is a full 45-second-to-one-minute pitch built only from the
  // business's own site-stated highlights.
  expect(SIMULATION_PROMPT).toContain('pitch {businessName} in a FULL ELEVATOR PITCH');
  expect(SIMULATION_PROMPT).toContain('THE HIGHLIGHTS THE BUSINESS\'S OWN SITE STATES');
  expect(SIMULATION_PROMPT).toContain('no fabricated years, review counts or ratings');
  // Publish #67 extension (Ron, 2026-11-15): in a single-session
  // demo the overview does not ride in the greeting's turn — it is a
  // separate beat delivered after the visitor has spoken. (The
  // persona-segment doorway entry is the one exception since
  // 2026-12-06: there the segment opening instruction carries the
  // introduction in the greeting turn — session-opening.ts owns it.)
  expect(SIMULATION_PROMPT).toContain('NEVER IN THE GREETING\'S TURN');
  expect(SIMULATION_PROMPT).not.toContain('immediately after the greeting, in the same turn');
  // Re-pinned 2026-12-06 (elevator-pitch pass): beat 6's name-ask
  // sentence is the Publish #82 replaceable unit — its exact wording
  // is load-bearing (presenterSimulationPrompt swaps it when a name
  // is seeded), so the marker follows the sentence, not vice versa.
  expect(SIMULATION_PROMPT).toContain("skip this ask entirely if the visitor's name is already known");
  expect(SIMULATION_PROMPT).toContain('anything specific you would like to find out about {businessName}?');
  // The old conflicting choreography is gone (audit C-4).
  expect(SIMULATION_PROMPT).not.toContain('at most 30 seconds, ask how you can help');
});

test('C6: transfer/booking honesty line is present, once-per-conversation per topic', () => {
  expect(SIMULATION_PROMPT).toContain('TRANSFERS AND BOOKINGS — THE HONESTY LINE');
  expect(SIMULATION_PROMPT).toContain('In your live setup I would make a warm transfer to the owner right here — in this demo I cannot complete the transfer');
  expect(SIMULATION_PROMPT).toContain('In your live setup that appointment would go straight into the real calendar');
  expect(SIMULATION_PROMPT).toContain('without repeating the disclaimer');
});

test('C7a: the step-out close runs its beats in order, incl. the Alex seam before next steps', () => {
  const beats = ['ANNOUNCE THE STEP-OUT', 'ASK FOR THEIR GENUINE REACTION', 'RECAP THIS DEMO', 'OPEN THE FLOOR', 'MEET ALEX', 'NEXT STEPS come last'];
  let last = -1;
  for (const beat of beats) {
    const idx = SIMULATION_PROMPT.indexOf(beat);
    expect(idx, beat).toBeGreaterThan(last);
    last = idx;
  }
  expect(SIMULATION_PROMPT).toContain('I am stepping out of simulation mode now. This is Aspen from AI Hidden Leads again.');
  expect(SIMULATION_PROMPT).toContain('did you like it?');
  expect(SIMULATION_PROMPT).toContain('helping you win more leads and close more business?');
  expect(SIMULATION_PROMPT).toContain('This is Alex — our onboarding engineer.');
  expect(SIMULATION_PROMPT).toContain('Alex — say hello.');
});

test('C7b: the sales policy defers to the single close (no double wrap-up)', () => {
  expect(DEMO_SALES_POLICY).toContain('the step-out and close follow the STEPPING OUT AND CLOSING sequence');
  expect(DEMO_SALES_POLICY).toContain('Do not run a second, separate close.');
  expect(DEMO_SALES_POLICY).not.toContain('give the visitor a brief report of what the demonstration produced');
});

test('C2: proxy opening — host-phase branch precedes the simulation branch; old no-pause order removed', () => {
  // The opening decision lives in _shared/session-opening.ts since the
  // avatar-swap Stage 1 build (the proxy delegates to openingText); the
  // branch ORDER this test pins is the priority order inside that module.
  const proxy = read('supabase/functions/gemini-live-proxy/index.ts') + read('supabase/functions/_shared/session-opening.ts');
  const hostBranch = proxy.indexOf('facts.verificationGate === true || facts.inviteArrival === true');
  const simBranch = proxy.indexOf('run the SIMULATION ENTRY sequence from your instructions');
  expect(hostBranch).toBeGreaterThan(-1);
  expect(simBranch).toBeGreaterThan(hostBranch);
  expect(proxy).toContain('openingText(');
  expect(proxy).toContain('a host phase comes first, and your instructions govern it');
  expect(proxy).not.toContain('in the same turn and without pausing for a reply');
  expect(proxy).not.toContain('30 to 60 second overview');
});

test('C3: GeminiConversation clears the visit-memory bucket on the pending→verified flip', () => {
  const convo = read('src/components/GeminiConversation.tsx');
  expect(convo).toContain("prevVerificationRef.current === 'pending' && verification === 'verified'");
  // Publish #63: the delete routes through visitMemoryDelete, which
  // clears the Map bucket AND its sessionStorage mirror.
  expect(convo).toContain("visitMemoryDelete(agentId || 'homepage')");
});

test('C5: on-screen unlock line sets up the new doorway', () => {
  expect(GATE_LINES.verified).toContain('I will step into simulation mode and become your business');
  expect(GATE_LINES.verified).toContain('treat me like a brand-new caller');
});

test('C9: phone demo doorway — announcement, pause, in-role greeting, bounded overview, reaction question', () => {
  expect(PHONE_DEMO_HOST_POLICY).toContain('ROLE SWITCH (the doorway — never flip roles unannounced)');
  expect(PHONE_DEMO_HOST_POLICY).toContain('now we are stepping into simulation mode');
  expect(PHONE_DEMO_HOST_POLICY).toContain('a slow count of 3 in silence');
  expect(PHONE_DEMO_HOST_POLICY).toContain("I'm Aspen — thanks for calling");
  expect(PHONE_DEMO_HOST_POLICY).toContain('20 to 30 second overview of the business built ONLY from the facts the caller stated');
  expect(PHONE_DEMO_HOST_POLICY).toContain('In your live setup I would make a warm transfer right here — in this demo I cannot complete the transfer');
  expect(PHONE_DEMO_HOST_POLICY).toContain('Ask for their genuine reaction first');
  expect(PHONE_DEMO_HOST_POLICY).toContain('did you like it?');
});
