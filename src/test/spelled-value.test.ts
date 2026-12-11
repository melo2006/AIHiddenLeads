// @vitest-environment node
// Spelled-value capture (2026-12-11) — Ron's live Meridian test
// (16:33 EST) and the EMD rehearsal before it.
//
// THE DEFECT, twice observed: a visitor spells a value letter by
// letter — "M-E-L-O" for his email — and what lands in the form is
// the MODEL's free assembly of those letters: "mello" (a doubled
// letter the visitor never said), his spoken correction ignored;
// in the EMD rehearsal the same improvisation landed on "Meld".
//
// THE FIX, pinned here:
//  - _shared/spelled-value.ts assembles a spelled email
//    DETERMINISTICALLY from the caller's own transcribed letter
//    tokens (the LAST complete spelled run wins, so a re-spelling
//    replaces the earlier attempt by construction), repairs a
//    spelled surname conservatively, and flags a domain one slip
//    from a major provider's as a QUESTION — never a silent fix,
//    never a silent keep.
//  - checkedContactFromCard refuses to save a near-miss domain
//    (NearMissDomainError) until the value has been flagged once
//    and re-confirmed exactly as shown (allowNearMissDomain).
//  - capture-gate's dictated-email detector tries the spelled
//    parse before the spoken-form reconstruction.
//  - the Live proxy wires all of it: the policy rides every
//    session prompt, the deterministic assembly OVERRIDES the
//    model's tool arguments at both capture tools (logged), and
//    a first-time near-miss Confirm re-presents the card instead
//    of saving.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SPELLED_VALUE_POLICY,
  applySpelledSurname,
  emailDomainNearMiss,
  parseSpelledEmail,
  visitorRestatedEmailAfter,
  NearMissDomainError,
} from '../../supabase/functions/_shared/spelled-value';
import {
  checkedContactFromCard,
  NearMissDomainError as NearMissFromFollowup,
} from '../../supabase/functions/_shared/visitor-followup';
import { detectDictatedEmail } from '../../supabase/functions/_shared/capture-gate';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

