// INSTALLED MODE (client demo routes, 2026-12-02 — Ron's direction):
// a /clients/:slug session must behave AS IF the assistant is already
// installed on the prospect's website as their receptionist. These
// tests pin the composition gemini-session builds for a client-route
// (clientDemo) authorization: the business's stored receptionist
// greeting + knowledge + guardrails, the shared receptionist
// material, and NONE of the sales-demo layer — no mock-up disclaimer,
// no partner pitch, no Sara/Alex choreography, no step-out close.
import { describe, expect, it } from 'vitest';
import {
  DEMO_NOT_TOUCHED_REASSURANCE,
  DEMO_SITE_COMFORT_LINE,
  DEMO_SITE_SARA_INTRO,
  DEMO_SITE_STAT_LINES,
  RECEPTIONIST_GREETING_TEMPLATE,
  SIMULATION_RECEPTIONIST_SEGMENT,
  businessDemoConfig,
  businessInstalledConfig,
  installedReceptionistPrompt,
  installedTransferRule,
  storedReceptionistGreeting,
} from '../../supabase/functions/_shared/voice-config';
import {
  LEAD_TRANSFER_TARGETS,
  resolveInstalledTransferTarget,
  transferTargetForLead,
  transferTargetFromAgentDraft,
} from '../../supabase/functions/_shared/language-offer';
import { transferDestination } from '../../supabase/functions/_shared/browser-handoff';

// The Pro Car lead's stored knowledge shape (CLIENT SETUP section,
// 2026-12-02) — the greeting line is quoted verbatim from the live
// lead row for 488bae46-10ef-48db-85b0-60fa0dd80449.
const PRO_CAR_GREETING =
  'Thanks for calling Pro Car Auto Body Shop — this is Aspen. We handle collision repair and insurance claims, and every paint job is backed by our lifetime warranty on paint and labor. How can I help you today?';
const PRO_CAR_KNOWLEDGE = [
  'Pro Car Auto Body Shop — collision repair in Pompano Beach, FL.',
  '=== CLIENT SETUP (configured by Ai Hidden Leads, 2026-12-02) ===',
  'Business: Pro Car Auto Body Shop — collision repair and auto body shop at 1705 N Dixie Hwy, Pompano Beach, FL 33060.',
  'Owner: Tiago. When a caller asks for the owner or asks to be transferred to a person, the transfer target is Tiago, the owner of Pro Car Auto Body Shop.',
  "Transfer number for the live setup: Tiago's cell, (561) 809-0887.",
  `Aspen's greeting when she answers for Pro Car Auto Body Shop: "${PRO_CAR_GREETING}"`,
  'GUARDRAILS — WHAT NOT TO SAY: Never quote a firm repair price or a firm completion date.',
].join('\n');

describe('storedReceptionistGreeting', () => {
  it('extracts the stored greeting from the CLIENT SETUP section', () => {
    expect(storedReceptionistGreeting(PRO_CAR_KNOWLEDGE)).toBe(PRO_CAR_GREETING);
  });

  it('returns empty when the knowledge states no greeting', () => {
    expect(storedReceptionistGreeting('A business with a plain scan and no setup section.')).toBe('');
    expect(storedReceptionistGreeting('')).toBe('');
  });
});

