// BOOKING THREAD STAMP — cross-session resume for an interrupted
// booking (homepage forensics, 2026-12-11, session 1632a212).
//
// The booking gate's ledger is per-socket memory: when the
// connection dies mid-booking — in Ron's session the voice proxy
// process itself was stopped for a deploy at 18:32:29 UTC and his
// three reconnect mints could not even start while it crash-looped
// — the successor session knows nothing about the half-finished
// booking and opens with the standard first-time greeting. The
// conversation facts and the captured contact already survive this
// way (durable stamps on the session row's config, read back by a
// successor); the booking THREAD now gets the same treatment:
//
//  - the proxy stamps config.bookingThread on its own session row
//    as the thread advances (slots offered / a pick engaged), and
//    clears it when a booking completes;
//  - gemini-session, minting a fresh session for the same visitor,
//    copies a still-open, still-fresh stamp across as
//    config.resumeBooking;
//  - the proxy opens that session with the resume instruction
//    below and the booking gate pre-armed, so the thread continues
//    instead of restarting.
//
// Pure and dependency-free, like memory-bridge.ts: the proxy,
// gemini-session and the unit tests share this one implementation.

export interface BookingThreadStamp {
  /** 'offered' — real slots were checked and offered, no pick yet.
   *  'picked' — the visitor named/picked a time and the booking
   *  still has not completed. */
  stage: 'offered' | 'picked';
  /** The spoken labels of the options on the table, when known. */
  options?: string[];
  /** The visitor's own pick, clipped, when they named one. */
  pickedText?: string;
  /** ISO timestamp of the last stamp write. */
  updatedAt: string;
}

/** A successor minted within this window of the last stamp write
 *  may resume the thread; older than this, the booking moment has
 *  plainly passed and the stamp is ignored. */
export const BOOKING_THREAD_RESUME_WINDOW_MS = 2 * 60 * 60 * 1000;

function cleanStringList(value: unknown, cap: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim().slice(0, 120)).slice(0, cap);
  return out.length ? out : undefined;
}

/** Validate an unknown value as an OPEN booking thread: a real
 *  stamp, an open stage, and fresh enough to resume. Anything else
 *  — absent, malformed, stale, future-dated beyond a small clock
 *  skew — returns null. */
export function openBookingThread(value: unknown, now: number = Date.now()): BookingThreadStamp | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (v.stage !== 'offered' && v.stage !== 'picked') return null;
  if (typeof v.updatedAt !== 'string') return null;
  const stamped = Date.parse(v.updatedAt);
  if (!Number.isFinite(stamped)) return null;
  if (now - stamped > BOOKING_THREAD_RESUME_WINDOW_MS) return null;
  if (stamped - now > 5 * 60 * 1000) return null;
  const stamp: BookingThreadStamp = { stage: v.stage, updatedAt: v.updatedAt };
  const options = cleanStringList(v.options, 4);
  if (options) stamp.options = options;
  if (typeof v.pickedText === 'string' && v.pickedText.trim()) stamp.pickedText = v.pickedText.trim().slice(0, 80);
  return stamp;
}

/** The system-instruction block a successor session carries when
 *  it resumes an interrupted booking. Empty string for anything
 *  that is not an open thread, so unaffected sessions keep a
 *  byte-identical prompt. */
export function bookingResumeBlock(value: unknown, now: number = Date.now()): string {
  const thread = openBookingThread(value, now);
  if (!thread) return '';
  const options = thread.options?.length ? ` The options on the table were: ${thread.options.join('; ')}.` : '';
  const picked = thread.stage === 'picked' && thread.pickedText ? ` The visitor had picked a time — their words: "${thread.pickedText}".` : '';
  return `\n\nRETURNING VISITOR — INTERRUPTED BOOKING: this visitor was in the middle of booking a callback with the AI Hidden Leads team when the connection dropped, and that booking never completed.${options}${picked} Open by acknowledging the interruption in ONE line — sorry we got cut off, we were booking your callback — and ask if they would like to finish it. If they say yes, continue the booking chain from the calendar: check the real availability again (get_availability / check_time for the time they picked), offer only real slots, then the contact confirmation card and the appointment card. Do NOT run your standard first-time greeting, do not re-introduce yourself as if you have never spoken, and do not ask their name as if it were new (use any name you already hold). If they would rather talk about something else, let the booking go gracefully and help with that instead.`;
}
