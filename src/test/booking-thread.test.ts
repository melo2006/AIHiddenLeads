// @vitest-environment node
// BOOKING THREAD STAMP — cross-session resume (homepage forensics,
// 2026-12-11, session 1632a212). The booking gate's ledger is
// per-socket memory; when Ron's session died — the voice proxy
// process itself was stopped for a deploy at 18:32:29 UTC — his
// reconnect minted a session that knew nothing about the
// half-finished booking. The thread is now stamped durably on the
// session row (like the conversation facts and the captured
// contact), handed to the visitor's next same-surface session by
// gemini-session as config.resumeBooking, and opened with a resume
// instruction instead of a first-time greeting.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BOOKING_THREAD_RESUME_WINDOW_MS,
  bookingResumeBlock,
  openBookingThread,
} from '../../supabase/functions/_shared/booking-thread';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
const NOW = Date.parse('2026-12-11T18:40:00.000Z');
const iso = (ms: number) => new Date(ms).toISOString();

describe('openBookingThread — stamp validation', () => {
  it('accepts a fresh offered stamp and keeps its options', () => {
    const t = openBookingThread({ stage: 'offered', options: ['Monday, December 14 at 8 AM Eastern'], updatedAt: iso(NOW - 60_000) }, NOW);
    expect(t?.stage).toBe('offered');
    expect(t?.options).toEqual(['Monday, December 14 at 8 AM Eastern']);
  });

  it('accepts a fresh picked stamp with the pick text', () => {
    const t = openBookingThread({ stage: 'picked', pickedText: "Let's try at 9:00", updatedAt: iso(NOW - 5 * 60_000) }, NOW);
    expect(t?.stage).toBe('picked');
    expect(t?.pickedText).toBe("Let's try at 9:00");
  });

  it('rejects stale, malformed and future stamps', () => {
    expect(openBookingThread({ stage: 'offered', updatedAt: iso(NOW - BOOKING_THREAD_RESUME_WINDOW_MS - 1) }, NOW)).toBe(null);
    expect(openBookingThread({ stage: 'done', updatedAt: iso(NOW) }, NOW)).toBe(null);
    expect(openBookingThread({ stage: 'offered' }, NOW)).toBe(null);
    expect(openBookingThread({ stage: 'offered', updatedAt: 'not a date' }, NOW)).toBe(null);
    expect(openBookingThread({ stage: 'offered', updatedAt: iso(NOW + 60 * 60_000) }, NOW)).toBe(null);
    expect(openBookingThread(null, NOW)).toBe(null);
    expect(openBookingThread(undefined, NOW)).toBe(null);
    expect(openBookingThread('offered', NOW)).toBe(null);
  });

  it('the resume window is two hours', () => {
    expect(BOOKING_THREAD_RESUME_WINDOW_MS).toBe(2 * 60 * 60 * 1000);
  });
});

describe('bookingResumeBlock — the successor instruction', () => {
  it('names the interruption, the options and the pick — and forbids the fresh greeting', () => {
    const block = bookingResumeBlock({ stage: 'picked', options: ['Monday, December 14 at 8 AM Eastern'], pickedText: "Let's try at 9:00", updatedAt: iso(NOW - 60_000) }, NOW);
    expect(block).toContain('INTERRUPTED BOOKING');
    expect(block).toContain('Monday, December 14 at 8 AM Eastern');
    expect(block).toContain("Let's try at 9:00");
    expect(block).toContain('Do NOT run your standard first-time greeting');
  });

  it('is empty for anything that is not an open thread, so unaffected prompts stay byte-identical', () => {
    expect(bookingResumeBlock(null, NOW)).toBe('');
    expect(bookingResumeBlock(undefined, NOW)).toBe('');
    expect(bookingResumeBlock({ stage: 'offered', updatedAt: iso(NOW - BOOKING_THREAD_RESUME_WINDOW_MS - 1) }, NOW)).toBe('');
  });
});

describe('gemini-session wiring — the hand-off to the successor session', () => {
  const mint = read('supabase/functions/gemini-session/index.ts');

  it('copies a still-open prior thread into the new session config', () => {
    expect(mint).toContain('openBookingThread');
    expect(mint).toContain('config.resumeBooking=priorThread');
    expect(mint).toContain('bookingThread');
  });

  it('is fenced off persona segments, previews, shares, drafts and client demos', () => {
    expect(mint).toContain('!b.personaSegment && !b.preview && !b.prewarm && !b.share && !b.draft && b.clientDemo!==true');
  });

  it('matches the prior row to the same surface by lead / prospect', () => {
    expect(mint).toContain('sameSurface');
    expect(mint).toContain('priorBookingRow?.lead_id');
    expect(mint).toContain('priorBookingRow?.prospect_id');
  });
});
