// @vitest-environment node
// HOMEPAGE FORENSICS (2026-12-11) — Ron's homepage session
// 1632a212-1f76-4e65-b4b1-66951ff3f9e6 (18:28–18:32 UTC).
//
// Three gate failures in one session, all replayed here with his
// actual words:
//  1. His booking asks ("Can you make an appointment for me?" /
//     "Can we make an appointment right now for tomorrow?") matched
//     NO intent pattern — no book/schedule verb, no clock time — so
//     the gate never armed, and her turn-8 self-serve deflection
//     ("I can't book the appointment directly right now, but you can
//     choose a time that works for you at aihiddenleads.com/book")
//     passed unguarded. The session HELD the booking tools.
//  2. Post-transfer the gate was blocked for the rest of the session
//     (proxy-side: the once-per-session transfer flag never reset —
//     pinned in the proxy source below).
//  3. After the real check landed and she offered Monday 8 AM, his
//     counter-pick "Let's try at 9:00" met a FRESH GREETING
//     ("Hi, I'm Aspen, your AI receptionist… what's your name?") —
//     one provider session throughout, no re-dial in the journal.
//     No gate branch watched that boundary: branch 2 needs an
//     acceptance word, 2b's debt was consumed by the offer, branch 3
//     stands down once the calendar was checked.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  bookingGateTurnDecision,
  detectBookingIntent,
  detectNameReask,
  detectRegreet,
  detectSelfServeDeflection,
  detectSlotEngagement,
  freshBookingGateState,
  pickDirective,
  type BookingGateState,
} from '../../supabase/functions/_shared/booking-gate';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

const base = {
  modelTurnText: '',
  visitorUtterance: '',
  calendarChecked: false,
  offerPending: false,
  offerFresh: false,
  bookingCompleted: false,
  contactHeld: false,
  cardPresented: false,
  blocked: false,
};

const run = (state: BookingGateState, over: Partial<typeof base>) =>
  bookingGateTurnDecision({ state, ...base, ...over });

const RON_APPOINTMENT_ASK = 'Can you make an appointment for me? I need to speak to somebody there.';
const RON_TOMORROW_ASK = 'Can I appointment for tomorrow? Can we make an appointment right now for tomorrow?';
const ASPEN_DEFLECTION = "I can't book the appointment directly right now, but you can choose a time that works for you at aihiddenleads.com/book.";
const ASPEN_MONDAY_OFFER = 'The next available time is Monday morning, December 14th at 8 AM Eastern. Would that work for you?';
const RON_PICK = "Let's try at 9:00";
const ASPEN_REGREET = "Hi, I'm Aspen, your AI receptionist. What's your name?";

describe('detectBookingIntent — the make-an-appointment shapes (forensics gap 1)', () => {
  it("arms on Ron's exact asks", () => {
    expect(detectBookingIntent(RON_APPOINTMENT_ASK)).toBe(true);
    expect(detectBookingIntent(RON_TOMORROW_ASK)).toBe(true);
    expect(detectBookingIntent('Can I make an appointment for tomorrow?')).toBe(true);
    expect(detectBookingIntent('I need an appointment')).toBe(true);
  });

  it('does not arm on statements about an existing appointment', () => {
    expect(detectBookingIntent('I have an appointment tomorrow')).toBe(false);
    expect(detectBookingIntent('My appointment is at 3')).toBe(false);
    expect(detectBookingIntent('How much does it cost?')).toBe(false);
  });
});

describe('detectSelfServeDeflection — the /book refusal', () => {
  it("catches Aspen's exact turn-8 line", () => {
    expect(detectSelfServeDeflection(ASPEN_DEFLECTION)).toBe(true);
  });

  it('does not fire on honest booking talk', () => {
    expect(detectSelfServeDeflection('Let me check the calendar for you.')).toBe(false);
    expect(detectSelfServeDeflection('I can book that for you right now — let me check the calendar.')).toBe(false);
    expect(detectSelfServeDeflection('')).toBe(false);
  });
});

describe('the deflection boundary — an armed thread meets the refusal (forensics gap 1)', () => {
  it('fires the intent order AT the refusal boundary, no drift wait', () => {
    const r = run(freshBookingGateState(), {
      visitorUtterance: RON_TOMORROW_ASK,
      modelTurnText: ASPEN_DEFLECTION,
      calendarChecked: false,
    });
    expect(r.inject).toBe('intent');
    expect(r.state.intentArmed).toBe(true);
  });

  it('stands down once a real check has run (the fallback is honest only after an attempt — the gate judges drift instead)', () => {
    const r = run(freshBookingGateState(), {
      visitorUtterance: RON_TOMORROW_ASK,
      modelTurnText: 'Let me check the calendar for you.',
      calendarChecked: false,
    });
    // The arming boundary itself fires the ordinary intent order —
    // what matters is the NEXT, checked boundary does not treat a
    // later page mention as the un-checked deflection.
    expect(r.inject).toBe('intent');
    const r2 = run(r.state, {
      visitorUtterance: '',
      modelTurnText: ASPEN_DEFLECTION,
      calendarChecked: true,
    });
    expect(r2.inject).toBe(null);
  });
});