describe('installedReceptionistPrompt', () => {
  const prompt = installedReceptionistPrompt();

  it('rewrites the shared receptionist segment (needles landed)', () => {
    expect(prompt).not.toBe(SIMULATION_RECEPTIONIST_SEGMENT);
    expect(prompt).toContain('YOUR GREETING — YOUR FIRST LINE, SERVED TO YOU VERBATIM');
    expect(prompt).toContain('NO DEMO FRAMING, EVER');
  });

  it('keeps the receptionist material: intro, name ask, capture, transfer handling, goodbyes', () => {
    expect(prompt).toContain('THE COMPANY INTRODUCTION');
    expect(prompt).toContain('May I have your name, so I can greet you properly?');
    expect(prompt).toContain('CAPTURE THE CALLER');
    expect(prompt).toContain('GOODBYES — YOU CAN ALWAYS END THE CALL');
    expect(prompt).toContain('OUT-OF-AREA LEADS');
  });

  // Ron's live test, 2026-12-02 evening: the installed prompt still
  // carried the demo's transfer honesty line — "In your live setup I
  // would make a warm transfer… in this demo I cannot complete the
  // transfer" — plus the booking demonstration framing. An installed
  // receptionist never explains a setup: she attempts the transfer
  // in role and, if she cannot complete it, takes the caller's name,
  // callback number and details and says the named person (for a
  // towing need, the towing specialist) will call them back shortly.
  it('carries NO demo/setup framing anywhere (banned strings)', () => {
    for (const banned of [
      'live setup',
      'in this demo',
      'demonstration',
      'would go straight into the real calendar',
      'simulation',
    ]) {
      expect(prompt).not.toContain(banned);
    }
  });

  it('transfer fallback is purely in-role: callback details, no meta explanation', () => {
    expect(prompt).toContain('TRANSFERS AND BOOKINGS — HOW YOU HANDLE THEM');
    expect(prompt).toContain('best callback number');
    expect(prompt).toContain('will call them back shortly');
    expect(prompt).toContain('towing specialist');
    expect(prompt).not.toContain('HONESTY LINE');
    expect(prompt).not.toContain('I cannot complete the transfer');
  });

  it('keeps a record of the conversation instead of offering a transcript', () => {
    expect(prompt).toContain('The shop keeps a full record of this conversation');
    expect(prompt).toContain('never offer to send the caller a transcript or a copy of the conversation');
  });

  it('carries none of the demo-framing beats', () => {
    expect(prompt).not.toContain('BRING ASPEN BACK');
    expect(prompt).not.toContain('bring Aspen back');
    expect(prompt).not.toContain('the watching prospect');
    expect(prompt).not.toContain('AI host running a simulation');
    expect(prompt).not.toContain('THE IN-ROLE GREETING');
    expect(prompt).not.toContain('NO DISCLAIMER IN ROLE');
    expect(prompt).not.toContain('step-out machinery');
  });
});

describe('businessInstalledConfig', () => {
  const config = businessInstalledConfig(
    'Pro Car Auto Body Shop',
    PRO_CAR_KNOWLEDGE,
    { name: 'Aspen', voice: 'Kore' },
    storedReceptionistGreeting(PRO_CAR_KNOWLEDGE),
  );

  it('opens with the business stored receptionist greeting, no rotation', () => {
    expect(config.greeting).toBe(PRO_CAR_GREETING);
    expect(config.greetings).toEqual([]);
  });

  it('is NOT a simulation session and wires no real transfer dial', () => {
    expect(config.simulation).toBe(false);
    expect(config.transferPhone).toBe('');
  });

  it('carries the receptionist greeting and the business knowledge', () => {
    expect(config.systemPrompt).toContain(PRO_CAR_GREETING);
    expect(config.systemPrompt).toContain('INSTALLED ON THEIR WEBSITE');
    expect(config.sourceKnowledge).toContain('Never quote a firm repair price');
    expect(config.sourceKnowledge).toContain('transfer target is Tiago');
  });

  it('carries NONE of the sales-demo markers anywhere in the prompt', () => {
    const prompt = config.systemPrompt;
    expect(prompt).not.toContain(DEMO_NOT_TOUCHED_REASSURANCE);
    expect(prompt).not.toContain('mock-up layered over a copy of your site');
    expect(prompt).not.toContain('demo I built for');
    expect(prompt).not.toContain(DEMO_SITE_SARA_INTRO);
    expect(prompt).not.toContain('Can I transfer you to Sara now');
    expect(prompt).not.toContain(DEMO_SITE_COMFORT_LINE);
    for (const stat of DEMO_SITE_STAT_LINES) expect(prompt).not.toContain(stat);
    expect(prompt).not.toContain('stepping out of simulation mode');
    expect(prompt).not.toContain('This is Aspen from AI Hidden Leads again');
    expect(prompt).not.toContain('bring Aspen back');
    expect(prompt).not.toContain('AI Hidden Leads');
    expect(prompt).not.toContain('AI HIDDEN LEADS ITSELF');
  });

  it('keeps the whole stored config free of the demo opening/close text', () => {
    const stored = JSON.stringify(config);
    expect(stored).not.toContain('mock-up layered over a copy of your site');
    expect(stored).not.toContain('stepping out of simulation mode');
    expect(stored).not.toContain('Can I transfer you to Sara now');
  });

  it('the full stored systemPrompt is free of demo/setup framing too', () => {
    for (const banned of [
      'live setup',
      'in this demo',
      'demonstration',
      'would go straight into the real calendar',
      'simulation',
    ]) {
      expect(config.systemPrompt).not.toContain(banned);
    }
    expect(config.systemPrompt).toContain('will call them back shortly');
  });

  it('falls back to the plain receptionist greeting template', () => {
    const fallback = businessInstalledConfig('Example Biz', 'knowledge', { name: 'Aspen', voice: 'Kore' }, '');
    expect(fallback.greeting).toBe(RECEPTIONIST_GREETING_TEMPLATE);
    expect(fallback.simulation).toBe(false);
  });
});

