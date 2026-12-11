import { generateSlots, isValidSlot, SLOT_MINUTES, BUSINESS_TZ, etDateStr } from './booking-slots.ts';
import { spokenSlotLabel } from './booking-tools.ts';
declare const Deno: { env: { get(name: string): string | undefined } };

export const PLATFORM_CALENDAR = 'melo2006@gmail.com';
type Busy = { start: string; end: string };
type CalendarEvent = { status?: string; transparency?: string; start?: { date?: string; dateTime?: string }; end?: { date?: string; dateTime?: string } };
// freeBusy merges all-day trips with timed events; read original event boundaries instead.
export function timedBusyIntervals(events: CalendarEvent[]): Busy[] {
  return events.flatMap(event => {
    if (event.status === 'cancelled' || event.transparency === 'transparent' || event.start?.date) return [];
    const start = event.start?.dateTime, end = event.end?.dateTime;
    if (!start || !end || !Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)) || Date.parse(end) <= Date.parse(start)) {
      throw new Error('A timed calendar event could not be checked. Availability is not confirmed.');
    }
    return [{ start, end }];
  });
}
export function voiceAvailability(slots: ReturnType<typeof generateSlots>, now = new Date(), requestedSlot?: string) {
  const firstThreeDates = new Set(Array.from({ length: 3 }, (_, i) => {
    const date = new Date(now); date.setUTCDate(date.getUTCDate() + i);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  }));
  const days = [...new Set(slots.map(s => s.dateStr))].slice(0, 2);
  const requestedTime = requestedSlot ? Date.parse(requestedSlot) : NaN;
  const requested = Number.isFinite(requestedTime) ? new Date(requestedTime).toISOString() : undefined;
  const requestedDate = requested ? etDateStr(new Date(requested)) : undefined;
  const sameDay = slots.filter(s => s.dateStr === requestedDate && Date.parse(s.iso) >= requestedTime);
  const alternatives = requested ? [...sameDay, ...slots.filter(s => !sameDay.some(candidate => candidate.iso === s.iso) && Date.parse(s.iso) >= requestedTime), ...slots.filter(s => Date.parse(s.iso) < requestedTime)].slice(0, 2) : slots.slice(0, 2);
  return {
    platform: 'AI Hidden Leads', timeZone: BUSINESS_TZ, businessHours: 'Weekdays 8 AM–6 PM Eastern', searchDays: 14, durationMinutes: SLOT_MINUTES,
    ...(requested ? { requestedSlot: requested, requestedAvailable: slots.some(s => s.iso === requested), alternatives } : {}),
    nextThreeDaysFull: !slots.some(s => firstThreeDates.has(s.dateStr)),
    nextAvailable: slots[0] || null,
    slots: days.flatMap(day => slots.filter(s => s.dateStr === day)),
  };
}
// ---------------------------------------------------------------------------
// The three-option callback offer (Ron's slot-offer method): later today,
// tomorrow morning, tomorrow afternoon — computed over the REAL free-slot
// list platformAvailability returns (chronological). Every option carries
// its TRUE day label: a band with no opening on its nominal day falls
// forward to the next real slot in that band on a later weekday, labeled
// with that later day — booking runs Monday–Friday only, so on a Friday
// the two "tomorrow" bands land on Monday and are labeled Monday, never
// "tomorrow". Bands resolve in order and never offer the same slot twice:
// when today is exhausted, later_today's fall-forward claims the next
// day's first slot and the morning band takes the following morning slot.
// Pure: list + clock in, options out.
// ---------------------------------------------------------------------------
export interface OfferOption {
  band: 'later_today' | 'tomorrow_morning' | 'tomorrow_afternoon';
  iso: string;
  dateStr: string;
  label: string;
  dayLabel: string;
  spokenLabel: string;
}
/** "Monday, December 14" — the true calendar day of an ET YYYY-MM-DD date. */
export function offerDayLabel(dateStr: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${dateStr}T12:00:00Z`));
}
const etHourOf = (iso: string) => Number(new Intl.DateTimeFormat('en-US', { timeZone: BUSINESS_TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date(iso)));
export function offerOptions(slots: ReturnType<typeof generateSlots>, now = new Date()): { laterToday: OfferOption | null; tomorrowMorning: OfferOption | null; tomorrowAfternoon: OfferOption | null } {
  const todayEt = etDateStr(now);
  const taken = new Set<string>();
  const pick = (band: OfferOption['band'], match: (s: { iso: string; dateStr: string }) => boolean): OfferOption | null => {
    const slot = slots.find(s => !taken.has(s.iso) && match(s));
    if (!slot) return null;
    taken.add(slot.iso);
    return { band, iso: slot.iso, dateStr: slot.dateStr, label: slot.label, dayLabel: offerDayLabel(slot.dateStr), spokenLabel: spokenSlotLabel(slot.iso) };
  };
  return {
    laterToday: pick('later_today', s => s.dateStr === todayEt) ?? pick('later_today', () => true),
    tomorrowMorning: pick('tomorrow_morning', s => s.dateStr > todayEt && etHourOf(s.iso) < 12),
    tomorrowAfternoon: pick('tomorrow_afternoon', s => s.dateStr > todayEt && etHourOf(s.iso) >= 12),
  };
}
export function slotIsFree(iso: string, busy: Busy[]) {
  const start = Date.parse(iso), end = start + SLOT_MINUTES * 60000;
  return busy.every(b => end <= Date.parse(b.start) || start >= Date.parse(b.end));
}
// ---------------------------------------------------------------------------
// Self-sent calendar invite (.ics)
//
// The service account can insert guest-less events on the platform calendar
// (proven shape), but Google rejects attendee invites from it on a personal
// calendar without domain-wide delegation — so the Google event stays
// guest-less (sendUpdates=none) and the CONFIRMATION EMAIL carries the
// invite as an .ics attachment the prospect adds in one tap.
// ---------------------------------------------------------------------------
/** RFC 5545 TEXT escaping: backslash first, then ; , and newlines. */
export function escapeIcsText(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}
/** RFC 5545 UTC basic stamp: YYYYMMDDTHHMMSSZ. */
export function icsUtcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}
/**
 * The METHOD:REQUEST invite attached to the booking confirmation email.
 * UID is derived from the booking's deterministic Google event id so a
 * re-sent confirmation references the same event instead of duplicating it.
 * DTSTART/DTEND are the booked slot in UTC; the Eastern wall time is spelled
 * out in the SUMMARY/DESCRIPTION so no client has to guess the zone.
 */
export function buildBookingInviteIcs(input: {
  name: string; email: string; phone?: string; businessName?: string; notes?: string;
  slotStart: string; bookingId: string; organizerEmail: string; now?: Date;
}): string {
  const start = new Date(input.slotStart);
  const end = new Date(start.getTime() + SLOT_MINUTES * 60000);
  const etWhen = start.toLocaleString('en-US', { timeZone: BUSINESS_TZ, dateStyle: 'full', timeStyle: 'short' }) + ' Eastern';
  const summary = `AI Hidden Leads implementation call — ${input.name} — ${etWhen}`;
  const description = `Confirmed by visitor for AI Hidden Leads, not the simulated business.\nName: ${input.name}\nEmail: ${input.email}\nPhone: ${input.phone || 'Not supplied'}\nBusiness: ${input.businessName || ''}\n${input.notes || ''}\nStarts: ${etWhen} (30 minutes).`;
  const lines = [
    'BEGIN:VCALENDAR',
    'PRODID:-//AI Hidden Leads//Booking//EN',
    'VERSION:2.0',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${input.bookingId.replace(/-/g, '')}@aihiddenleads.com`,
    `DTSTAMP:${icsUtcStamp(input.now ?? new Date())}`,
    `DTSTART:${icsUtcStamp(start)}`,
    `DTEND:${icsUtcStamp(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `ORGANIZER:mailto:${input.organizerEmail}`,
    `ATTENDEE;CN=${escapeIcsText(input.name)};RSVP=TRUE:mailto:${input.email}`,
    'STATUS:CONFIRMED',
    'SEQUENCE:0',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n') + '\r\n';
}
/**
 * True when a candidate slot's full [start, start+SLOT_MINUTES) interval does
 * not overlap a stored reservation's [slot_start, slot_start+SLOT_MINUTES)
 * interval. Interval overlap (not exact-start matching) so a reservation made
 * off the current grid — e.g. a legacy 15-minute-era booking at :15 — still
 * blocks the whole 30-minute slot it lands in.
 */
export function slotConflictsWithReservation(iso: string, reservations: { slot_start: string }[]) {
  const start = Date.parse(iso), end = start + SLOT_MINUTES * 60000;
  return reservations.some(r => {
    const rStart = Date.parse(r.slot_start);
    return Number.isFinite(rStart) && start < rStart + SLOT_MINUTES * 60000 && rStart < end;
  });
}

// ---------------------------------------------------------------------------
// Direct Google Calendar access (replaces the Lovable connector gateway).
//
// Auth design: a Google Cloud service account that Tony's calendar is shared
// with ("Make changes to events"). The edge function mints short-lived access
// tokens itself via the service-account JWT (RS256) flow — no OAuth consent,
// no refresh token, nothing that expires weekly. The service account's only
// power is over calendars explicitly shared with it, scoped to Calendar
// events read/write.
//
// Required Supabase secrets:
//   GOOGLE_SA_CLIENT_EMAIL  e.g. aspen-platform-calendar@<project>.iam.gserviceaccount.com
//   GOOGLE_SA_PRIVATE_KEY   the SA key's PEM private key (real newlines or \n escapes)
// Optional:
//   GOOGLE_SA_TOKEN_URI     defaults to https://oauth2.googleapis.com/token
// ---------------------------------------------------------------------------
const GOOGLE_CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach(b => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function googleAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.token;
  const clientEmail = Deno.env.get('GOOGLE_SA_CLIENT_EMAIL');
  // Supabase secrets may carry the PEM with literal "\n" escapes instead of newlines.
  const privateKey = Deno.env.get('GOOGLE_SA_PRIVATE_KEY')?.replace(/\\n/g, '\n');
  const tokenUri = Deno.env.get('GOOGLE_SA_TOKEN_URI') || 'https://oauth2.googleapis.com/token';
  if (!clientEmail || !privateKey) throw new Error('Google Calendar is not connected. No availability or booking can be confirmed.');

  const now = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const header = base64UrlEncode(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const payload = base64UrlEncode(enc.encode(JSON.stringify({
    iss: clientEmail, scope: CALENDAR_SCOPE, aud: tokenUri, iat: now, exp: now + 3600,
  })));
  const unsigned = `${header}.${payload}`;
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8', pemToArrayBuffer(privateKey), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'],
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, enc.encode(unsigned));
  const jwt = `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) throw new Error('Google Calendar is not connected. No availability or booking can be confirmed.');
  // Cache for the token's lifetime minus a safety margin; isolates stay warm across calls.
  const ttlSeconds = Number(data.expires_in) > 120 ? Number(data.expires_in) - 60 : 3000;
  cachedToken = { token: data.access_token, expiresAt: Date.now() + ttlSeconds * 1000 };
  return cachedToken.token;
}

