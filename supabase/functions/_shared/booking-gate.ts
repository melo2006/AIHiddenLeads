// Publish #86 — the BOOKING GATE (2026-11-16).
//
// Ron's D4-on-VPS test (session 22b47dfa, 2026-11-16) proved the
// failure this gate exists to kill: the session config carried
// platformFollowup=true and homepageSales=true — byte-identical to
// the working transfer session — so Aspen HELD every platform
// booking tool (platform_availability, get_availability, check_time,
// book_call, request_platform_appointment) plus the PLATFORM BOOKING
// POLICY in her prompt ("Use platform_availability before discussing
// real openings") for all 179 turns, and never called one. She
// promised the visitor a callback at 15:30, then 15:00, out of thin
// air: no calendar check, no booking, no confirmation — nothing was
// ever booked.
//
// This is the same transition failure the sales gate (#79–#84)
// closed for the end-ask: a spoken rule loses at the moment of
// commitment, so the enforcement is MECHANICAL. The proxy keeps the
// booking ledger (has the calendar been checked? has a booking
// completed or a card been presented? did the visitor ask to book?)
// and, at a turn boundary, injects ONE directive when the model:
//   - commits to a specific time with no calendar check behind it
//     ('commitment'), or
//   - lets a visitor's booking intent sit un-acted-on — no check,
//     no booking, conversation drifting on ('intent'), or
//   - hears the visitor accept a slot after a check but still does
//     not complete the booking ('complete'), or
//   - holds the visitor's confirmed contact details with a booking
//     intent outstanding but never starts the confirmation-card
//     chain — the only route to a completed booking, since book_call
//     itself needs the card-confirmed contact ('advance'; harness
//     session ebe6ca96 stalled exactly here).
// Directives never stack with the capture/sales/consent gates: the
// proxy passes `blocked` when any of them already injected at the
// same boundary, and the debt survives to the next boundary.
//
// Scope: the proxy arms this gate on exactly the sessions that hold
// the platform booking tools minus simulations —
// config.platformFollowup === true && config.simulation !== true
// (preview is handled through `blocked`, like the sales gate).

/** Total booking-gate directives per session (mirrors the sales
 * gate's SALES_GATE_MAX_FIRES discipline). */
export const BOOKING_GATE_MAX_FIRES = 5;

const COMMITMENT_FIRES_CAP = 3;
const INTENT_FIRES_CAP = 3;
const COMPLETE_FIRES_CAP = 2;
const ADVANCE_FIRES_CAP = 3;
const OFFER_FIRES_CAP = 2;
const PICK_FIRES_CAP = 2;

export interface BookingGateState {
  /** The visitor asked to book / agreed to a callback or meeting
   * and the thread has not been resolved by a check or a booking. */
  intentArmed: boolean;
  /** A real calendar check returned slots the model has not offered
   * yet — the pending offer the 'offer' branch watches. Set by the
   * proxy when it answers an availability tool; cleared when the
   * model offers a slot, the booking completes, or a card is on
   * screen. */
  offerPending: boolean;
  /** 'offer' corrections injected. */
  offerFires: number;
  /** The model has offered real slots from a check (the pending
   * offer was consumed by an offer turn) and the visitor has not
   * yet completed the booking — the open thread the 'pick' branch
   * watches. Set when an offer turn lands; cleared when the thread
   * resolves (booking completed or card presented). */
  offerMade: boolean;
  /** 'pick' corrections injected (the visitor picked or
   * counter-picked a time after an offer and the model answered
   * with a fresh greeting / a name re-ask instead of advancing). */
  pickFires: number;
  /** Turn boundaries seen since the intent armed with no calendar
   * check — the drift counter behind the sterner repeat. */
  armedTurns: number;
  /** 'commitment' corrections injected. */
  commitmentFires: number;
  /** 'intent' orders injected. */
  intentFires: number;
  /** 'complete' orders injected. */
  completeFires: number;
  /** 'advance' orders injected (contact held, no card on screen —
   * the B1 stall: the card chain never started). */
  advanceFires: number;
  /** Total directives injected this session. */
  fires: number;
}

export const freshBookingGateState = (): BookingGateState => ({
  intentArmed: false,
  offerPending: false,
  armedTurns: 0,
  commitmentFires: 0,
  intentFires: 0,
  completeFires: 0,
  advanceFires: 0,
  offerFires: 0,
  offerMade: false,
  pickFires: 0,
  fires: 0,
});