// PER-LEAD TRANSFER TARGET (installed mode, 2026-12-02): Pro Car's
// client-demo route is Ron's own sales demo — he plays the shop's
// person in the meeting, so the server-side map points the demo
// transfer at Ron's own mobile. gemini-session resolves the target
// from the lead id it fetched (never a client-supplied number) and
// passes it into businessInstalledConfig; the config then carries
// the real number, the handoff gate accepts it, and the prompt
// gains the Talk-to-manager honesty rule. Every other lead composes
// exactly as before.
//
// GENERIC-NAME RULE (2026-12-03, Ron's direction): the map stores
// NO name for Pro Car — whoever answers that number (Ron in the
// demo, Tiago or office staff on a real install) is not Aspen's to
// name. A target's name is used only when one is stored; otherwise
// the prompt speaks generically ("a member of our team", or the
// role the conversation gives her — "our towing specialist").
describe('installed-mode per-lead transfer target', () => {
  const PRO_CAR_LEAD_ID = '488bae46-10ef-48db-85b0-60fa0dd80449';
  const ESSIG_LEAD_ID = '720da556-14df-44d6-83f8-f3e6b778176e';
  const target = transferTargetForLead(PRO_CAR_LEAD_ID);

  it('the map carries the demo target for Pro Car and nothing for other leads', () => {
    expect(LEAD_TRANSFER_TARGETS[PRO_CAR_LEAD_ID]).toEqual({
      transferPhone: '+19547706622',
    });
    expect(target).toEqual({ transferPhone: '+19547706622' });
    expect(target?.transferManagerName).toBeUndefined();
    expect(transferTargetForLead(ESSIG_LEAD_ID)).toBeNull();
    expect(transferTargetForLead(undefined)).toBeNull();
    expect(transferTargetForLead('')).toBeNull();
  });

  it('Pro Car installed config carries the number and NO name, and the handoff gate accepts it', () => {
    const withTarget = businessInstalledConfig(
      'Pro Car Auto Body Shop',
      PRO_CAR_KNOWLEDGE,
      { name: 'Aspen', voice: 'Kore' },
      storedReceptionistGreeting(PRO_CAR_KNOWLEDGE),
      target,
    );
    expect(withTarget.transferPhone).toBe('+19547706622');
    expect(withTarget.transferManagerName).toBe('');
    expect(transferDestination(withTarget)).toBe('+19547706622');
  });

  it('the honesty rule rides only with a number, and the callback fallback stays', () => {
    const withTarget = businessInstalledConfig(
      'Pro Car Auto Body Shop',
      PRO_CAR_KNOWLEDGE,
      { name: 'Aspen', voice: 'Kore' },
      storedReceptionistGreeting(PRO_CAR_KNOWLEDGE),
      target,
    );
    expect(withTarget.systemPrompt).toContain('LIVE TRANSFER — THE ON-SCREEN "TALK TO MANAGER" CONTROL');
    expect(withTarget.systemPrompt).toContain('Talk to manager');
    expect(withTarget.systemPrompt).toContain('never claim a transfer has succeeded');
    expect(withTarget.systemPrompt).toContain('until the widget itself confirms the connection');
    // Generic-name rule: no stored name → generic references only,
    // never a personal name for the transfer target.
    expect(withTarget.systemPrompt).toContain('never use or invent a personal name for the transfer target');
    expect(withTarget.systemPrompt).toContain('a member of our team');
    expect(withTarget.systemPrompt).toContain('our towing specialist');
    expect(withTarget.systemPrompt).toContain('a member of our team will call them back shortly');
    // Ron is never the transfer target. (The shared segment carries
    // "Ron's … test" author attributions — those are not naming.)
    expect(withTarget.systemPrompt).not.toContain('call to Ron');
    expect(withTarget.systemPrompt).not.toContain('Ron will call');
    expect(withTarget.systemPrompt).not.toContain('transfer you to Ron');
    // The callback fallback from the base transfers paragraph stays.
    expect(withTarget.systemPrompt).toContain('best callback number');
    expect(withTarget.systemPrompt).toContain('will call them back shortly');
    for (const banned of [
      'live setup',
      'in this demo',
      'demonstration',
      'would go straight into the real calendar',
      'simulation',
    ]) {
      expect(withTarget.systemPrompt).not.toContain(banned);
    }
    expect(installedReceptionistPrompt(target)).toContain(installedTransferRule());
    expect(installedReceptionistPrompt(target)).toBe(installedReceptionistPrompt({ transferPhone: '+19547706622' }));
    expect(installedReceptionistPrompt()).not.toContain('Talk to manager');
    expect(installedReceptionistPrompt(null)).toBe(installedReceptionistPrompt());
  });

  it('a target WITH a stored name keeps the named rule and stamps the name (unchanged)', () => {
    const named = { transferPhone: '+15551234567', transferManagerName: 'Tiago' };
    const withNamed = businessInstalledConfig(
      'Pro Car Auto Body Shop',
      PRO_CAR_KNOWLEDGE,
      { name: 'Aspen', voice: 'Kore' },
      storedReceptionistGreeting(PRO_CAR_KNOWLEDGE),
      named,
    );
    expect(withNamed.transferPhone).toBe('+15551234567');
    expect(withNamed.transferManagerName).toBe('Tiago');
    expect(withNamed.systemPrompt).toContain(installedTransferRule('Tiago'));
    expect(withNamed.systemPrompt).toContain('it places a live call to Tiago');
    expect(withNamed.systemPrompt).toContain('Tiago will call them back shortly');
    expect(withNamed.systemPrompt).not.toContain('never use or invent a personal name');
  });

  it("another lead's installed config has no number and an unchanged prompt", () => {
    const essig = businessInstalledConfig(
      'Essig Pools',
      'Essig Pools knowledge.',
      { name: 'Aspen', voice: 'Kore' },
      '',
      transferTargetForLead(ESSIG_LEAD_ID),
    );
    expect(essig.transferPhone).toBe('');
    expect(essig.transferManagerName).toBe('');
    expect(transferDestination(essig)).toBeNull();
    const plain = businessInstalledConfig('Essig Pools', 'Essig Pools knowledge.', { name: 'Aspen', voice: 'Kore' }, '');
    expect(essig.systemPrompt).toBe(plain.systemPrompt);
    expect(essig.systemPrompt).not.toContain('Talk to manager');
  });

  it('regular /demo composition gains neither the number nor the rule', () => {
    const demo = businessDemoConfig('Pro Car Auto Body Shop', PRO_CAR_KNOWLEDGE, { name: 'Aspen', voice: 'Kore' });
    expect(demo.transferPhone).toBe('');
    expect(demo.systemPrompt).not.toContain('LIVE TRANSFER — THE ON-SCREEN');
  });
});

