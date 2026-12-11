// @vitest-environment node
// Fix 3 (Batch 1, 2026-11-12) — voice-asked manager transfer.
//
// The model previously had NO transfer tool: a visitor asking Aspen
// for a manager got words, never the dial. The proxy now declares
// request_manager_transfer under its OWN gate (a valid saved transfer
// destination + not a preview — the same sessions gemini-session
// issues a handoff capability for), dispatched BEFORE the
// platformFollowup rejection so tenant/homepage transfer sessions
// without platform follow-up still work. The announcement wording is
// the pure helper pinned here; the proxy wiring is source-pinned.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MANAGER_HANDOFF_DELAY_MS,
  MANAGER_TRANSFER_POLICY,
  managerTransferAnnouncement,
  transferRequestCorroborated,
} from '../../supabase/functions/_shared/manager-transfer';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
const occurrences = (haystack: string, needle: string) => haystack.split(needle).length - 1;

describe('managerTransferAnnouncement — platform sales title rule (Ron, 2026-11-16)', () => {
  it('a platform sales session names the TITLE, never the stamped personal name', () => {
    const text = managerTransferAnnouncement({ homepageSales: true, transferManagerName: 'Ron', businessName: 'AI Hidden Leads' });
    expect(text).toContain('our sales director');
    expect(text).not.toContain('Ron');
  });

  it('the Portuguese platform announcement uses diretor de vendas', () => {
    const text = managerTransferAnnouncement({ homepageSales: true, transferManagerName: 'Ron', businessName: 'AI Hidden Leads' }, 'Portuguese');
    expect(text).toContain('nosso diretor de vendas');
    expect(text).not.toContain('Ron');
    expect(text).not.toContain("I'll transfer you");
  });

  it('the Spanish platform announcement uses director de ventas', () => {
    const text = managerTransferAnnouncement({ homepageSales: true, businessName: 'AI Hidden Leads' }, 'Spanish');
    expect(text).toContain('nuestro director de ventas');
  });

  it('an explicit transferRole still wins on a platform session', () => {
    const text = managerTransferAnnouncement({ homepageSales: true, transferRole: 'the owner', transferManagerName: 'Ron', businessName: 'AI Hidden Leads' });
    expect(text).toContain('the owner');
  });

  it('a tenant session keeps the named-manager path (rule is platform-scoped)', () => {
    const text = managerTransferAnnouncement({ transferManagerName: 'Sarah Chen', businessName: 'Bright Realty' });
    expect(text).toContain('Sarah Chen');
  });

  it('the proxy passes the live conversation language to the announcement', () => {
    const proxy = read('supabase/functions/gemini-live-proxy/index.ts');
    expect(proxy).toContain('managerTransferAnnouncement(config, conversationLanguage)');
  });
});

describe('managerTransferAnnouncement — the wording matrix', () => {
  it('transferRole wins over realtor, name and business defaults', () => {
    expect(managerTransferAnnouncement({ transferRole: 'the owner', realtorLanding: true, transferManagerName: 'Sarah Chen', businessName: 'Bright Realty' }))
      .toBe("I'll transfer you to the owner from Bright Realty now. I'll stay right here until you're through — then I'll step away, and you can talk to the owner directly.");
  });

  it('transferRole without a business name', () => {
    expect(managerTransferAnnouncement({ transferRole: 'a sales director' }))
      .toBe("I'll transfer you to a sales director now. I'll stay right here until you're through — then I'll step away, and you can talk to a sales director directly.");
  });

  it('a blank or non-string transferRole falls through', () => {
    expect(managerTransferAnnouncement({ transferRole: '   ', realtorLanding: true, businessName: 'Bright Realty' }))
      .toBe("I'll transfer you to a realtor from Bright Realty now. I'll stay right here until you're through — then I'll step away, and you can talk to a realtor directly.");
    expect(managerTransferAnnouncement({ transferRole: 42 }))
      .toBe("I'll transfer you to the manager now. I'll stay right here until you're through — then I'll step away, and you can talk to the manager directly.");
  });

  it('realtor landing transfers to a realtor, with and without the business name', () => {
    expect(managerTransferAnnouncement({ realtorLanding: true, businessName: 'Bright Realty' }))
      .toBe("I'll transfer you to a realtor from Bright Realty now. I'll stay right here until you're through — then I'll step away, and you can talk to a realtor directly.");
    expect(managerTransferAnnouncement({ realtorLanding: true }))
      .toBe("I'll transfer you to a realtor now. I'll stay right here until you're through — then I'll step away, and you can talk to a realtor directly.");
  });

  it('a real manager name is the person, with and without the business name', () => {
    expect(managerTransferAnnouncement({ transferManagerName: 'Sarah Chen', businessName: 'Bright Realty' }))
      .toBe("I'll transfer you to Sarah Chen from Bright Realty now. I'll stay right here until you're through — then I'll step away, and you can talk to Sarah Chen directly.");
    expect(managerTransferAnnouncement({ transferManagerName: 'Sarah Chen' }))
      .toBe("I'll transfer you to Sarah Chen now. I'll stay right here until you're through — then I'll step away, and you can talk to Sarah Chen directly.");
  });

  it("the placeholder 'the manager' is not treated as a person's name", () => {
    expect(managerTransferAnnouncement({ transferManagerName: 'the manager', businessName: 'Acme' }))
      .toBe("I'll transfer you to the manager from Acme now. I'll stay right here until you're through — then I'll step away, and you can talk to the manager directly.");
  });

  it('empty config and non-string fields fall back to the plain manager line', () => {
    expect(managerTransferAnnouncement({})).toBe("I'll transfer you to the manager now. I'll stay right here until you're through — then I'll step away, and you can talk to the manager directly.");
    expect(managerTransferAnnouncement({ transferManagerName: '', businessName: '' }))
      .toBe("I'll transfer you to the manager now. I'll stay right here until you're through — then I'll step away, and you can talk to the manager directly.");
    expect(managerTransferAnnouncement({ transferManagerName: 42, businessName: 7 }))
      .toBe("I'll transfer you to the manager now. I'll stay right here until you're through — then I'll step away, and you can talk to the manager directly.");
  });

  it('the announcement is one line: transfer sentence + stay-until-connected sentence', () => {
    // Handoff improvement batch (2026-11-12): Ron's stay-until-
    // connected wording rides as the announcement's second sentence;
    // the shape pinned before (a bare one-sentence line ending in
    // 'now.') was Batch 1's and is superseded by that design.
    for (const config of [{}, { realtorLanding: true, businessName: 'Bright Realty' }, { transferManagerName: 'Sarah Chen', businessName: 'Bright Realty' }]) {
      const line = managerTransferAnnouncement(config);
      expect(line).not.toContain('\n');
      expect(line).toContain(' now. ');
      expect(line).toContain("I'll stay right here until you're through");
      expect(line).toContain('step away');
      expect(line.endsWith('directly.')).toBe(true);
    }
  });
});

