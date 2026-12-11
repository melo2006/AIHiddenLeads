// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { slotIsFree, slotConflictsWithReservation, timedBusyIntervals, voiceAvailability, offerOptions, platformAvailability, bookPlatformCall, buildBookingInviteIcs, escapeIcsText, icsUtcStamp } from '../../supabase/functions/_shared/platform-calendar';
import { etWallToUtc, generateSlots } from '@/lib/bookingSlots';
import { vi } from 'vitest';

const iso = (day: string, hour: number, minute = 0) => etWallToUtc(day, hour, minute).toISOString();

describe('platform calendar booking policy', () => {
  it('does not block appointments for an all-day trip spanning October 22–November 12', () => {
    const busy = timedBusyIntervals([{ start: { date: '2026-10-22' }, end: { date: '2026-11-13' } }]);
    expect(busy).toEqual([]);
    expect(slotIsFree(iso('2026-10-26', 8), busy)).toBe(true);
  });
  it('blocks only an actual 8–9 AM timed event, allowing appointments at its boundaries', () => {
    const busy = timedBusyIntervals([{ start: { dateTime: iso('2026-10-26', 8) }, end: { dateTime: iso('2026-10-26', 9) } }]);
    expect(slotIsFree(iso('2026-10-26', 8, 30), busy)).toBe(false);
    expect(slotIsFree(iso('2026-10-26', 9), busy)).toBe(true);
    // A 30-minute slot ending exactly when the event starts is free.
    expect(slotIsFree(iso('2026-10-26', 7, 30), busy)).toBe(true);
    // A 30-minute slot starting at 7:45 would run into the event (off-grid probe).
    expect(slotIsFree(iso('2026-10-26', 7, 45), busy)).toBe(false);
  });
  it('ignores cancelled and explicitly free timed events', () => {
    const event = { start: { dateTime: iso('2026-10-26', 12) }, end: { dateTime: iso('2026-10-26', 14) } };
    expect(timedBusyIntervals([{ ...event, status: 'cancelled' }, { ...event, transparency: 'transparent' }])).toEqual([]);
  });
  it('uses actual offsets even when travelling outside Eastern time', () => {
    const busy = timedBusyIntervals([{ start: { dateTime: '2026-10-27T11:00:00+11:00' }, end: { dateTime: '2026-10-27T12:00:00+11:00' } }]);
    expect(slotIsFree('2026-10-27T00:30:00Z', busy)).toBe(false);
    expect(slotIsFree(iso('2026-10-27', 8), busy)).toBe(true);
  });
  it('offers the next available business day when the first three dates are full', () => {
    const now = new Date('2026-10-26T10:00:00Z');
    const slots = generateSlots(now).filter(s => s.dateStr >= '2026-10-29');
    const result = voiceAvailability(slots, now);
    expect(result.nextThreeDaysFull).toBe(true);
    expect(result.nextAvailable?.dateStr).toBe('2026-10-29');
    expect([...new Set(result.slots.map(s => s.dateStr))]).toEqual(['2026-10-29', '2026-10-30']);
    expect(result.slots).toHaveLength(40);
  });
  it('does not claim the next three days are full when an opening exists', () => {
    const now = new Date('2026-10-26T10:00:00Z');
    expect(voiceAvailability(generateSlots(now), now).nextThreeDaysFull).toBe(false);
  });
  it('offers 2 PM and 2:30 PM Eastern when a requested noon conflicts with a noon–2 PM event', () => {
    const now = new Date('2026-10-26T10:00:00Z');
    const busy = [{ start: iso('2026-10-26', 12), end: iso('2026-10-26', 14) }];
    const slots = generateSlots(now).filter(s => slotIsFree(s.iso, busy));
    const result = voiceAvailability(slots, now, iso('2026-10-26', 12));
    expect(result.requestedAvailable).toBe(false);
    expect(result.alternatives?.map(s => s.iso)).toEqual([iso('2026-10-26', 14), iso('2026-10-26', 14, 30)]);
    expect(result.durationMinutes).toBe(30);
    expect(result.timeZone).toBe('America/New_York');
  });
  it('recognizes the same available instant requested in Australian time without shifting business hours', () => {
    const now = new Date('2026-10-26T10:00:00Z');
    const result = voiceAvailability(generateSlots(now), now, '2026-10-27T05:00:00+11:00');
    expect(result.requestedAvailable).toBe(true);
    expect(result.requestedSlot).toBe(iso('2026-10-26', 14));
  });
  it('checks later event pages and stored reservations before offering a slot', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-26T10:00:00Z'));
    vi.stubGlobal('Deno', { env: { get: () => 'test-only' } });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [{ start: { date: '2026-10-22' }, end: { date: '2026-11-13' } }], nextPageToken: 'second-page' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [{ start: { dateTime: iso('2026-10-26', 8) }, end: { dateTime: iso('2026-10-26', 9) } }] })));
    vi.stubGlobal('fetch', fetchMock);
    const db = { from: () => ({ select: () => ({ neq: () => ({ gte: async () => ({ data: [{ slot_start: iso('2026-10-26', 9) }], error: null }) }) }) }) };
    try {
      const slots = await platformAvailability(db);
      expect(slots[0].iso).toBe(iso('2026-10-26', 9));
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1][0]).toContain('pageToken=second-page');
    } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
  });
  it('stored reservations block by interval, not exact start, so off-grid bookings still protect their slot', () => {
    const reservations = [{ slot_start: iso('2026-10-26', 9) }];
    expect(slotConflictsWithReservation(iso('2026-10-26', 9), reservations)).toBe(true);
    expect(slotConflictsWithReservation(iso('2026-10-26', 9, 30), reservations)).toBe(false);
    expect(slotConflictsWithReservation(iso('2026-10-26', 8, 30), reservations)).toBe(false);
    // A legacy 15-minute-era reservation at 9:15 sits inside the 9:00 and overlaps the 9:30 slot's start edge — both grid slots must yield.
    const legacy = [{ slot_start: iso('2026-10-26', 9, 15) }];
    expect(slotConflictsWithReservation(iso('2026-10-26', 9), legacy)).toBe(true);
    expect(slotConflictsWithReservation(iso('2026-10-26', 9, 30), legacy)).toBe(true);
    expect(slotConflictsWithReservation(iso('2026-10-26', 8, 30), legacy)).toBe(false);
    expect(slotConflictsWithReservation('not-a-date', legacy)).toBe(false);
  });
  it('platformAvailability hides a slot overlapped by an off-grid stored reservation', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-26T10:00:00Z'));
    // Mint a real throwaway RSA key so googleAccessToken can run end to end
    // (the 'test-only' env stub dies in pemToArrayBuffer — that is the known
    // baseline failure on the older test above, not this one).
    const keyPair = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true, ['sign'],
    );
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));
    let b64 = '';
    pkcs8.forEach(b => { b64 += String.fromCharCode(b); });
    const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(b64).replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----`;
    vi.stubGlobal('Deno', { env: { get: (name: string) => name === 'GOOGLE_SA_PRIVATE_KEY' ? pem : name === 'GOOGLE_SA_CLIENT_EMAIL' ? 'test@example.iam.gserviceaccount.com' : 'test-only' } });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 })))
      .mockResolvedValue(new Response(JSON.stringify({ items: [] })));
    vi.stubGlobal('fetch', fetchMock);
    const db = { from: () => ({ select: () => ({ neq: () => ({ gte: async () => ({ data: [{ slot_start: iso('2026-10-26', 9, 15) }], error: null }) }) }) }) };
    try {
      const slots = await platformAvailability(db);
      const day = slots.filter(s => s.dateStr === '2026-10-26').map(s => s.iso);
      expect(day).not.toContain(iso('2026-10-26', 9));
      expect(day).not.toContain(iso('2026-10-26', 9, 30));
      expect(day).toContain(iso('2026-10-26', 10));
    } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
  });
});
describe('offerOptions — the three-option callback offer (2026-12-11)', () => {
  const slot = (dateStr: string, hour: number, minute: number, label: string) => ({ iso: iso(dateStr, hour, minute), dateStr, label });
  it('on a Friday the tomorrow bands skip the weekend and land on Monday, labeled Monday', () => {
    const now = new Date('2026-12-11T15:00:00.000Z'); // Friday Dec 11 2026, 10:00 AM ET
    const slots = [
      slot('2026-12-11', 13, 0, '1:00 PM'), slot('2026-12-11', 14, 30, '2:30 PM'),
      slot('2026-12-14', 8, 0, '8:00 AM'), slot('2026-12-14', 9, 30, '9:30 AM'),
      slot('2026-12-14', 12, 0, '12:00 PM'), slot('2026-12-14', 15, 0, '3:00 PM'),
    ];
    const offer = offerOptions(slots, now);
    expect(offer.laterToday).toMatchObject({ band: 'later_today', iso: iso('2026-12-11', 13, 0), dayLabel: 'Friday, December 11', spokenLabel: 'Friday, December 11 at 1 PM Eastern' });
    expect(offer.tomorrowMorning).toMatchObject({ band: 'tomorrow_morning', iso: iso('2026-12-14', 8, 0), dayLabel: 'Monday, December 14', spokenLabel: 'Monday, December 14 at 8 AM Eastern' });
    expect(offer.tomorrowAfternoon).toMatchObject({ band: 'tomorrow_afternoon', iso: iso('2026-12-14', 12, 0), dayLabel: 'Monday, December 14', spokenLabel: 'Monday, December 14 at 12 PM Eastern' });
    // No option ever names the weekend days.
    for (const option of [offer.laterToday, offer.tomorrowMorning, offer.tomorrowAfternoon]) {
      expect(option?.dateStr).not.toBe('2026-12-12');
      expect(option?.dateStr).not.toBe('2026-12-13');
    }
  });
  it('with a real tomorrow available, the bands name that actual next day', () => {
    const now = new Date('2026-12-09T15:00:00.000Z'); // Wednesday Dec 9 2026, 10:00 AM ET
    const slots = [
      slot('2026-12-09', 16, 0, '4:00 PM'),
      slot('2026-12-10', 9, 0, '9:00 AM'), slot('2026-12-10', 10, 30, '10:30 AM'), slot('2026-12-10', 13, 0, '1:00 PM'),
    ];
    const offer = offerOptions(slots, now);
    expect(offer.laterToday).toMatchObject({ iso: iso('2026-12-09', 16, 0), dayLabel: 'Wednesday, December 9' });
    expect(offer.tomorrowMorning).toMatchObject({ iso: iso('2026-12-10', 9, 0), dayLabel: 'Thursday, December 10', spokenLabel: 'Thursday, December 10 at 9 AM Eastern' });
    expect(offer.tomorrowAfternoon).toMatchObject({ iso: iso('2026-12-10', 13, 0), dayLabel: 'Thursday, December 10' });
  });
  it('an empty band falls forward to the next real slot in that band, with its true day label', () => {
    const now = new Date('2026-12-11T15:00:00.000Z'); // Friday Dec 11 2026
    const slots = [
      slot('2026-12-11', 13, 0, '1:00 PM'),
      // Monday Dec 14 has NO morning opening — its first slot is noon.
      slot('2026-12-14', 12, 0, '12:00 PM'), slot('2026-12-14', 15, 0, '3:00 PM'),
      slot('2026-12-15', 8, 0, '8:00 AM'), slot('2026-12-15', 12, 30, '12:30 PM'),
    ];
    const offer = offerOptions(slots, now);
    expect(offer.tomorrowMorning).toMatchObject({ iso: iso('2026-12-15', 8, 0), dayLabel: 'Tuesday, December 15', spokenLabel: 'Tuesday, December 15 at 8 AM Eastern' });
    expect(offer.tomorrowAfternoon).toMatchObject({ iso: iso('2026-12-14', 12, 0), dayLabel: 'Monday, December 14' });
  });
  it('when today is exhausted, later_today falls forward too and no slot is offered twice', () => {
    const now = new Date('2026-12-11T23:00:00.000Z'); // Friday Dec 11 2026, 6:00 PM ET
    const slots = [
      slot('2026-12-14', 8, 0, '8:00 AM'), slot('2026-12-14', 8, 30, '8:30 AM'), slot('2026-12-14', 12, 0, '12:00 PM'),
    ];
    const offer = offerOptions(slots, now);
    expect(offer.laterToday).toMatchObject({ iso: iso('2026-12-14', 8, 0), dayLabel: 'Monday, December 14' });
    expect(offer.tomorrowMorning).toMatchObject({ iso: iso('2026-12-14', 8, 30), spokenLabel: 'Monday, December 14 at 8:30 AM Eastern' });
    expect(offer.tomorrowAfternoon).toMatchObject({ iso: iso('2026-12-14', 12, 0) });
    const isos = [offer.laterToday?.iso, offer.tomorrowMorning?.iso, offer.tomorrowAfternoon?.iso];
    expect(new Set(isos).size).toBe(3);
  });
  it('returns null bands when the calendar has nothing in them', () => {
    const now = new Date('2026-12-11T15:00:00.000Z');
    const offer = offerOptions([slot('2026-12-11', 13, 0, '1:00 PM')], now);
    expect(offer.laterToday?.iso).toBe(iso('2026-12-11', 13, 0));
    expect(offer.tomorrowMorning).toBeNull();
    expect(offer.tomorrowAfternoon).toBeNull();
    expect(offerOptions([], now)).toEqual({ laterToday: null, tomorrowMorning: null, tomorrowAfternoon: null });
  });
});
describe('booking invite .ics builder', () => {
  const base = {
    name: 'Jane Prospect', email: 'jane@example.com', phone: '+1 555 010 2030',
    businessName: 'Jane Plumbing', notes: '', slotStart: '2026-11-18T19:30:00.000Z',
    bookingId: '123e4567-e89b-42d3-a456-426614174000', organizerEmail: 'info@aihiddenleads.com',
    now: new Date('2026-11-11T10:00:00.000Z'),
  };
  it('emits a METHOD:REQUEST invite with CRLF endings and UTC stamps', () => {
    const ics = buildBookingInviteIcs(base);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    // No bare LF anywhere — every line break is CRLF.
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
    expect(ics).toContain('METHOD:REQUEST');
    expect(ics).toContain('DTSTAMP:20261111T100000Z');
    // 19:30 UTC start, +30 minutes end.
    expect(ics).toContain('DTSTART:20261118T193000Z');
    expect(ics).toContain('DTEND:20261118T200000Z');
    expect(ics).toContain('STATUS:CONFIRMED');
    expect(ics).toContain('SEQUENCE:0');
    expect(ics).toContain('ORGANIZER:mailto:info@aihiddenleads.com');
    expect(ics).toContain('ATTENDEE;CN=Jane Prospect;RSVP=TRUE:mailto:jane@example.com');
    // The Eastern wall time is spelled out in the summary.
    expect(ics).toContain('2:30 PM Eastern');
  });
  it('derives a deterministic UID from the booking id', () => {
    const a = buildBookingInviteIcs(base);
    const b = buildBookingInviteIcs({ ...base, now: new Date('2026-11-12T00:00:00.000Z') });
    expect(a).toContain('UID:123e4567e89b42d3a456426614174000@aihiddenleads.com');
    expect(b).toContain('UID:123e4567e89b42d3a456426614174000@aihiddenleads.com');
    // A re-send differs only in DTSTAMP — the UID (and everything else) is stable.
    const stripStamp = (s: string) => s.replace(/DTSTAMP:[^\r]+/, 'DTSTAMP:X');
    expect(stripStamp(a)).toBe(stripStamp(b));
  });
  it('escapes commas, semicolons, backslashes and newlines in text fields', () => {
    expect(escapeIcsText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
    const ics = buildBookingInviteIcs({ ...base, name: 'Doe, Jane; "Boss"', businessName: 'Pipes, Inc; LLC', notes: 'line one\nline two, urgent; call first' });
    expect(ics).toContain('SUMMARY:AI Hidden Leads implementation call — Doe\\, Jane\\; "Boss" —');
    expect(ics).toContain('Business: Pipes\\, Inc\\; LLC');
    expect(ics).toContain('line one\\nline two\\, urgent\\; call first');
    // Escaped newlines must not create real extra lines.
    expect(ics.split('\r\n').filter(l => l.startsWith('DESCRIPTION'))).toHaveLength(1);
  });
  it('formats UTC stamps in RFC 5545 basic form', () => {
    expect(icsUtcStamp(new Date('2026-01-05T08:09:10.123Z'))).toBe('20260105T080910Z');
  });
});

describe('bookPlatformCall calendar insert regression', () => {
  it('inserts the Google event guest-less with sendUpdates=none (no attendees)', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-26T10:00:00Z'));
    const keyPair = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true, ['sign'],
    );
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));
    let b64 = '';
    pkcs8.forEach(b => { b64 += String.fromCharCode(b); });
    const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(b64).replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----`;
    vi.stubGlobal('Deno', { env: { get: (name: string) => name === 'GOOGLE_SA_PRIVATE_KEY' ? pem : name === 'GOOGLE_SA_CLIENT_EMAIL' ? 'test@example.iam.gserviceaccount.com' : 'test-only' } });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('oauth2.googleapis.com')) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }));
      if (url.includes('/events?sendUpdates=')) return new Response(JSON.stringify({ id: 'event-1' })); // event insert
      return new Response(JSON.stringify({ items: [] })); // availability list
    });
    vi.stubGlobal('fetch', fetchMock);
    const bookingId = '123e4567-e89b-42d3-a456-426614174000';
    const db = {
      from: (table: string) => {
        if (table !== 'implementation_calls') throw new Error(`unexpected table ${table}`);
        return {
          select: () => ({ neq: () => ({ gte: async () => ({ data: [], error: null }) }) }),
          insert: () => ({ select: () => ({ single: async () => ({ data: { id: bookingId }, error: null }) }) }),
          update: () => ({ eq: async () => ({ error: null }) }),
        };
      },
    };
    try {
      const slot = iso('2026-10-26', 14); // Monday 2 PM ET, valid + >2h ahead of 10:00Z
      const result = await bookPlatformCall(db, { name: 'Jane Prospect', email: 'jane@example.com', phone: '+1 555 010 2030', slotStart: slot }) as { ok?: boolean; bookingId?: string };
      expect(result.ok).toBe(true);
      expect(result.bookingId).toBe(bookingId);
      const insertCall = fetchMock.mock.calls.find(call => String(call[0]).includes('/events?sendUpdates='));
      expect(insertCall).toBeTruthy();
      expect(String(insertCall![0])).toContain('sendUpdates=none');
      expect(String(insertCall![0])).not.toContain('sendUpdates=all');
      const body = JSON.parse(String((insertCall![1] as RequestInit).body));
      expect(body).not.toHaveProperty('attendees');
      expect(body.id).toBe('123e4567e89b42d3a456426614174000');
      expect(body.summary).toContain('Jane Prospect');
      expect(body.start.dateTime).toBe(slot);
      expect(body.end.dateTime).toBe(new Date(Date.parse(slot) + 30 * 60000).toISOString());
    } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
  });

  it('books the same instant when the model hands it an offset ISO (2026-12-11: Sara promised 5 PM, the server refused it as unavailable)', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-26T10:00:00Z'));
    const keyPair = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true, ['sign'],
    );
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));
    let b64 = '';
    pkcs8.forEach(b => { b64 += String.fromCharCode(b); });
    const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(b64).replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----`;
    vi.stubGlobal('Deno', { env: { get: (name: string) => name === 'GOOGLE_SA_PRIVATE_KEY' ? pem : name === 'GOOGLE_SA_CLIENT_EMAIL' ? 'test@example.iam.gserviceaccount.com' : 'test-only' } });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('oauth2.googleapis.com')) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }));
      if (url.includes('/events?sendUpdates=')) return new Response(JSON.stringify({ id: 'event-1' })); // event insert
      return new Response(JSON.stringify({ items: [] })); // availability list
    });
    vi.stubGlobal('fetch', fetchMock);
    const bookingId = '123e4567-e89b-42d3-a456-426614174000';
    let insertedRow: Record<string, unknown> | null = null;
    const db = {
      from: (table: string) => {
        if (table !== 'implementation_calls') throw new Error(`unexpected table ${table}`);
        return {
          select: () => ({ neq: () => ({ gte: async () => ({ data: [], error: null }) }) }),
          insert: (row: Record<string, unknown>) => { insertedRow = row; return { select: () => ({ single: async () => ({ data: { id: bookingId }, error: null }) }) }; },
          update: () => ({ eq: async () => ({ error: null }) }),
        };
      },
    };
    try {
      const zulu = iso('2026-10-26', 14); // Monday 2 PM ET
      // The model's natural form: the same instant with its ET offset (EDT in October).
      const offset = '2026-10-26T14:00:00-04:00';
      expect(new Date(offset).toISOString()).toBe(zulu);
      const result = await bookPlatformCall(db, { name: 'Jane Prospect', email: 'jane@example.com', phone: '+1 555 010 2030', slotStart: offset }) as { ok?: boolean; bookingId?: string; slotStart?: string };
      expect(result.ok).toBe(true);
      expect(result.bookingId).toBe(bookingId);
      // Canonical Zulu everywhere downstream — the row, the return, the event.
      expect(result.slotStart).toBe(zulu);
      expect(insertedRow?.slot_start).toBe(zulu);
      const insertCall = fetchMock.mock.calls.find(call => String(call[0]).includes('/events?sendUpdates='));
      const body = JSON.parse(String((insertCall![1] as RequestInit).body));
      expect(body.start.dateTime).toBe(zulu);
      expect(body.end.dateTime).toBe(new Date(Date.parse(zulu) + 30 * 60000).toISOString());
    } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
  });
});