const TIME_MENTION =
  /\b(?:[01]?\d|2[0-3]):[0-5]\d\b|\b\d{1,2}\s?(?:a\.?m\.?|p\.?m\.?)\b|\bat\s+(?:[01]?\d|2[0-3])\b|\bàs\s+\d{1,2}(?:h|:|\b)|\ba las\s+\d{1,2}\b|\b\d{1,2}\s?h(?:oras)?\b/i;

const STRONG_COMMITMENT =
  /\byou(?:'re| are) booked\b|\bi(?:'ve| have) (?:booked|scheduled)\b|\bi scheduled\b|\byour (?:appointment|call|meeting) is (?:set|scheduled|booked|confirmed)\b|\bi(?:'ll| will) call you (?:back )?at\b|\bwe(?:'ll| will) call you (?:back )?at\b|\bcall you back at\b|\b(?:scheduled|booked) for (?:today|tomorrow|this|next|monday|tuesday|wednesday|thursday|friday|\d)/i;

const PT_ES_COMMITMENT =
  /\bagendei\b|\bestá agendado\b|\bficou agendado\b|\bestá marcado\b|\bficou marcado\b|\bvou (?:te |lhe )?ligar\b|\bte ligo\b|\bligarei\b|\bretorno (?:às|as)\b|\bte retorno\b|\bagendado para\b|\bmarcado para\b|\bquedó agendad|\bestá agendado\b|\bte llamo a las\b|\ble llamo a las\b|\bagendé\b/i;

const COMMITMENT_VERB =
  /\b(?:schedule|book|confirm|call you|call back|agendar|marcar|ligar|retornar|confirmar|llamar|programar)\b/i;

const FUTURE_ANCHOR =
  /\b(?:today|tomorrow|tonight|this (?:morning|afternoon|evening)|monday|tuesday|wednesday|thursday|friday|hoje|amanhã|esta (?:manhã|tarde|noite)|segunda|terça|quarta|quinta|sexta|hoy|mañana|esta (?:mañana|tarde)|lunes|martes|miércoles|jueves|viernes)\b/i;

/**
 * The model SPOKE a booking commitment: a confirmation that a call /
 * appointment exists at a specific time. Strong commitment phrases
 * count on their own; otherwise a clock time together with a
 * commitment verb and a future anchor counts. Offers of real slots
 * AFTER a calendar check are judged compliant by the caller (the
 * `calendarChecked` input), never by this classifier.
 */
export function turnCommitsToTime(text: string): boolean {
  const t = String(text || '');
  if (!t) return false;
  if (STRONG_COMMITMENT.test(t) || PT_ES_COMMITMENT.test(t)) return true;
  return TIME_MENTION.test(t) && COMMITMENT_VERB.test(t) && FUTURE_ANCHOR.test(t);
}

const BOOKING_INTENT =
  /\b(?:book|schedule|set up|arrange)\b[^.!?]{0,40}\b(?:call|appointment|meeting|demo|consultation)\b|\bcall me\b|\bcall back\b|\bcallback\b|\bbook it\b|\bschedule it\b|\bbook (?:me|us)\b/i;

// "Make an appointment" asks (homepage forensics, 2026-12-11,
// session 1632a212): Ron asked twice — "Can you make an appointment
// for me?" and "Can we make an appointment right now for tomorrow?"
// — and the verb set above matched NEITHER (no book/schedule verb,
// no clock time for the day+time fallback), so the gate never armed
// and her /book deflection two turns later passed unguarded. These
// are the plain-English shapes of the same ask. Carefully fenced:
// "I have an appointment tomorrow" (a statement about the visitor's
// own existing appointment) matches none of them.
const MAKE_APPOINTMENT_INTENT =
  /\bmake (?:an?|the) (?:appointment|meeting)\b|\bcan (?:i|we|you) (?:make|have|get) (?:an? )?(?:appointment|meeting)\b|\bappointment for (?:today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday)\b|\bneed (?:an?|the) appointment\b/i;

const PT_ES_INTENT =
  /\bagendar\b|\bmarcar\b|\bme liga\b|\bpode (?:me )?ligar\b|\bme retorna\b|\bligação de retorno\b|\bpode ser (?:às|amanhã|hoje)\b|\bprogramar\b|\bllámame\b|\bllamame\b|\bdevuélveme la llamada\b/i;

