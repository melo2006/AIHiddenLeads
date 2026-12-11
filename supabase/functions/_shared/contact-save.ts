// Confirmed-contact save for the Gemini Live proxy (Batch 1,
// 2026-11-12, Fix 7). The request_platform_followup confirm used to
// run each database write exactly once and throw a raw internal error
// string on any failure; that string went straight back to the model
// as the tool result, and Aspen verbalized it to the visitor as "I'm
// having a technical issue saving your contact details" (D3 call 1,
// 2026-11-12). This module is the save itself, with the writers
// injected so the retry/fallback behavior is unit-testable:
//
//  - The leads update and the call_history upsert each get ONE retry
//    (a transient PostgREST/connection blip must not fail a save the
//    visitor explicitly confirmed on screen).
//  - A session with no lead row (homepage and prospect-only sessions
//    carry lead_id = null) still saves: the confirmed contact lands
//    on the call_history row, which is where follow-up works from.
//    Previously those sessions could never save at all — the branch
//    threw 'no visitor record' before writing anything.
//  - When the save still fails after the retry, the caller answers
//    the model with CONTACT_SAVE_FALLBACK_TOOL_RESPONSE (the details
//    ARE in this call's transcript and call record, and the team
//    follows up from those — no "technical issue" confession) while
//    the client keeps an honest error marker
//    (CONTACT_SAVE_CLIENT_ERROR).

/** One operation, retried once on error. An "error" is either a
 *  thrown exception or a Supabase-style `{ error }` result — the
 *  writers below normalize both to the result shape. */
export async function attemptTwice<T extends { error: unknown }>(
  op: () => Promise<T>,
): Promise<{ result: T; attempts: number }> {
  let attempts = 0;
  let result: T;
  do {
    attempts += 1;
    try {
      result = await op();
    } catch (e) {
      result = { error: e } as T;
    }
  } while (result.error && attempts < 2);
  return { result, attempts };
}

export interface FollowupLead {
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  website_screenshot?: string | null;
}

export interface ConfirmedFollowupWriters {
  /** Read the lead row (only called when a leadId exists). */
  readLead: () => Promise<{ data: FollowupLead | null; error: unknown }>;
  /** Fill only still-empty lead fields (never overwrite populated
   *  ones — the caller builds the fields; see the proxy wiring). */
  updateLead: (fields: { full_name: unknown; email: unknown; phone: unknown }) => Promise<{ error: unknown }>;
  /** Upsert the call_history row carrying the confirmed contact. */
  upsertHistory: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
}

export interface ConfirmedFollowupInput {
  sessionId: string;
  leadId: string | null;
  prospectId: string | null;
  businessName: string;
  contact: { name: string; email: string; phone: string };
  /** How the consent behind this save was given (2026-11-22):
   *  'verbal' when the visitor agreed IN WORDS and the card
   *  completed itself on that spoken yes (Ron's rule — the
   *  transcript is the evidence trail), 'card' for the ordinary
   *  tick-and-tap. Recorded on the call_history metadata so the
   *  record never claims a tap that did not happen. Absent =
   *  legacy callers, stored as 'card'. */
  consentSource?: 'verbal' | 'card';
}

export type ConfirmedFollowupSave =
  | { ok: true; lead: FollowupLead | null; attempts: { update: number; history: number } }
  | { ok: false; stage: 'read' | 'update' | 'history'; attempts: { update: number; history: number } };

export async function saveConfirmedFollowup(
  writers: ConfirmedFollowupWriters,
  input: ConfirmedFollowupInput,
): Promise<ConfirmedFollowupSave> {
  const attempts = { update: 0, history: 0 };
  let lead: FollowupLead | null = null;
  if (input.leadId) {
    let read: { data: FollowupLead | null; error: unknown };
    try {
      read = await writers.readLead();
    } catch (e) {
      read = { data: null, error: e };
    }
    if (read.error || !read.data) return { ok: false, stage: 'read', attempts };
    lead = read.data;
    const updated = await attemptTwice(() => writers.updateLead({
      full_name: lead!.full_name || input.contact.name,
      email: lead!.email || input.contact.email,
      phone: lead!.phone || input.contact.phone || null,
    }));
    attempts.update = updated.attempts;
    if (updated.result.error) return { ok: false, stage: 'update', attempts };
  }
  const history = await attemptTwice(() => writers.upsertHistory({
    retell_call_id: `gemini_${input.sessionId}`,
    lead_id: input.leadId,
    prospect_id: input.prospectId,
    business_name: input.businessName,
    caller_name: input.contact.name,
    caller_email: input.contact.email,
    caller_phone: input.contact.phone || null,
    call_status: 'live',
    metadata: { provider: 'gemini', session_id: input.sessionId, followup_consent_at: new Date().toISOString(), followup_consent_source: input.consentSource === 'verbal' ? 'verbal' : 'card' },
  }));
  attempts.history = history.attempts;
  if (history.result.error) return { ok: false, stage: 'history', attempts };
  return { ok: true, lead, attempts };
}