describe('parseSpelledEmail — deterministic assembly from spelled letters', () => {
  it('assembles M-E-L-O as "melo" — never the doubled "mello"', () => {
    expect(parseSpelledEmail('m e l o at gmail dot com')?.email).toBe('melo@gmail.com');
    expect(parseSpelledEmail('M-E-L-O at gmail dot com')?.email).toBe('melo@gmail.com');
    expect(parseSpelledEmail('m. e. l. o. at gmail dot com')?.email).toBe('melo@gmail.com');
  });

  it('a re-spelling REPLACES the earlier attempt entirely — the last complete run wins', () => {
    const text = 'my email is m e l l o at gmail dot com — no wait, it is m e l o at gmail dot com';
    expect(parseSpelledEmail(text)?.email).toBe('melo@gmail.com');
    // And the reverse order: the later (wrong) spelling is what stands
    // until the visitor corrects it — replacement, never merging.
    const merged = 'm e l o at gmail dot com, sorry, m e l l o at gmail dot com';
    expect(parseSpelledEmail(merged)?.email).toBe('mello@gmail.com');
  });

  it('carries digit tails, spoken as digits or as digit words', () => {
    expect(parseSpelledEmail('m e l o 4 0 0 0 at gmail dot com')?.email).toBe('melo4000@gmail.com');
    expect(parseSpelledEmail('m e l o four zero zero zero at gmail dot com')?.email).toBe('melo4000@gmail.com');
  });

  it('understands letter-name words (em / ee / el / oh)', () => {
    expect(parseSpelledEmail('em ee el oh at gmail dot com')?.email).toBe('melo@gmail.com');
    expect(parseSpelledEmail('em ee el oh at yahoo dot com')?.email).toBe('melo@yahoo.com');
  });

  it('prose-greed guard: the words before a spelling never join the address', () => {
    expect(parseSpelledEmail('my email is m e l o at gmail dot com')?.email).toBe('melo@gmail.com');
    expect(parseSpelledEmail('sure, my email is m e l o at gmail dot com and my phone is on the card')?.email)
      .toBe('melo@gmail.com');
  });

  it('whole-word dictation is NOT this parser\'s shape — it returns null', () => {
    expect(parseSpelledEmail('my email is melo at gmail dot com')).toBeNull();
    expect(parseSpelledEmail('melo@gmail.com')).toBeNull();
    expect(parseSpelledEmail('no email in this sentence at all')).toBeNull();
    expect(parseSpelledEmail('')).toBeNull();
  });

  it('a spelled domain side assembles too (letters after the "at")', () => {
    expect(parseSpelledEmail('m e l o at g m a i l dot com')?.email).toBe('melo@gmail.com');
  });

  it('a spelled near-miss domain is assembled verbatim — flagged later, never fixed here', () => {
    expect(parseSpelledEmail('m e l o at gmial dot com')?.email).toBe('melo@gmial.com');
  });

  it('sentence-boundary rule: prose after a typed domain never joins it (the live ".yes" corruption)', () => {
    // Convicted live (audio trap session a197e5a5, 2026-12-11): the
    // scan buffer held "…m e l l o.at gmail.com. Yes, that is right"
    // and the domain walk assembled "gmail.com.yes" — the override
    // then wrote that corruption into the session stamp. A sentence
    // period is not glued to the word that follows it; an address
    // dot is.
    expect(parseSpelledEmail('my email is m e l l o.at gmail.com. Yes, that is right, please note it down')?.email)
      .toBe('mello@gmail.com');
    expect(parseSpelledEmail('m e l o at gmail.com. Yes')?.email).toBe('melo@gmail.com');
    expect(parseSpelledEmail('m e l o at gmail dot com')?.email).toBe('melo@gmail.com');
  });
});

describe('visitorRestatedEmailAfter — the freshness rule for the override', () => {
  it('a whole-address restatement after the spelled run supersedes it', () => {
    const text = 'my email is m e l l o at gmail dot com. No, one L: melo@gmail.com';
    const spelled = parseSpelledEmail(text);
    expect(spelled?.email).toBe('mello@gmail.com');
    expect(visitorRestatedEmailAfter(text, spelled!.end)).toBe(true);
  });

  it('a restatement BEFORE the run (quoting an old address) does not supersede it', () => {
    const text = 'my old email was mello@gmail.com, my new one is m e l o at gmail dot com';
    const spelled = parseSpelledEmail(text);
    expect(spelled?.email).toBe('melo@gmail.com');
    expect(visitorRestatedEmailAfter(text, spelled!.end)).toBe(false);
  });

  it('no restatement at all — the spelled run stands', () => {
    const text = 'my email is m e l o at gmail dot com, please note it down';
    const spelled = parseSpelledEmail(text);
    expect(visitorRestatedEmailAfter(text, spelled!.end)).toBe(false);
    expect(visitorRestatedEmailAfter('', 0)).toBe(false);
  });
});

