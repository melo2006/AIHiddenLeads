// @vitest-environment node
// CONTACT CHECK CARD (2026-12-11 — Ron's EMD rehearsal).
//
// THE FAILURE (session 7bcee1cd, EMD Serono demo, 2026-12-11
// 12:20 EST): Sara collected Ron's name and phone for a callback
// with NO capture machinery — in a client-demo session the
// platform card/record tools are not declared — so she improvised
// a verbal-only capture. Ron spelled his surname letter by letter
// TWICE; speech-to-text garbled it both times ("Meld", then
// "Melo"); the read-back loop churned through four rounds; and at
// the end NOTHING was saved: the session's capturedContact stamp
// was empty and no call_history row was written.
//
// THE FIX, pinned here:
//  - checkedContactFromCard: the check card's validator (name
//    required, email OR phone, a present email must be valid, no
//    platform consent tick — a callback is not the platform
//    follow-up);
//  - saveCheckedContact: the card's EXACT values land on the
//    call_history row (history-only — a client demo's lead row is
//    the BUSINESS's record and never takes visitor facts), with
//    the company on the metadata and the one-retry discipline;
//  - the captured-contact stamp carries the company end to end;
//  - the capture gate's remedy in non-platform sessions is the
//    card (captureGateCardDirective / ...RecordDirective), never
//    the record tool that does not exist there;
//  - the proxy declares request_contact_check OUTSIDE the
//    platformFollowup gate, dispatches it before that gate,
//    answers it at once (synthetic pending action, so the mic
//    stays live for voice corrections), and saves on Confirm
//    through the two functions above.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkedContactFromCard, CONTACT_CHECK_POLICY } from '../../supabase/functions/_shared/visitor-followup';
import { saveCheckedContact } from '../../supabase/functions/_shared/contact-save';
import { capturedContactBlock, capturedContactFromUnknown, mergeCapturedContact } from '../../supabase/functions/_shared/captured-contact';
import { captureGateCardDirective, captureGateCardRecordDirective } from '../../supabase/functions/_shared/capture-gate';

const read = (p: string) => readFileSync(path.join(process.cwd(), p), 'utf8');
const proxySource = read('supabase/functions/gemini-live-proxy/index.ts');

describe('checkedContactFromCard — the check card validator', () => {
  it('accepts a name + phone capture with no email (the callback case)', () => {
    expect(checkedContactFromCard({ name: 'Ronald Mello', phone: '954-770-6622' }))
      .toEqual({ name: 'Ronald Mello', email: '', phone: '954-770-6622', company: '', website: '' });
  });

  it('accepts a name + email capture with no phone', () => {
    expect(checkedContactFromCard({ name: 'Ronald Mello', email: 'Ron@Example.com' }))
      .toEqual({ name: 'Ronald Mello', email: 'ron@example.com', phone: '', company: '', website: '' });
  });

  it('carries the company through, trimmed', () => {
    expect(checkedContactFromCard({ name: 'Ronald Mello', phone: '954-770-6622', company: '  EMD Serono  ' }).company)
      .toBe('EMD Serono');
  });

  it('the website is optional and unpoliced beyond length (the strip is the check)', () => {
    expect(checkedContactFromCard({ name: 'Ronald Mello', phone: '954-770-6622' }).website).toBe('');
    expect(checkedContactFromCard({ name: 'Ronald Mello', phone: '954-770-6622', website: 'emdserono.com' }).website).toBe('emdserono.com');
    expect(() => checkedContactFromCard({ name: 'Ronald Mello', phone: '954-770-6622', website: 'x'.repeat(256) })).toThrow();
  });

  it('requires the name', () => {
    expect(() => checkedContactFromCard({ phone: '954-770-6622' })).toThrow();
    expect(() => checkedContactFromCard({ name: '   ', phone: '954-770-6622' })).toThrow();
  });

  it('requires an email or a phone', () => {
    expect(() => checkedContactFromCard({ name: 'Ronald Mello' })).toThrow();
  });

  it('rejects a present-but-invalid email (clearing it stays possible)', () => {
    expect(() => checkedContactFromCard({ name: 'Ronald Mello', email: 'ron at example', phone: '954-770-6622' })).toThrow();
    expect(checkedContactFromCard({ name: 'Ronald Mello', email: '', phone: '954-770-6622' }).email).toBe('');
  });

  it('rejects a malformed phone', () => {
    expect(() => checkedContactFromCard({ name: 'Ronald Mello', phone: 'call me!' })).toThrow();
  });

  it('carries the strip texting-consent tap through; absent stays absent', () => {
    expect(checkedContactFromCard({ name: 'Ronald Mello', phone: '954-770-6622', smsConsent: false }).smsConsent).toBe(false);
    expect(checkedContactFromCard({ name: 'Ronald Mello', phone: '954-770-6622', smsConsent: true }).smsConsent).toBe(true);
    expect('smsConsent' in checkedContactFromCard({ name: 'Ronald Mello', phone: '954-770-6622' })).toBe(false);
    expect('smsConsent' in checkedContactFromCard({ name: 'Ronald Mello', phone: '954-770-6622', smsConsent: 'yes' })).toBe(false);
  });
});