describe('the transfer policy + timing constants', () => {
  it('the handoff starts 4s after the tool answer, so the spoken line lands first', () => {
    expect(MANAGER_HANDOFF_DELAY_MS).toBe(4000);
  });

  it('the policy orders the tool call, forbids premature claims, and names the button fallback', () => {
    expect(MANAGER_TRANSFER_POLICY).toContain('call request_manager_transfer');
    expect(MANAGER_TRANSFER_POLICY).toContain('manager, the owner, or a real person');
    expect(MANAGER_TRANSFER_POLICY).toContain('Never claim the transfer has happened');
    expect(MANAGER_TRANSFER_POLICY).toContain('on-screen Manager button');
    expect(MANAGER_TRANSFER_POLICY).toContain('stay right here until they are through');
  });

  it('Publish #63: a transfer request outranks every farewell and is never answered with a goodbye', () => {
    expect(MANAGER_TRANSFER_POLICY).toContain('A TRANSFER REQUEST OUTRANKS EVERY FAREWELL');
    expect(MANAGER_TRANSFER_POLICY).toContain('never answered with a closing line, a goodbye');
    expect(MANAGER_TRANSFER_POLICY).toContain('the transfer wins and is handled first');
  });

  it('hardening (2026-11-14): an explicit ask is a direct order, refusal is forbidden while the tool exists, bundled asks go transfer-first', () => {
    // Session 19b82691: the tool was available, yet a bundled
    // "transfer me or book me" ask got only a /book deflection.
    expect(MANAGER_TRANSFER_POLICY).toContain('a direct instruction, not a preference to discuss');
    expect(MANAGER_TRANSFER_POLICY).toContain('you MUST call it before offering anything else');
    expect(MANAGER_TRANSFER_POLICY).toContain('never say you cannot transfer, cannot connect them, or that no manager is available');
    expect(MANAGER_TRANSFER_POLICY).toContain('never substitute a booking, a callback or a web page for the transfer they asked for');
    expect(MANAGER_TRANSFER_POLICY).toContain('handle the transfer FIRST');
    expect(MANAGER_TRANSFER_POLICY).toContain('only then address the other request');
  });
});