describe('detectRegreet / detectNameReask / detectSlotEngagement — the pick boundary detectors', () => {
  it("catches Aspen's exact re-greet", () => {
    expect(detectRegreet(ASPEN_REGREET)).toBe(true);
    expect(detectNameReask(ASPEN_REGREET)).toBe(true);
  });

  it('does not flag ordinary mid-conversation turns', () => {
    expect(detectRegreet(ASPEN_MONDAY_OFFER)).toBe(false);
    expect(detectRegreet('Of course — let me check 9:00 for you.')).toBe(false);
    expect(detectNameReask('And your name for the booking?')).toBe(false);
  });

  it("Ron's counter-pick counts as slot engagement; small talk does not", () => {
    expect(detectSlotEngagement(RON_PICK)).toBe(true);
    expect(detectSlotEngagement('Monday works')).toBe(true);
    expect(detectSlotEngagement('Tell me more about the avatar and how the pricing works for a business like mine')).toBe(false);
    expect(detectSlotEngagement('')).toBe(false);
  });
});

describe("the pick that met a stranger — Ron's session replayed (forensics gap 3)", () => {
  it('offer → counter-pick → re-greet fires the pick correction', () => {
    // Boundary 1: the ask arms the thread.
    let r = run(freshBookingGateState(), {
      visitorUtterance: RON_TOMORROW_ASK,
      modelTurnText: 'Let me check the calendar for you.',
    });
    expect(r.state.intentArmed).toBe(true);
    // Boundary 2: the check landed and she offered Monday 8 AM —
    // the offer consumes the pending debt and opens the thread.
    r = run(r.state, {
      visitorUtterance: '',
      modelTurnText: ASPEN_MONDAY_OFFER,
      calendarChecked: true,
      offerPending: true,
      offerFresh: false,
    });
    expect(r.inject).toBe(null);
    expect(r.state.offerMade).toBe(true);
    // Boundary 3: Ron counter-picks 9:00; she re-greets. THE bug.
    r = run(r.state, {
      visitorUtterance: RON_PICK,
      modelTurnText: ASPEN_REGREET,
      calendarChecked: true,
    });
    expect(r.inject).toBe('pick');
  });

  it('a model that advances the booking is never corrected', () => {
    let r = run(freshBookingGateState(), {
      visitorUtterance: RON_TOMORROW_ASK,
      modelTurnText: 'Let me check the calendar for you.',
    });
    r = run(r.state, {
      visitorUtterance: '',
      modelTurnText: ASPEN_MONDAY_OFFER,
      calendarChecked: true,
      offerPending: true,
      offerFresh: false,
    });
    r = run(r.state, {
      visitorUtterance: RON_PICK,
      modelTurnText: 'Let me check 9:00 on Monday for you.',
      calendarChecked: true,
    });
    expect(r.inject).toBe(null);
  });

  it('no open offer, no pick correction — a name ask in a fresh chat is innocent', () => {
    const r = run(freshBookingGateState(), {
      visitorUtterance: RON_PICK,
      modelTurnText: ASPEN_REGREET,
      calendarChecked: true,
    });
    expect(r.inject).toBe(null);
  });

  it('the pick directive orders the named time checked and forbids the re-greet', () => {
    const d = pickDirective(RON_PICK);
    expect(d).toContain('check_time');
    expect(d).toContain(RON_PICK);
    expect(d).toContain('Do not start over');
  });
});

describe('proxy wiring — the post-transfer block and the thread stamp (forensics gap 2)', () => {
  const proxy = read('supabase/functions/gemini-live-proxy/index.ts');

  it('the booking gate unblocks once the handoff return is handled', () => {
    expect(proxy).toContain('managerTransferRequested && !handoffReturnHandled');
  });

  it('the proxy stamps the booking thread as it advances and clears it on completion', () => {
    expect(proxy).toContain('const stampBookingThread');
    expect(proxy).toContain("stage: 'offered'");
    expect(proxy).toContain("stage: 'picked'");
    expect(proxy).toContain('stampBookingThread(null)');
  });

  it('a resumed thread pre-arms the gate and rides the system prompt', () => {
    expect(proxy).toContain('openBookingThread(config.resumeBooking)');
    expect(proxy).toContain('bookingResumeBlock(config.resumeBooking)');
    expect(proxy).toContain('bookingGate.intentArmed = true');
  });
});