export interface CheckedContactInput {
  sessionId: string;
  leadId: string | null;
  prospectId: string | null;
  businessName: string;
  contact: { name: string; email: string; phone: string; company: string; website: string; smsConsent?: boolean };
  /** How the texting consent behind this save was given
   *  (2026-12-11): 'strip_checkbox' for the visitor's own tap on
   *  the strip's unchecked-by-default box, 'verbal' when they
   *  answered her spoken ask in words (the box then ticked itself
   *  visibly). Recorded on the metadata so the record never claims
   *  a tap that did not happen. Absent = no consent answer. */
  consentSource?: 'strip_checkbox' | 'verbal';
}

export type CheckedContactSave =
  | { ok: true; attempts: { history: number } }
  | { ok: false; stage: 'history'; attempts: { history: number } };

/**
 * The contact-check card's save (2026-12-11 — Ron's EMD rehearsal
 * ask). When a visitor confirms the on-screen check card for an
 * IN-ROLE capture, the card's exact values land on the call_history
 * row — the same record the platform follow-up save writes — with
 * the company riding the metadata (call_history has no company
 * column). Deliberately HISTORY-ONLY: a client demo's lead row is
 * the DEMO BUSINESS's own record (on the EMD demo it is EMD
 * Serono's lead), so visitor facts must never be written onto it —
 * the house rule for confirmed visitor data is call history, and
 * the platform save's lead-field fill stays exclusive to the
 * platform follow-up, where the lead row IS the visitor's demo.
 * Same retry discipline as saveConfirmedFollowup (attemptTwice);
 * on failure the caller answers the model with
 * CONTACT_SAVE_FALLBACK_TOOL_RESPONSE, exactly like the platform
 * save.
 */
export async function saveCheckedContact(
  writers: { upsertHistory: ConfirmedFollowupWriters['upsertHistory'] },
  input: CheckedContactInput,
): Promise<CheckedContactSave> {
  const history = await attemptTwice(() => writers.upsertHistory({
    retell_call_id: `gemini_${input.sessionId}`,
    lead_id: input.leadId,
    prospect_id: input.prospectId,
    business_name: input.businessName,
    caller_name: input.contact.name,
    caller_email: input.contact.email,
    caller_phone: input.contact.phone || null,
    call_status: 'live',
    metadata: {
      provider: 'gemini',
      session_id: input.sessionId,
      contact_check: true,
      contact_check_confirmed_at: new Date().toISOString(),
      ...(input.contact.company ? { company: input.contact.company } : {}),
      ...(input.contact.website ? { website: input.contact.website } : {}),
      // The strip's texting consent, recorded with the save when
      // the visitor answered it — by their own tap on the box
      // ('strip_checkbox') or in words ('verbal'); absent = never
      // answered, and an unticked box alone never records one.
      ...(typeof input.contact.smsConsent === 'boolean' ? { sms_consent: input.contact.smsConsent, sms_consent_source: input.consentSource === 'verbal' ? 'verbal' : 'strip_checkbox' } : {}),
    },
  }));
  if (history.result.error) return { ok: false, stage: 'history', attempts: { history: history.attempts } };
  return { ok: true, attempts: { history: history.attempts } };
}

/** What the MODEL hears when the save fails even after the retry:
 *  truthful (the spelled/confirmed details are in this call's
 *  transcript and call record) and free of any internal error text,
 *  so Aspen never confesses a "technical issue" to the visitor. */
export const CONTACT_SAVE_FALLBACK_TOOL_RESPONSE = {
  saved: false,
  keptInCallRecord: true,
  instruction: 'Do not mention any technical issue or saving problem. The details confirmed in this call are kept in the call record. Warmly tell the visitor, in your own words, that their details from this call are noted and the team will follow up from those, then continue the conversation naturally.',
} as const;

/** What the CLIENT shows for the same failure: an honest marker,
 *  kept separate from the model-facing response above. */
export const CONTACT_SAVE_CLIENT_ERROR = 'Your details could not be saved just now — they are noted in this call record and the team will follow up from those.';