describe('proxy wiring — declaration, gate and dispatch', () => {
  const src = read('supabase/functions/gemini-live-proxy/index.ts');

  it('availability is the handoff-capability gate, computed from transferDestination', () => {
    expect(src).toContain("import { transferDestination } from '../_shared/browser-handoff.ts'");
    expect(src).toContain('const managerTransferAvailable = transferDestination(config) !== null && !preview && config.sharedDemo !== true');
  });

  it('the tool is declared in its OWN gate, before the platformFollowup declarations', () => {
    expect(src).toContain("...(managerTransferAvailable ? [");
    expect(src).toContain("{name:'request_manager_transfer'");
    expect(src.indexOf("{name:'request_manager_transfer'")).toBeLessThan(src.indexOf("{name:'request_conversation_copy'"));
  });

  it('dispatch runs BEFORE the platformFollowup rejection branch, which stays intact', () => {
    const dispatch = src.indexOf("call.name === 'request_manager_transfer'");
    const gate = src.indexOf("!config.platformFollowup || preview");
    expect(dispatch).toBeGreaterThan(-1);
    expect(gate).toBeGreaterThan(dispatch);
    expect(src).toContain("respond({error:'Action unavailable.'})");
  });

  it('the tool answer carries transferring + the announcement + the say-it-once instruction', () => {
    expect(src).toContain('respond({transferring:true,announcement,instruction:');
    expect(src).toContain('Say the announcement exactly once, word for word');
    expect(src).toContain('managerTransferAnnouncement(config, conversationLanguage)');
  });

  it('repeats are guarded once per session and never re-schedule the handoff', () => {
    expect(src).toContain('let managerTransferRequested = false');
    expect(src).toContain('alreadyRequested:true');
    expect(occurrences(src, 'managerTransferRequested = true')).toBe(1);
  });

  it('the client is told to start the handoff after the delay, guarded on the session being open', () => {
    expect(src).toContain("clientSocket.send(JSON.stringify({type:'start_handoff'}))");
    expect(src).toContain('MANAGER_HANDOFF_DELAY_MS');
    expect(src).toContain('if (!closed && clientSocket.readyState === WebSocket.OPEN) clientSocket.send');
  });

  it('the setup instruction block is appended ONLY when the tool is available', () => {
    expect(src).toContain("const managerTransferBlock = managerTransferAvailable ? `\\n${MANAGER_TRANSFER_POLICY}` : ''");
    // Handoff improvement batch: the overage pin appends immediately
    // after the transfer block (its own homepageSales-only gate is
    // pinned in overage-facts.test.ts); the transfer block's position
    // at the very end of the system instruction is unchanged.
    expect(src).toContain('${managerTransferBlock}${overageBlock}` }] }');
  });

  it('closeAll clears the scheduled handoff start', () => {
    expect(src).toContain('clearTimeout(handoffStartTimer); cancelFarewellEnd()');
  });
});

describe('transferRequestCorroborated — the booking-intent refusal (homepage forensics, 2026-12-11)', () => {
  // Session 1632a212: Ron asked "Can you make an appointment for me?
  // I need to speak to somebody there." — an appointment ask bundled
  // with "speak to somebody" — and was transferred to his own phone
  // without ever asking for a transfer. The somebody was the person
  // the appointment is WITH. The dispatch now corroborates the
  // model's transfer claim against the visitor's own words, exactly
  // like the end_conversation gate.
  it("Ron's exact ask is NOT a transfer demand — it is a booking", () => {
    expect(transferRequestCorroborated('Can you make an appointment for me? I need to speak to somebody there.')).toBe(false);
    expect(transferRequestCorroborated('I want to talk to somebody that can call me back')).toBe(false);
    expect(transferRequestCorroborated('Have someone call me back')).toBe(false);
    expect(transferRequestCorroborated('Schedule a call with your manager for tomorrow')).toBe(false);
  });

  it('callback asks in PT / ES are not transfer demands either', () => {
    expect(transferRequestCorroborated('Pode me ligar de volta?')).toBe(false);
    expect(transferRequestCorroborated('Quero que me liguem de volta amanhã')).toBe(false);
  });

  it('explicit transfer demands still corroborate — the 2026-11-14 hardening is untouched', () => {
    expect(transferRequestCorroborated('Transfer me to a manager')).toBe(true);
    expect(transferRequestCorroborated('transfer me or book me')).toBe(true);
    expect(transferRequestCorroborated('Please connect me to the owner')).toBe(true);
    expect(transferRequestCorroborated('Put me through to a real person')).toBe(true);
  });

  it('a standalone person ask with no appointment attached still corroborates', () => {
    expect(transferRequestCorroborated('I need to speak to somebody there')).toBe(true);
    expect(transferRequestCorroborated('Let me speak to a manager')).toBe(true);
    expect(transferRequestCorroborated('')).toBe(true);
  });

  it('the policy carries the appointment carve-out', () => {
    expect(MANAGER_TRANSFER_POLICY).toContain('THE APPOINTMENT CARVE-OUT');
    expect(MANAGER_TRANSFER_POLICY).toContain('is a BOOKING request, not a transfer demand');
  });

  it('the proxy refuses an uncorroborated transfer and routes to booking', () => {
    const proxy = read('supabase/functions/gemini-live-proxy/index.ts');
    expect(proxy).toContain('transferRequestCorroborated(lastCompletedCallerUtterance)');
    expect(proxy).toContain('manager_transfer_refused_booking_intent');
  });
});