export async function calendarRequest(path: string, body?: unknown) {
  const token = await googleAccessToken();
  const res = await fetch(`${GOOGLE_CALENDAR_API}${path}`, {
    method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Google Calendar request failed (${res.status}). No appointment has been confirmed.`);
  return res.json();
}
export async function platformAvailability(db: any) {
  const slots = generateSlots();
  if (!slots.length) return [];
  const query = new URLSearchParams({
    timeMin: slots[0].iso, timeMax: new Date(Date.parse(slots[slots.length - 1].iso) + SLOT_MINUTES * 60000).toISOString(),
    singleEvents: 'true', maxResults: '250', fields: 'nextPageToken,items(status,transparency,start,end)',
  });
  const busy: Busy[] = [];
  for (let page = 0; page < 20; page++) {
    const result = await calendarRequest(`/calendars/${encodeURIComponent(PLATFORM_CALENDAR)}/events?${query}`);
    if (!Array.isArray(result.items)) throw new Error('Google Calendar availability could not be verified.');
    busy.push(...timedBusyIntervals(result.items));
    if (!result.nextPageToken) break;
    if (page === 19) throw new Error('Calendar has too many events to verify safely. Please contact our team.');
    query.set('pageToken', result.nextPageToken);
  }
  const { data, error } = await db.from('implementation_calls').select('slot_start').neq('status', 'cancelled').gte('slot_start', slots[0].iso);
  if (error) throw new Error('Appointment availability could not be checked.');
  const reservations = (data || []) as { slot_start: string }[];
  return slots.filter(s => !slotConflictsWithReservation(s.iso, reservations) && slotIsFree(s.iso, busy));
}
export async function bookPlatformCall(db: any, details: { name: string; email: string; phone?: string; businessName?: string; notes?: string; slotStart: string; smsConsent?: boolean }) {
  // SLOT ISO NORMALIZATION (2026-12-11): the model reasons in Eastern
  // and hands the card an offset ISO ("2026-12-11T17:00:00-05:00")
  // while every slot in the availability list is a UTC Zulu ISO —
  // the raw string check below refused a genuinely free 5:00 PM slot
  // live (Ron's homepage session + the EMD text-harness run: Sara
  // promised 5 PM, the server answered "not available", she had to
  // re-offer). Parse once to the canonical instant, exactly as
  // isValidSlot and voiceAvailability already do, and use the
  // canonical form for the check, the row, the calendar event and
  // the return — the stored slot_start stays Zulu, as the /book page
  // already writes it.
  const slotStart = new Date(details.slotStart).toISOString();
  if (!isValidSlot(slotStart)) throw new Error('Choose an upcoming 30-minute weekday slot during 8 AM–6 PM Eastern, at least two hours ahead.');
  const available = await platformAvailability(db);
  if (!available.some(s => s.iso === slotStart)) throw new Error('That time is not available on the sales calendar. Please choose another.');
  // sms_consent exists only after the followup-pack migration; the insert
  // retries without it when the column is absent so bookings never break
  // on deploy ordering.
  const baseRow = { name: details.name, email: details.email, phone: details.phone || null, business_name: details.businessName || null, notes: details.notes || null, slot_start: slotStart, status: 'pending' };
  let ins = await db.from('implementation_calls').insert({ ...baseRow, sms_consent: details.smsConsent === true }).select('id').single();
  if (ins.error && /sms_consent/.test(String(ins.error.message || ''))) {
    ins = await db.from('implementation_calls').insert(baseRow).select('id').single();
  }
  const { data, error } = ins;
  if (error || !data) throw new Error('That appointment could not be reserved. Please refresh availability.');
  try {
    // Deterministic id prevents duplicate events when a provider response is lost.
    // Guest-less on purpose: Google rejects attendee invites from the
    // service account on this personal calendar (no domain-wide
    // delegation), so the event stays on the platform calendar only and
    // the prospect's invite travels as an .ics attachment on the
    // confirmation email instead (see buildBookingInviteIcs).
    const eventId = data.id.replace(/-/g, '');
    const event = await calendarRequest(`/calendars/${encodeURIComponent(PLATFORM_CALENDAR)}/events?sendUpdates=none`, {
      id: eventId, summary: `AI Hidden Leads implementation call — ${details.name}`,
      description: `Confirmed by visitor for AI Hidden Leads, not the simulated business.\nName: ${details.name}\nEmail: ${details.email}\nPhone: ${details.phone || 'Not supplied'}\nBusiness: ${details.businessName || ''}\n${details.notes || ''}`,
      start: { dateTime: slotStart, timeZone: BUSINESS_TZ }, end: { dateTime: new Date(Date.parse(slotStart) + SLOT_MINUTES * 60000).toISOString(), timeZone: BUSINESS_TZ },
    });
    if (!event.id) throw new Error('Calendar did not confirm the appointment.');
    const { error: updateError } = await db.from('implementation_calls').update({ status: 'confirmed' }).eq('id', data.id);
    if (updateError) return { ok: true, calendarConfirmed: true, slotStart, bookingId: data.id, warning: 'Calendar event saved; appointment record reconciliation needed.' };
    return { ok: true, calendarConfirmed: true, slotStart, bookingId: data.id };
  } catch (e) {
    // Keep the reservation on uncertain provider failures; do not retry or offer this slot again.
    throw e;
  }
}