describe('regular /demo composition is untouched', () => {
  it('businessDemoConfig still composes the simulation parent', () => {
    const demo = businessDemoConfig('Pro Car Auto Body Shop', PRO_CAR_KNOWLEDGE, { name: 'Aspen', voice: 'Kore' });
    expect(demo.simulation).toBe(true);
    expect(demo.systemPrompt).toContain('BRING ASPEN BACK');
    expect(demo.greetings.length).toBeGreaterThan(0);
  });

  it('the shared receptionist segment keeps its demo honesty line for /demo', () => {
    // The installed rewrites are needle replacements on the shared
    // segment — the segment itself, and every demo composition built
    // from it, must stay byte-identical.
    expect(SIMULATION_RECEPTIONIST_SEGMENT).toContain(
      'In your live setup I would make a warm transfer to the owner right here',
    );
    expect(SIMULATION_RECEPTIONIST_SEGMENT).toContain(
      'that appointment would go straight into the real calendar',
    );
    const demo = businessDemoConfig('Pro Car Auto Body Shop', PRO_CAR_KNOWLEDGE, { name: 'Aspen', voice: 'Kore' });
    expect(demo.systemPrompt).toContain('In your live setup I would make a warm transfer to the owner right here');
  });
});

// AGENT-DRAFT RESOLUTION (2026-12-03, Ron's direction): a lead
// linked to a demo agent (leads.demo_agent_id) takes its transfer
// target from THAT agent's draft — the business's own wizard/account
// Conversation settings (Tiago's cell + his name on the Pro Car demo
// agent) — and the per-lead map (Ron's number, no name) is only the
// fallback for a draft with no usable number. gemini-session fetches
// the draft server-side and resolves through
// resolveInstalledTransferTarget; these tests pin that resolution.
describe('installed-mode transfer target resolution (agent draft first, map fallback)', () => {
  const PRO_CAR_LEAD_ID = '488bae46-10ef-48db-85b0-60fa0dd80449';
  const ESSIG_LEAD_ID = '720da556-14df-44d6-83f8-f3e6b778176e';
  const TIAGO_DRAFT = { transferPhone: '+15618090887', transferManagerName: 'Tiago' };

  it("the linked agent's draft target (Tiago) beats the map entry (Ron)", () => {
    expect(transferTargetFromAgentDraft(TIAGO_DRAFT)).toEqual({
      transferPhone: '+15618090887',
      transferManagerName: 'Tiago',
    });
    expect(resolveInstalledTransferTarget(PRO_CAR_LEAD_ID, TIAGO_DRAFT)).toEqual({
      transferPhone: '+15618090887',
      transferManagerName: 'Tiago',
    });
  });

  it('an empty or invalid agent phone falls back to the map (+19547706622, no name)', () => {
    for (const draft of [
      { transferPhone: '', transferManagerName: 'Tiago' },
      { transferPhone: '   ' },
      { transferPhone: '561-809-0887', transferManagerName: 'Tiago' },
      { transferManagerName: 'Tiago' },
      {},
      null,
      undefined,
    ]) {
      const resolved = resolveInstalledTransferTarget(PRO_CAR_LEAD_ID, draft);
      expect(resolved).toEqual({ transferPhone: '+19547706622' });
      expect(resolved?.transferManagerName).toBeUndefined();
    }
  });

  it('an agent target without a stored name stays a generic-name target', () => {
    expect(transferTargetFromAgentDraft({ transferPhone: '+15618090887' })).toEqual({
      transferPhone: '+15618090887',
    });
    expect(transferTargetFromAgentDraft({ transferPhone: '+15618090887', transferManagerName: '  ' })).toEqual({
      transferPhone: '+15618090887',
    });
    expect(transferTargetFromAgentDraft(null)).toBeNull();
    expect(transferTargetFromAgentDraft('not a draft')).toBeNull();
    expect(transferTargetFromAgentDraft({ transferPhone: 15618090887 })).toBeNull();
  });

  it('a lead with an empty draft and no map entry resolves to null', () => {
    expect(resolveInstalledTransferTarget(ESSIG_LEAD_ID, {})).toBeNull();
    expect(resolveInstalledTransferTarget(ESSIG_LEAD_ID, { transferPhone: '' })).toBeNull();
    expect(resolveInstalledTransferTarget(ESSIG_LEAD_ID, null)).toBeNull();
    expect(resolveInstalledTransferTarget(undefined, null)).toBeNull();
  });

  it('the resolved agent target composes the named installed config the handoff gate accepts', () => {
    const resolved = resolveInstalledTransferTarget(PRO_CAR_LEAD_ID, TIAGO_DRAFT);
    const cfg = businessInstalledConfig(
      'Pro Car Auto Body Shop',
      PRO_CAR_KNOWLEDGE,
      { name: 'Aspen', voice: 'Kore' },
      storedReceptionistGreeting(PRO_CAR_KNOWLEDGE),
      resolved,
    );
    expect(cfg.transferPhone).toBe('+15618090887');
    expect(cfg.transferManagerName).toBe('Tiago');
    expect(transferDestination(cfg)).toBe('+15618090887');
    expect(cfg.systemPrompt).toContain(installedTransferRule('Tiago'));
    // And regular /demo composition is unchanged by the resolution.
    const demo = businessDemoConfig('Pro Car Auto Body Shop', PRO_CAR_KNOWLEDGE, { name: 'Aspen', voice: 'Kore' });
    expect(demo.transferPhone).toBe('');
    expect(demo.systemPrompt).not.toContain('LIVE TRANSFER — THE ON-SCREEN');
  });
});