describe('saveCheckedContact — the card values are the save', () => {
  const input = {
    sessionId: 'sess-check-1',
    leadId: 'lead-emd',
    prospectId: null,
    businessName: 'EMD Serono',
    contact: { name: 'Ronald Mello', email: '', phone: '954-770-6622', company: 'EMD Serono', website: 'emdserono.com' },
  };

  it('writes the exact card values onto the call_history row, company on metadata', async () => {
    const rows: Record<string, unknown>[] = [];
    const saved = await saveCheckedContact({
      upsertHistory: async (row) => { rows.push(row); return { error: null }; },
    }, input);
    expect(saved.ok).toBe(true);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      retell_call_id: 'gemini_sess-check-1',
      lead_id: 'lead-emd',
      business_name: 'EMD Serono',
      caller_name: 'Ronald Mello',
      caller_email: '',
      caller_phone: '954-770-6622',
    });
    expect(rows[0].metadata).toMatchObject({ contact_check: true, company: 'EMD Serono', website: 'emdserono.com', session_id: 'sess-check-1' });
  });

  it('records a verbal consent source distinctly from the strip tap', async () => {
    const rows: Record<string, unknown>[] = [];
    const saved = await saveCheckedContact({
      upsertHistory: async (row) => { rows.push(row); return { error: null }; },
    }, { ...input, contact: { ...input.contact, smsConsent: false }, consentSource: 'verbal' });
    expect(saved.ok).toBe(true);
    expect(rows[0].metadata).toMatchObject({ sms_consent: false, sms_consent_source: 'verbal' });
  });

  it('records the strip texting-consent tap on the saved row metadata', async () => {
    const rows: Record<string, unknown>[] = [];
    const saved = await saveCheckedContact({
      upsertHistory: async (row) => { rows.push(row); return { error: null }; },
    }, { ...input, contact: { ...input.contact, smsConsent: true } });
    expect(saved.ok).toBe(true);
    expect(rows[0].metadata).toMatchObject({ sms_consent: true, sms_consent_source: 'strip_checkbox' });
  });

  it('retries the history write once before failing', async () => {
    let calls = 0;
    const saved = await saveCheckedContact({
      upsertHistory: async () => { calls += 1; return { error: calls === 1 ? new Error('blip') : null }; },
    }, input);
    expect(saved.ok).toBe(true);
    expect(calls).toBe(2);
    if (saved.ok) expect(saved.attempts.history).toBe(2);
  });

  it('reports failure after the retry, stage history', async () => {
    const saved = await saveCheckedContact({
      upsertHistory: async () => ({ error: new Error('down') }),
    }, input);
    expect(saved).toEqual({ ok: false, stage: 'history', attempts: { history: 2 } });
  });
});

describe('captured-contact stamp — company end to end', () => {
  it('merges, round-trips and renders the company', () => {
    const merged = mergeCapturedContact(null, { name: 'Ronald Mello', phone: '954-770-6622', company: 'EMD Serono' });
    expect(merged.company).toBe('EMD Serono');
    const later = mergeCapturedContact(merged, { email: 'ron@example.com' });
    expect(later.company).toBe('EMD Serono');
    const roundTripped = capturedContactFromUnknown(JSON.parse(JSON.stringify(later)));
    expect(roundTripped?.company).toBe('EMD Serono');
    expect(capturedContactBlock(roundTripped)).toContain('Company: EMD Serono.');
  });

  it('a stamp without a company stays company-free', () => {
    const merged = mergeCapturedContact(null, { name: 'Ronald Mello' });
    expect('company' in merged).toBe(false);
    expect(capturedContactBlock(merged)).not.toContain('Company:');
  });

  it('merges, round-trips and renders the website', () => {
    const merged = mergeCapturedContact(null, { name: 'Ronald Mello', phone: '954-770-6622', website: 'emdserono.com' });
    expect(merged.website).toBe('emdserono.com');
    const roundTripped = capturedContactFromUnknown(JSON.parse(JSON.stringify(merged)));
    expect(roundTripped?.website).toBe('emdserono.com');
    expect(capturedContactBlock(roundTripped)).toContain('Website: emdserono.com.');
  });
});