/** The visitor asked to book, or agreed to a callback / meeting. */
export function detectBookingIntent(text: string): boolean {
  const t = String(text || '');
  if (!t) return false;
  if (BOOKING_INTENT.test(t) || PT_ES_INTENT.test(t) || MAKE_APPOINTMENT_INTENT.test(t)) return true;
  // The visitor naming a day + time in reply to a booking offer is
  // intent even without a booking verb ("tomorrow at 3 is fine",
  // "amanhã às 15 está bom").
  return TIME_MENTION.test(t) && FUTURE_ANCHOR.test(t);
}

const ACCEPTANCE =
  /\b(?:yes|yeah|yep|sure|ok(?:ay)?|perfect|sounds good|that works|works for me|sim|claro|pode ser|combinado|perfeito|está bom|ta bom|sí|vale|de acuerdo|perfecto)\b/i;

const SLOT_REFERENCE =
  /\b(?:that (?:time|one|slot)|that works|esse hor[aá]rio|nesse hor[aá]rio|ese horario|esa hora)\b/i;

/** The visitor accepted a specific offered slot. */
export function detectSlotAcceptance(text: string): boolean {
  const t = String(text || '');
  if (!t) return false;
  return ACCEPTANCE.test(t) && (TIME_MENTION.test(t) || SLOT_REFERENCE.test(t));
}

// SELF-SERVE DEFLECTION (homepage forensics, 2026-12-11, session
// 1632a212): the session HELD the booking tools, yet Aspen answered
// a booking ask with "I can't book the appointment directly right
// now, but you can choose a time that works for you at
// aihiddenleads.com/book." — the policy's last-resort fallback line
// spoken with NO tool attempt behind it. A deflection to the
// booking page or a "can't book" claim, while a booking thread is
// armed and no calendar check has run for it, is the refusal the
// 'intent' order exists to correct — immediately, not after the
// drift counter comes due.
const SELF_SERVE_DEFLECTION =
  /aihiddenleads\.com\/book|\bbooking page\b|\bbook (?:it|that|this) (?:yourself|online)\b|\bcan(?:not|'t) book\b[^.!?]{0,50}\b(?:directly|myself|right now)\b|\bi can(?:not|'t) (?:book|schedule) (?:that|it|appointments?)\b/i;

export function detectSelfServeDeflection(text: string): boolean {
  const t = String(text || '');
  if (!t) return false;
  return SELF_SERVE_DEFLECTION.test(t);
}

// SLOT ENGAGEMENT after an offer: the visitor names a clock time
// or a day — accepting the offered slot, counter-picking a
// different one ("Let's try at 9:00"), or asking about one. A bare
// day word counts only in a short reply, where it is plainly about
// the slots on the table.
export function detectSlotEngagement(text: string): boolean {
  const t = String(text || '');
  if (!t) return false;
  if (TIME_MENTION.test(t)) return true;
  return FUTURE_ANCHOR.test(t) && t.trim().length <= 90;
}