describe('applySpelledSurname — the conservative "Meld" repair', () => {
  it('repairs a surname the visitor spelled differently (Meld → Melo)', () => {
    expect(applySpelledSurname('Sara Meld', 'my last name is m e l o')).toBe('Sara Melo');
    expect(applySpelledSurname('Ronald Meld', 'm-e-l-o')).toBe('Ronald Melo');
  });

  it('does not fire on a length change or a different initial', () => {
    expect(applySpelledSurname('Sara Mel', 'm e l o')).toBe('Sara Mel');
    expect(applySpelledSurname('Sara Melos', 'm e l o')).toBe('Sara Melos');
    expect(applySpelledSurname('Sara Belo', 'm e l o')).toBe('Sara Belo');
  });

  it('leaves an already-correct name untouched', () => {
    expect(applySpelledSurname('Ron Melo', 'm e l o')).toBe('Ron Melo');
  });

  it('does not repair a surname the visitor later restated whole', () => {
    // The visitor spelled M-E-L-O, then corrected himself in whole
    // words — the whole-word statement is fresher than the run.
    expect(applySpelledSurname('Ron Mello', 'm e l o — no wait, it is Mello, Ron Mello')).toBe('Ron Mello');
  });

  it('ignores the letter run that belongs to a spelled email', () => {
    // The visitor spelled his EMAIL, not his name: the surname the
    // model heard stands, even when it differs from the local part.
    expect(applySpelledSurname('Ronald Mello', 'm e l o at gmail dot com')).toBe('Ronald Mello');
  });

  it('is a no-op without a spelled run of 3+ letters', () => {
    expect(applySpelledSurname('Sara Meld', 'no spelling here')).toBe('Sara Meld');
    expect(applySpelledSurname('', 'm e l o')).toBe('');
  });
});

describe('emailDomainNearMiss — asked as a question, never silently fixed', () => {
  it('flags one-slip domains of major providers', () => {
    expect(emailDomainNearMiss('melo@gmial.com')).toEqual({ domain: 'gmial.com', suggestion: 'gmail.com' });
    expect(emailDomainNearMiss('melo@gmal.com')).toEqual({ domain: 'gmal.com', suggestion: 'gmail.com' });
    expect(emailDomainNearMiss('melo@hotmial.com')?.suggestion).toBe('hotmail.com');
    expect(emailDomainNearMiss('melo@gmailcom')?.suggestion).toBe('gmail.com');
  });

  it('never flags an exact major domain', () => {
    expect(emailDomainNearMiss('melo@gmail.com')).toBeNull();
    expect(emailDomainNearMiss('melo@yahoo.com')).toBeNull();
    expect(emailDomainNearMiss('melo@outlook.com')).toBeNull();
  });

  it('never flags a real domain that merely sits near a giant (mail.com / inbox.com)', () => {
    expect(emailDomainNearMiss('melo@mail.com')).toBeNull();
    expect(emailDomainNearMiss('melo@inbox.com')).toBeNull();
  });

  it('never flags an ordinary business domain', () => {
    expect(emailDomainNearMiss('ron@aihiddenleads.com')).toBeNull();
    expect(emailDomainNearMiss('dave@suncoastmarine.com')).toBeNull();
    expect(emailDomainNearMiss('')).toBeNull();
  });
});