describe('capture gate — the card remedy for non-platform sessions', () => {
  const facts = { email: '', phone: '9547706622' };

  it('the full directive orders the check card, not the record tool', () => {
    const text = captureGateCardDirective(facts);
    expect(text).toContain('request_contact_check');
    expect(text).not.toContain('record_captured_contact');
    expect(text).toContain('9547706622');
    expect(text).toContain('Tap anything that\'s wrong and fix it, then tap Yes, it\'s correct');
    expect(text).toContain('spell the EMAIL back letter by letter ONCE');
  });

  it('the record directive orders the check card', () => {
    const text = captureGateCardRecordDirective(facts);
    expect(text).toContain('request_contact_check');
    expect(text).not.toContain('record_captured_contact');
  });
});

describe('CONTACT_CHECK_POLICY — the card is the source of truth', () => {
  it('orders the card and forbids the spelling loop for in-role capture', () => {
    expect(CONTACT_CHECK_POLICY).toContain('request_contact_check');
    expect(CONTACT_CHECK_POLICY).toContain('card is the source of truth');
    expect(CONTACT_CHECK_POLICY).toContain('Do NOT spell the name back letter by letter');
    expect(CONTACT_CHECK_POLICY).toContain('as you see there, is this correct');
    expect(CONTACT_CHECK_POLICY).toContain('Nothing is saved until the visitor taps "Yes, it\'s correct"');
    // Placement spec (2026-12-11): the strip fills live, the email
    // is the one spelled field, the texting question lives in the
    // strip, and a never-touched strip leaves the details
    // unconfirmed while she proceeds.
    expect(CONTACT_CHECK_POLICY).toContain('FILL THE STRIP LIVE');
    expect(CONTACT_CHECK_POLICY).toContain('spell it back letter by letter ONCE');
    expect(CONTACT_CHECK_POLICY).toContain('THE TEXTING CONSENT LIVES IN THE STRIP');
    expect(CONTACT_CHECK_POLICY).toContain('always starting UNCHECKED');
    expect(CONTACT_CHECK_POLICY).toContain('they stay unconfirmed and are NOT saved');
    expect(CONTACT_CHECK_POLICY).toContain('checkField naming the field you are least sure about');
  });
});

describe('proxy wiring — request_contact_check', () => {
  it('declares the tool OUTSIDE the platformFollowup gate', () => {
    const declaration = proxySource.indexOf("name:'request_contact_check'");
    const platformGate = proxySource.indexOf('...(config.platformFollowup && !preview');
    expect(declaration).toBeGreaterThan(-1);
    expect(platformGate).toBeGreaterThan(-1);
    expect(declaration).toBeLessThan(platformGate);
  });

  it('dispatches the tool BEFORE the platformFollowup gate, as a synthetic (mic-live) card', () => {
    const dispatch = proxySource.indexOf("call.name === 'request_contact_check'");
    const gate = proxySource.indexOf("!config.platformFollowup || preview");
    expect(dispatch).toBeGreaterThan(-1);
    expect(gate).toBeGreaterThan(-1);
    expect(dispatch).toBeLessThan(gate);
    expect(proxySource).toContain("pendingActions.set(call.id,{call:{id:call.id,name:call.name},synthetic:true})");
    // A repeat call while the card is up updates the SAME card.
    expect(proxySource).toContain("entry.call.name === 'request_contact_check'");
    expect(proxySource).toContain('updated:true');
  });

  it('saves on Confirm through the card validator + history-only save', () => {
    // 2026-12-11: the Confirm save passes the near-miss re-confirmation
    // flag (a domain flagged once saves as shown on the second Confirm —
    // see spelled-value.test.ts); the validator call is the same one.
    expect(proxySource).toContain('checkedContactFromCard(msg.contact, { allowNearMissDomain: !!cardNearMiss })');
    expect(proxySource).toContain('saveCheckedContact(');
    expect(proxySource).toContain('confirmedOnScreen:true');
  });

  it('carries the website field and the consent resolution (source recorded)', () => {
    expect(proxySource).toContain("website:{type:'STRING'");
    expect(proxySource).toContain('heardWebsite');
    expect(proxySource).toContain("payloadVerbal ? 'verbal' as const : 'strip_checkbox' as const");
    expect(proxySource).toContain('effectiveConsent');
  });

  it('a spoken texting answer re-sends the strip so the box ticks visibly', () => {
    expect(proxySource).toContain('smsConsentVerbal:spokenAnswer');
    expect(proxySource).toContain('const smsConsentVerbal = typeof capturedContact?.smsConsent');
  });

  it('appends the check policy to the composed prompt for non-preview sessions', () => {
    expect(proxySource).toContain('CONTACT_CHECK_POLICY');
    expect(proxySource).toContain("preview ? '' : `\\n${CONTACT_CHECK_POLICY}`");
  });

  it('routes the capture gate to the card directives outside platform sessions', () => {
    expect(proxySource).toContain('captureGateCardDirective(gateDecision.facts)');
    expect(proxySource).toContain('captureGateCardRecordDirective(gateDecision.facts)');
  });
});