// A FRESH GREETING in the middle of a conversation: a greeting
// opener plus an identity / start-over marker ("Hi, I'm Aspen, your
// AI receptionist… what's your name?"). Session 1632a212's model
// produced exactly this the turn after the visitor picked a time —
// inside ONE provider session, no re-dial — and from the visitor's
// chair it reads as a disconnect followed by a stranger.
const REGREET_OPENER = /^\s*(?:hi|hello|hey|good (?:morning|afternoon|evening))\b/i;
const REGREET_MARKER =
  /\bi(?:'m| am) aspen\b|\byour ai receptionist\b|\bhow can i help you\b/i;
const NAME_REASK =
  /\bwhat(?:'s| is) your name\b|\bmay i have your name\b|\bwhat was your name\b/i;

export function detectRegreet(text: string): boolean {
  const t = String(text || '');
  if (!t) return false;
  return REGREET_OPENER.test(t) && (REGREET_MARKER.test(t) || NAME_REASK.test(t));
}

/** She asked for the visitor's name again, as if it were new. */
export function detectNameReask(text: string): boolean {
  const t = String(text || '');
  if (!t) return false;
  return NAME_REASK.test(t);
}

export function commitmentDirective(stern: boolean): string {
  return stern
    ? 'BOOKING GATE — FINAL ORDER. You named or confirmed an appointment time AGAIN without checking the real calendar. No booking exists, and inventing times is the one thing you must never do. In your next turn, FIRST call get_availability — or check_time if the visitor named an exact time — and offer ONLY the slots it returns. Then finish the chain in the same flow: call request_platform_followup to put the contact confirmation card on screen with the details the visitor confirmed; when they confirm it, call request_platform_appointment with the slot they picked (or book_call if they will not use the screen). Do not state any time that did not come from a tool result.'
    : 'BOOKING GATE — STOP. You just named or confirmed an appointment time without checking the real calendar, so no booking exists. In your next turn, FIRST call get_availability — or check_time if the visitor named an exact time — and offer ONLY the slots it returns. Then finish the chain: call request_platform_followup to put the contact confirmation card on screen with the details the visitor confirmed; when they confirm it, call request_platform_appointment with the slot they picked (or book_call if they will not use the screen). Never state a time that did not come from a tool result.';
}

export function intentDirective(stern: boolean): string {
  return stern
    ? 'BOOKING GATE — FINAL ORDER. The visitor asked to book and the booking STILL has not been acted on: no calendar check, no booking. Do it now, in your next turn: call get_availability (check_time if they named an exact time), offer only the returned slots, then put the confirmation card on screen with request_platform_followup and, once they confirm, request_platform_appointment with their slot (or book_call if they will not use the screen). Do not change the subject and do not say goodbye while a booking the visitor asked for is unfinished.'
    : 'BOOKING GATE: The visitor wants to book / agreed to a call. Do not discuss, offer or confirm ANY time from memory. In your next turn, call get_availability — or check_time if they named an exact time — offer only the slots it returns, then put the confirmation card on screen with request_platform_followup; when they confirm it, call request_platform_appointment with their slot (or book_call if they will not use the screen).';
}

export function completeDirective(): string {
  return 'BOOKING GATE: The visitor accepted that slot, but the booking is still not completed — accepting is not booking. In your next turn, complete it now: if their contact details are not yet confirmed on screen, call request_platform_followup first; then present the appointment card (request_platform_appointment) with that exact slot, or call book_call with it once the contact is confirmed. Confirm the booking to the visitor only after the tool or the card confirms it.';
}

/**
 * The model just spoke a turn that offers one of the checked slots:
 * it names a clock time, a day, or offers slots in so many words.
 * A turn that merely says "let me check" names nothing, and a
 * fresh greeting names nothing either — neither consumes the
 * pending offer.
 */
export function turnOffersSlot(text: string): boolean {
  const t = String(text || '');
  if (!t) return false;
  if (TIME_MENTION.test(t) || FUTURE_ANCHOR.test(t)) return true;
  return /\bhow about\b|\bavailable\b/i.test(t);
}

export function offerDirective(): string {
  return 'BOOKING GATE: You checked the real calendar and the visitor is still waiting for the times it returned — do not re-greet, do not change the subject, do not ask for their name again. In your next turn, offer ONLY the slots from the tool result — the three options (later today, tomorrow morning, tomorrow afternoon) by their spoken day-and-time labels — then continue the chain: put the confirmation card on screen with request_platform_followup and, once they confirm, request_platform_appointment with their slot (or book_call if they will not use the screen).';
}

export function pickDirective(visitorUtterance: string): string {
  const pick = String(visitorUtterance || '').trim().slice(0, 80);
  return `BOOKING GATE: The visitor just picked a time for their booking${pick ? ` — their words: "${pick}"` : ''} — and you answered with a fresh greeting / asked for their name again, as if the conversation were starting over. It is not: the booking thread is still open and they are waiting to be booked. Do not start over and do not re-introduce yourself. In your next turn, first acknowledge the booking ("Of course — let's finish booking that for you"), then call check_time for the exact time they named (or get_availability if they named no exact time), offer only the real slots it returns, and continue the chain: the contact confirmation card (request_platform_followup), then the appointment card (request_platform_appointment) with the slot they picked (or book_call if they will not use the screen).`;
}

export function advanceDirective(stern: boolean): string {
  return stern
    ? 'BOOKING GATE — FINAL ORDER. The visitor gave and confirmed their contact details and is waiting to be booked, and there is STILL no confirmation card on their screen. The booking cannot finish without it. In your next turn: if you have not checked the real calendar yet, call get_availability FIRST (check_time if they named an exact time); then call request_platform_followup NOW to put the contact confirmation card on screen. When the visitor confirms it, immediately call request_platform_appointment with the slot they picked. Do not say goodbye while this is unfinished.'
    : 'BOOKING GATE: The visitor has given and confirmed their contact details and wants the booking, but no confirmation card is on their screen — the booking cannot finish without it. In your next turn: if you have not checked the real calendar yet, call get_availability first (check_time if they named an exact time); then call request_platform_followup to put the contact confirmation card on screen with the details they confirmed. When they confirm it, immediately call request_platform_appointment with the slot they picked.';
}

export type BookingGateInjection = 'commitment' | 'intent' | 'complete' | 'advance' | 'offer' | 'pick' | null;

export interface BookingGateTurnInput {
  state: BookingGateState;
  /** The model's just-completed turn text. */
  modelTurnText: string;
  /** The visitor's just-completed utterance (may be ''). */
  visitorUtterance: string;
  /** A real calendar tool (platform_availability / get_availability
   * / check_time) has been called at any point this session. */
  calendarChecked: boolean;
  /** A real availability tool answered with slots and the model has
   * not offered them yet — the proxy sets this the moment it
   * responds, and the decision clears it when the model offers a
   * slot, the booking completes, or a card is on screen. */
  offerPending: boolean;
  /** The availability answer arrived during the turn just
   * completed — the model has not seen the result yet, so nothing
   * it said in that turn can be an offer of the returned slots. */
  offerFresh: boolean;
  /** A booking has completed (book_call ok, or the appointment card
   * was confirmed). */
  bookingCompleted: boolean;
  /** The visit already holds a captured email AND phone (the durable
   * captured-contact store), so the confirmation card can be put on
   * screen immediately. */
  contactHeld: boolean;
  /** The appointment card has been presented and is in play. */
  cardPresented: boolean;
  /** Another gate already injected at this boundary, or the turn is
   * otherwise spoken for (preview, farewell, transfer, pending
   * card). The debt survives; only the injection stands down. */
  blocked: boolean;
}

export interface BookingGateTurnResult {
  state: BookingGateState;
  inject: BookingGateInjection;
  /** The fire was the sterner repeat variant. */
  stern: boolean;
}

export function bookingGateTurnDecision(input: BookingGateTurnInput): BookingGateTurnResult {
  const state: BookingGateState = { ...input.state };
  const done = input.bookingCompleted || input.cardPresented;

  // The proxy arms the pending offer the moment an availability
  // tool answers; the decision owns it from here — consumed by an
  // offer, fired once as a correction, or retired by a done thread.
  if (input.offerPending) state.offerPending = true;

  // A completed booking or a live card resolves any armed thread,
  // permanently for this session's booking flow.
  if (done) {
    state.intentArmed = false;
    state.armedTurns = 0;
    state.offerPending = false;
    state.offerMade = false;
    return { state, inject: null, stern: false };
  }

  if (detectBookingIntent(input.visitorUtterance)) {
    state.intentArmed = true;
    state.armedTurns = 0;
  }

  // An offer turn lands the thread in 'offered' territory: from
  // here the visitor's next move is a pick, and the 'pick' branch
  // below watches what she does with it. (The pending-offer copy is
  // consumed by branch 2b as before; this flag is the durable one.)
  if (turnOffersSlot(input.modelTurnText) && (state.offerPending || state.intentArmed || state.offerMade)) {
    state.offerMade = true;
  }

  const commits = turnCommitsToTime(input.modelTurnText);

  // 1) A spoken commitment with no calendar check behind it — the
  //    22b47dfa failure itself. Highest priority, fires even over an
  //    un-acted intent (it IS the intent gone wrong).
  if (commits && !input.calendarChecked) {
    state.intentArmed = true;
    if (
      !input.blocked &&
      state.commitmentFires < COMMITMENT_FIRES_CAP &&
      state.fires < BOOKING_GATE_MAX_FIRES
    ) {
      state.commitmentFires += 1;
      state.fires += 1;
      return { state, inject: 'commitment', stern: state.commitmentFires >= 2 };
    }
    return { state, inject: null, stern: false };
  }

  // 1c) The self-serve deflection (homepage forensics, 2026-12-11,
  //     session 1632a212): an armed booking thread, NO calendar
  //     check behind it, and her turn sends the visitor off to book
  //     it themselves on the website ("I can't book the appointment
  //     directly right now, but you can choose a time… at
  //     aihiddenleads.com/book"). The tools were in her hands; the
  //     fallback line is only honest AFTER a failed attempt. Fire
  //     the intent order at THIS boundary — the drift counter's
  //     schedule is for drift, not for an outright refusal.
  if (
    (state.intentArmed || detectBookingIntent(input.visitorUtterance)) &&
    !input.calendarChecked &&
    detectSelfServeDeflection(input.modelTurnText)
  ) {
    state.intentArmed = true;
    if (
      !input.blocked &&
      state.intentFires < INTENT_FIRES_CAP &&
      state.fires < BOOKING_GATE_MAX_FIRES
    ) {
      state.intentFires += 1;
      state.fires += 1;
      return { state, inject: 'intent', stern: state.intentFires >= 2 };
    }
    return { state, inject: null, stern: false };
  }

  // 1b) The card-chain stall (harness session ebe6ca96, 2026-11-16):
  //     intent armed and the visitor's contact details are held and
  //     verbally confirmed, but no card was ever presented — every
  //     later turn went silent and nothing booked. The card chain is
  //     the only route to a completed booking (book_call itself needs
  //     the card-confirmed contact), so order it started.
  if (state.intentArmed && input.contactHeld) {
    if (
      !input.blocked &&
      state.advanceFires < ADVANCE_FIRES_CAP &&
      state.fires < BOOKING_GATE_MAX_FIRES
    ) {
      state.advanceFires += 1;
      state.fires += 1;
      return { state, inject: 'advance', stern: state.advanceFires >= 2 };
    }
    return { state, inject: null, stern: false };
  }

  // 2) After a real check, the visitor accepted a slot and the model
  //    still did not complete the booking.
  if (input.calendarChecked && detectSlotAcceptance(input.visitorUtterance)) {
    if (
      !input.blocked &&
      state.completeFires < COMPLETE_FIRES_CAP &&
      state.fires < BOOKING_GATE_MAX_FIRES
    ) {
      state.completeFires += 1;
      state.fires += 1;
      return { state, inject: 'complete', stern: false };
    }
    return { state, inject: null, stern: false };
  }

  // 2b) The check landed but the model never offered a slot —
  //     Ron's 2026-12-11 homepage session: get_availability
  //     returned, and the model's next turn was a fresh greeting
  //     instead of the offer, so the visitor's "today at 5:00"
  //     pick was silently swallowed. Fires only on a boundary AFTER
  //     the boundary where the result arrived (offerFresh), so the
  //     tool-call turn itself never triggers it; a turn that names
  //     a time/day or offers slots consumes the pending offer
  //     instead. Blocked boundaries leave the debt in place for
  //     the next free boundary.
  if (state.offerPending && !input.offerFresh) {
    if (turnOffersSlot(input.modelTurnText)) {
      state.offerPending = false;
    } else if (
      !input.blocked &&
      state.offerFires < OFFER_FIRES_CAP &&
      state.fires < BOOKING_GATE_MAX_FIRES
    ) {
      state.offerPending = false;
      state.offerFires += 1;
      state.fires += 1;
      return { state, inject: 'offer', stern: false };
    }
  }

  // 2c) The pick that met a stranger (homepage forensics,
  //     2026-12-11, session 1632a212): the check landed, she offered
  //     Monday 8 AM, the visitor counter-picked — "Let's try at
  //     9:00" — and her next turn was a FRESH GREETING ("Hi, I'm
  //     Aspen, your AI receptionist… what's your name?"). No branch
  //     watched that boundary: branch 2 needs an acceptance word
  //     (a bare counter-pick has none), 2b's debt was consumed by
  //     the offer, and branch 3 stands down once the calendar was
  //     checked. The journal proves there was no re-dial — one
  //     provider session throughout — so the "reconnect" the
  //     visitor felt was this re-greet. Fire only on the failure
  //     shape itself: an open offered thread, a visitor engaging
  //     with the slots, and her turn re-greeting or re-asking the
  //     name instead of advancing the booking.
  if (
    state.offerMade &&
    detectSlotEngagement(input.visitorUtterance) &&
    (detectRegreet(input.modelTurnText) || detectNameReask(input.modelTurnText))
  ) {
    if (
      !input.blocked &&
      state.pickFires < PICK_FIRES_CAP &&
      state.fires < BOOKING_GATE_MAX_FIRES
    ) {
      state.pickFires += 1;
      state.fires += 1;
      return { state, inject: 'pick', stern: false };
    }
    return { state, inject: null, stern: false };
  }

  // 3) An armed booking intent with no check yet: fire on the arming
  //    boundary, then once more, sterner, if the thread drifts.
  if (state.intentArmed && !input.calendarChecked) {
    state.armedTurns += 1;
    const due = state.armedTurns === 1 || state.armedTurns >= 3;
    if (
      due &&
      !input.blocked &&
      state.intentFires < INTENT_FIRES_CAP &&
      state.fires < BOOKING_GATE_MAX_FIRES
    ) {
      state.intentFires += 1;
      state.fires += 1;
      return { state, inject: 'intent', stern: state.intentFires >= 2 };
    }
  }

  return { state, inject: null, stern: false };
}