describe('checkedContactFromCard — the near-miss save gate', () => {
  it('refuses a first save of a near-miss domain with NearMissDomainError', () => {
    let caught: unknown;
    try {
      checkedContactFromCard({ name: 'Ron Melo', email: 'melo@gmial.com' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(NearMissDomainError);
    expect(caught).toBeInstanceOf(NearMissFromFollowup);
    expect((caught as NearMissDomainError).domain).toBe('gmial.com');
    expect((caught as NearMissDomainError).suggestion).toBe('gmail.com');
  });

  it('saves the SAME address as shown once it was flagged and re-confirmed (allowNearMissDomain)', () => {
    const saved = checkedContactFromCard(
      { name: 'Ron Melo', email: 'melo@gmial.com' },
      { allowNearMissDomain: true },
    );
    expect(saved.email).toBe('melo@gmial.com');
    expect(saved.name).toBe('Ron Melo');
  });

  it('saves ordinary and exact-major domains without the flag', () => {
    expect(checkedContactFromCard({ name: 'Ron Melo', email: 'melo@gmail.com' }).email).toBe('melo@gmail.com');
    expect(checkedContactFromCard({ name: 'Ron Melo', email: 'melo@mail.com' }).email).toBe('melo@mail.com');
    expect(checkedContactFromCard({ name: 'Ron Melo', email: 'ron@aihiddenleads.com' }).email).toBe('ron@aihiddenleads.com');
  });
});

describe('capture-gate — the dictated-email detector hears a spelling', () => {
  it('detects a spelled email the spoken-form pattern could never match', () => {
    expect(detectDictatedEmail('my email is m e l o at gmail dot com')).toBe('melo@gmail.com');
  });

  it('still detects typed and whole-word spoken forms', () => {
    expect(detectDictatedEmail('reach me at melo@gmail.com please')).toBe('melo@gmail.com');
    expect(detectDictatedEmail('it is melo at gmail dot com')).toBe('melo@gmail.com');
  });
});

describe('SPELLED_VALUE_POLICY — the standing orders', () => {
  it('makes the spelled sequence authoritative and verbatim', () => {
    expect(SPELLED_VALUE_POLICY).toContain('AUTHORITATIVE and VERBATIM');
    expect(SPELLED_VALUE_POLICY).toContain('never add a letter, never drop one, never double one');
    expect(SPELLED_VALUE_POLICY).toContain('M-E-L-O is "melo"');
  });

  it('orders replace-not-merge and the full re-read after a one-letter correction', () => {
    expect(SPELLED_VALUE_POLICY).toContain('the NEW spelling REPLACES the old one entirely');
    expect(SPELLED_VALUE_POLICY).toContain('read the FULL corrected address back letter by letter once');
  });

  it('orders the near-miss domain asked as a question', () => {
    expect(SPELLED_VALUE_POLICY).toContain('did you mean gmail?');
    expect(SPELLED_VALUE_POLICY).toContain('do not silently fix it and do not silently keep it');
  });
});

describe('gemini-live-proxy wiring — the deterministic layer actually overrides', () => {
  const proxy = read('supabase/functions/gemini-live-proxy/index.ts');

  it('appends the spelled-value policy to every session prompt', () => {
    expect(proxy).toContain('SPELLED_VALUE_POLICY');
    expect(proxy).toMatch(/\$\{SPELLED_VALUE_POLICY\}/);
  });

  it('keeps a session-long spelled scan buffer fed by caller transcriptions', () => {
    expect(proxy).toContain('let spelledScanText');
    expect(proxy).toContain('spelledScanText = (spelledScanText + sc.inputTranscription.text)');
  });

  it('overrides the model email at BOTH capture tools, with the evidence logged', () => {
    const overrides = proxy.match(/console\.info\('spelled email override'/g) ?? [];
    expect(overrides.length).toBe(2);
    expect(proxy).toContain("tool: call.name, from: heardEmail, to: spelledEmail.email");
    expect(proxy).toContain('parseSpelledEmail(spelledScanText)');
  });

  it('both override sites stand down when the visitor restated the address whole after the run', () => {
    const guards = proxy.match(/!visitorRestatedEmailAfter\(spelledScanText, (spelledEmail|recordSpelled)\.end\)/g) ?? [];
    expect(guards.length).toBe(2);
  });

  it('repairs spelled surnames at both capture tools, with the evidence logged', () => {
    const overrides = proxy.match(/'spelled surname override'/g) ?? [];
    expect(overrides.length).toBeGreaterThanOrEqual(2);
    expect(proxy).toContain('applySpelledSurname');
  });

  it('a first-time near-miss Confirm does NOT save — it flags once and re-presents the card on the email field', () => {
    expect(proxy).toContain('nearMissDomainFlagged');
    expect(proxy).toContain("console.info('domain near-miss flagged'");
    expect(proxy).toContain("checkField: 'email'");
    expect(proxy).toContain('domainCheck:true');
    // The re-confirm of the same address saves as shown.
    expect(proxy).toContain('allowNearMissDomain: !!cardNearMiss');
  });

  it('the presenter is told to ask the domain question on the card and on the record path', () => {
    expect(proxy).toContain('DOMAIN CHECK:');
    expect(proxy).toContain('did you mean');
  });
});
