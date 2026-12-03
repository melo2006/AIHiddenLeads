/**
 * LANGUAGE OFFER-AND-CONFIRM (Ron's rule, 2026-12-02) — a per-lead
 * demo behavior, OFF by default for every lead.
 *
 * Ron's rule: some businesses serve customers who speak another
 * language (first case: Pro Car Auto Body Shop — Brazilian-owned,
 * many customers speak Brazilian Portuguese or Spanish). On a lead
 * with this setting, the demo agent may NOTICE a visitor speaking
 * one of the offered languages clearly and OFFER the switch, in the
 * visitor's language — and switch ONLY when the visitor explicitly
 * confirms. Detection alone never authorizes a switch; an accent
 * never authorizes anything; a garbled or unclear turn is never a
 * trigger. This is an offer-and-confirm protocol layered on top of
 * the standing language lock (conversation-language.ts), whose rule
 * for every other session is unchanged: start in the authorized
 * language, switch only on a clear directed request.
 *
 * WHERE THE SETTING LIVES: this module's LEAD_LANGUAGE_OFFERS map —
 * a structured, server-side per-lead settings record, consumed by
 * gemini-session at composition time (the same trust pattern as the
 * pinned-lead and example-pack maps: the setting is derived from the
 * lead row the server itself fetched, never from anything the
 * client sent). gemini-session stamps it into the session config as
 * `languageOffer` and splices languageOfferProtocol() into the
 * composed system prompt. The lead's stored knowledge text is NOT
 * edited — the protocol is behavior, not business facts.
 *
 * THE CONFIRMATION GATE: the Live proxy authorizes
 * select_conversation_language only against the visitor's own words
 * (requestedConversationLanguage). A bare "sim" / "sí" answering an
 * offer names no language and matches no directed-request pattern,
 * so the proxy additionally corroborates on offer-stamped sessions
 * only: the model's own just-completed turn must have contained an
 * offer for that language (offeredLanguageInModelTurn) AND the
 * visitor's answering utterance must be an affirmation in it
 * (languageOfferAffirmation). Both halves are checked against the
 * actual transcripts server-side — the same corroboration pattern
 * the end_conversation gate uses. Sessions without the stamp get
 * none of this: the directed-request rule stands alone, exactly as
 * before.
 */

export interface LanguageOfferSetting {
  /** Conversation-language names, as used across conversation-language.ts. */
  languages: string[];
}

/**
 * Per-lead offer settings, keyed by lead id. An absent lead has NO
 * offer behavior — the standard explicit-request rule stands.
 *
 * Pro Car Auto Body Shop (Ron's first customer prospect, 2026-12-02):
 * Brazilian-owned; the owner asked for Portuguese + Spanish offers
 * ahead of the meeting with Tiago and his designer Bruno.
 */
export const LEAD_LANGUAGE_OFFERS: Record<string, LanguageOfferSetting> = {
  '488bae46-10ef-48db-85b0-60fa0dd80449': { languages: ['Portuguese', 'Spanish'] },
};

/** The offer setting for a lead, or null when the lead has none. */
export function languageOfferForLead(leadId: unknown): LanguageOfferSetting | null {
  if (typeof leadId !== 'string') return null;
  const setting = LEAD_LANGUAGE_OFFERS[leadId];
  if (!setting || !Array.isArray(setting.languages)) return null;
  const languages = setting.languages.filter((l) => typeof l === 'string' && l.trim().length > 0);
  return languages.length ? { languages } : null;
}

// ---------------------------------------------------------------------------
// PER-LEAD TRANSFER TARGETS (installed mode, 2026-12-02) — a second
// server-side per-lead setting living next to LEAD_LANGUAGE_OFFERS,
// resolved with the same trust pattern: gemini-session looks the
// target up from the lead id IT fetched server-side, never from
// anything the client sent (repo rule: browser handoffs are
// authorized from server-issued session capabilities and saved
// destinations — a client-supplied telephone target is never
// accepted). When an installed-mode (clientDemo) composition
// resolves a target, businessInstalledConfig stamps the real number
// (and the manager name, when one is stored) onto the session
// config, gemini-session's existing
// handoff gate (transferDestination in browser-handoff.ts) issues
// the browser-handoff token, and the installed prompt gains the
// Talk-to-manager honesty rule. A lead with NO entry composes
// byte-identically to before: no number, no token, the in-role
// warm-transfer presentation with its callback fallback.
// ---------------------------------------------------------------------------

export interface LeadTransferTarget {
  /** E.164 destination the browser handoff dials. */
  transferPhone: string;
  /** OPTIONAL: the person the handoff names — the prompt's
   *  transfer target and the whisper briefing's manager name.
   *  Absent/empty is a VALID target (generic-name rule, 2026-12-03):
   *  Aspen then refers to whoever answers generically — "a member
   *  of our team", or by role when the conversation gives one —
   *  and never uses or invents a personal name for them. */
  transferManagerName?: string;
}

/**
 * Per-lead transfer targets, keyed by lead id.
 *
 * Pro Car Auto Body Shop (488bae46…): the /clients/ page is Ron's
 * own sales demo for the Dec 3, 2026 meeting with Tiago and Bruno —
 * Ron plays the shop's person live in the room, so the demo target
 * is Ron's own mobile. A real install re-points this entry at the
 * business's own transfer number (Tiago's cell, already recorded in
 * the lead's CLIENT SETUP knowledge) at go-live.
 *
 * NO NAME is stored for this target on purpose (Ron's direction,
 * 2026-12-03): whoever answers that number — Ron in the demo,
 * Tiago, or office staff on a real install — is not Aspen's to
 * name, so the prompt and the whisper briefing speak generically.
 */
export const LEAD_TRANSFER_TARGETS: Record<string, LeadTransferTarget> = {
  '488bae46-10ef-48db-85b0-60fa0dd80449': { transferPhone: '+19547706622' },
};

/**
 * The transfer target for a lead, or null when the lead has none.
 * Stored values are never trusted blindly: the phone must be a
 * well-formed E.164 number (the same shape transferDestination
 * accepts), else the lead resolves to null and composes exactly as
 * a lead with no entry. The NAME is optional: a non-empty stored
 * name rides along; an absent/empty name is a valid generic-name
 * target, NOT a rejection.
 */
export function transferTargetForLead(leadId: unknown): LeadTransferTarget | null {
  if (typeof leadId !== 'string') return null;
  const target = LEAD_TRANSFER_TARGETS[leadId];
  if (!target) return null;
  const transferPhone = typeof target.transferPhone === 'string' ? target.transferPhone.trim() : '';
  const transferManagerName = typeof target.transferManagerName === 'string' ? target.transferManagerName.trim() : '';
  if (!/^\+[1-9]\d{7,14}$/.test(transferPhone)) return null;
  return transferManagerName ? { transferPhone, transferManagerName } : { transferPhone };
}

// ---------------------------------------------------------------------------
// AGENT-DRAFT TRANSFER TARGETS (installed mode, 2026-12-03 — Ron's
// direction): the business's OWN saved settings win over the map.
// A lead linked to a demo agent (leads.demo_agent_id) carries its
// transfer number in that agent's draft — the same transferPhone /
// transferManagerName pair the wizard and the /account Conversation
// settings edit — so changing the number in the business's own
// screens changes where the installed demo rings, with no code
// change. gemini-session fetches that draft server-side (the lead
// row it already fetched names the agent; the client never supplies
// either), and resolution is: agent draft first, the per-lead map
// above as fallback, null when neither carries a usable number —
// a lead with neither composes byte-identically to before.
// ---------------------------------------------------------------------------

/**
 * The transfer target stored on a voice agent's DRAFT, or null when
 * the draft carries no usable number. Same validation discipline as
 * transferTargetForLead: the phone must be a well-formed E.164
 * number, else null; the manager name is optional and rides along
 * only when non-empty (generic-name rule).
 */
export function transferTargetFromAgentDraft(draft: unknown): LeadTransferTarget | null {
  if (!draft || typeof draft !== 'object') return null;
  const record = draft as Record<string, unknown>;
  const transferPhone = typeof record.transferPhone === 'string' ? record.transferPhone.trim() : '';
  const transferManagerName = typeof record.transferManagerName === 'string' ? record.transferManagerName.trim() : '';
  if (!/^\+[1-9]\d{7,14}$/.test(transferPhone)) return null;
  return transferManagerName ? { transferPhone, transferManagerName } : { transferPhone };
}

/**
 * Installed-mode transfer-target resolution: the lead's linked
 * agent draft (the business's own saved settings) wins; the
 * per-lead map entry is the fallback; neither → null.
 */
export function resolveInstalledTransferTarget(leadId: unknown, agentDraft: unknown): LeadTransferTarget | null {
  return transferTargetFromAgentDraft(agentDraft) ?? transferTargetForLead(leadId);
}

// ---------------------------------------------------------------------------
// ADMIN LIVE-TRANSFER OVERRIDE (2026-12-03 — Ron's direction): while
// presenting a demo, Ron (signed in as a platform admin) can type a
// prospect's number into the on-page "Admin — live transfer" panel
// ("give me your number, I'll show you the demo as if you were the
// owner") and have THAT session's Talk-to-manager handoff ring it.
// The trust pattern is the mirror image of the settings above: the
// number DOES arrive from the client — but gemini-session honors it
// ONLY when the request's own bearer token resolves, server-side,
// to a voice_platform_roles row with role 'admin' (the same role
// record the function already loads for its other gates). An
// anonymous visitor, a signed-in non-admin, or a malformed payload
// resolves to null and the session composes exactly as it would
// have without the field — the panel is not rendered for them
// either, but the server check is the one that counts. When it
// resolves, the override wins over every other target source for
// that one session (agent draft, per-lead map, published snapshot)
// and the session config carries the adminTransferOverride stamp.
// ---------------------------------------------------------------------------

/**
 * Validate a client-sent transfer override payload: an object whose
 * phone is a well-formed E.164 number (the same shape
 * transferDestination accepts); the name is optional and rides
 * along only when non-empty (generic-name rule). Anything else —
 * non-object, missing/non-string phone, a number that is not E.164
 * — resolves to null.
 */
export function transferTargetFromOverride(override: unknown): LeadTransferTarget | null {
  if (!override || typeof override !== 'object') return null;
  const record = override as Record<string, unknown>;
  const transferPhone = typeof record.phone === 'string' ? record.phone.trim() : '';
  const transferManagerName = typeof record.name === 'string' ? record.name.trim() : '';
  if (!/^\+[1-9]\d{7,14}$/.test(transferPhone)) return null;
  return transferManagerName ? { transferPhone, transferManagerName } : { transferPhone };
}

/**
 * The admin gate on the override: ONLY a platform admin's payload
 * resolves to a target. `role` is the caller's voice_platform_roles
 * role as loaded server-side by gemini-session from the request's
 * bearer token — never a client-supplied claim.
 */
export function resolveAdminTransferOverride(role: unknown, override: unknown): LeadTransferTarget | null {
  if (role !== 'admin') return null;
  return transferTargetFromOverride(override);
}

/**
 * Validate a session config's `languageOffer` stamp (written by
 * gemini-session from languageOfferForLead). Stored values are never
 * trusted blindly: anything malformed resolves to null, which keeps
 * the proxy's confirmation gate closed.
 */
export function languageOfferFromConfig(config: unknown): LanguageOfferSetting | null {
  if (!config || typeof config !== 'object') return null;
  const stamp = (config as Record<string, unknown>).languageOffer;
  if (!stamp || typeof stamp !== 'object') return null;
  const languages = (stamp as Record<string, unknown>).languages;
  if (!Array.isArray(languages)) return null;
  const clean = languages.filter((l): l is string => typeof l === 'string' && l.trim().length > 0);
  return clean.length ? { languages: clean } : null;
}

/**
 * The canonical offer lines, one per language — spoken IN the
 * visitor's language, as the offer's own short turn. Brazilian
 * Portuguese only (the product's only Portuguese), matching Ron's
 * example: detect Portuguese, then ask in Portuguese whether they
 * would like to continue in Portuguese.
 */
export const LANGUAGE_OFFER_LINES: Record<string, string> = {
  Portuguese: 'Notei que você está falando português. Quer que eu continue em português?',
  Spanish: 'Noté que está hablando español. ¿Quiere que continúe en español?',
  French: 'Je remarque que vous parlez français. Voulez-vous que je continue en français?',
  German: 'Ich merke, dass Sie Deutsch sprechen. Möchten Sie, dass ich auf Deutsch fortfahre?',
  Italian: 'Noto che sta parlando italiano. Vuole che continui in italiano?',
};

/**
 * The protocol spliced into an offer-stamped demo's system prompt.
 * It is written as a narrow, explicit companion to the language
 * lock: detection authorizes ONLY the one-line offer; the switch
 * still needs the visitor's confirmation (or their own clear
 * directed request, which the lock already honors).
 */
export function languageOfferProtocol(languages: string[]): string {
  const names = languages.join(' or ');
  const lines = languages
    .filter((l) => LANGUAGE_OFFER_LINES[l])
    .map((l) => `- ${l}: "${LANGUAGE_OFFER_LINES[l]}"`)
    .join('\n');
  return `LANGUAGE OFFER — OFFER AND CONFIRM (this business only): many of this business's customers speak ${names}. If a visitor speaks to you CLEARLY in one of those languages — real words and sentences you can understand, never just an accent, a foreign-sounding name, or a garbled or unclear turn — you may make ONE brief offer to continue in that language. Say the offer as its own short line, IN the visitor's language, and nothing else in that language yet:
${lines}
Then wait for their answer and keep helping in your current language. Switch ONLY if they clearly confirm the offer: a plain yes answering your offer counts ("sim", "sí", "yes"), and so does asking in their own words (for example "pode falar português" or "habla español, por favor"). On a confirmation, call select_conversation_language for that language and continue in it only after the call succeeds. If they decline, ignore the offer, or change the subject, stay in your current language and do not offer that language again. NEVER switch because of an accent or a guess: detection alone never authorizes a switch — only the visitor's confirmation of your offer, or their own clear directed request, does. A turn you cannot clearly understand is never a trigger: follow the unclear-turn rule and do not mention language at all. This single offer sentence is the one exception to speaking only your current language before a switch is authorized.`;
}

// ---------------------------------------------------------------------------
// Proxy-side corroboration matchers. Pure and deterministic so the
// unit tests can pin them against real offer/answer shapes.
// ---------------------------------------------------------------------------

/** How a language is named — in English or in itself. */
const LANGUAGE_NAMES: Record<string, RegExp> = {
  Portuguese: /português|portugues|portuguese/i,
  Spanish: /español|espanol|spanish/i,
  French: /français|francais|french/i,
  German: /deutsch|german/i,
  Italian: /italiano|italian/i,
  English: /english|inglês|inglés/i,
};

/** Signals that a model turn OFFERED a switch (not merely mentioned
 *  a language): a question, or an offer verb phrase in any of the
 *  languages this product speaks. */
const OFFER_SIGNALS = /(\?|would you like|do you want|quer\b|quiere|gostaria|prefere|prefiere|continue in|continuar em|continuar en|switch to|mudar para|cambiar a|passar para|seguir em|seguir en)/i;

/**
 * The language a completed model turn offered to switch to, among
 * `languages` — or null when the turn offered none of them. A turn
 * that merely MENTIONS a language ("we also serve Portuguese
 * speakers") is not an offer: the language name and an offer signal
 * must both be present.
 */
export function offeredLanguageInModelTurn(modelText: string, languages: string[]): string | null {
  if (typeof modelText !== 'string' || !modelText.trim()) return null;
  for (const language of languages) {
    const names = LANGUAGE_NAMES[language];
    if (names && names.test(modelText) && OFFER_SIGNALS.test(modelText)) return language;
  }
  return null;
}

/** Strong affirmatives per offered language — the visitor's own yes. */
const STRONG_AFFIRMATIVES: Record<string, string[]> = {
  Portuguese: ['sim', 'claro', 'quero'],
  Spanish: ['sí', 'si', 'claro', 'quiero'],
  French: ['oui', 'bien', 'sûr', 'sur'],
  German: ['ja', 'gerne', 'klar'],
  Italian: ['sì', 'si', 'certo', 'voglio'],
};
/** An answer in English confirms an offer in any language. */
const ENGLISH_AFFIRMATIVES = ['yes', 'yeah', 'yep', 'sure'];
/** Filler that may ride along with a strong affirmative — politeness
 *  and short confirmations, never content words. */
const AFFIRMATION_FILLER = new Set([
  'por', 'favor', 'please', 'que', 'com', 'certeza', 'isso', 'pode', 'ser',
  'tá', 'ta', 'bom', 'está', 'esta', 'bien', 'vale', 'de', 'acuerdo', 'ok',
  'okay', 'mesmo', 'go', 'ahead', 'obrigado', 'obrigada', 'gracias', 'merci',
  'obrigado', 'claro', 'quero', 'quiero', 'sim', 'sí', 'si', 'oui', 'ja',
]);
/** Any negation anywhere in the utterance kills the affirmation. */
const AFFIRMATION_NEGATIONS = new Set([
  'não', 'nao', 'no', 'nunca', 'jamás', 'jamas', 'nope', 'not', 'non', 'nein', 'nunca',
]);

/**
 * Whether a visitor utterance is a plain confirmation of an offer of
 * `language`: SHORT (at most 8 words), built only from that
 * language's strong affirmatives (+ English yes-forms) and politeness
 * filler, with at least one strong affirmative and no negation.
 * Anything with real content words ("sim, e quanto custa o reparo?")
 * is NOT a bare confirmation — it either carries its own directed
 * request (handled by requestedConversationLanguage) or it is a new
 * topic, and the offer lapses.
 */
export function languageOfferAffirmation(text: string, language: string): boolean {
  if (typeof text !== 'string') return false;
  const words = text.toLowerCase().replace(/[¡!¿?.,;:()"“”]/g, ' ').split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 8) return false;
  if (words.some((w) => AFFIRMATION_NEGATIONS.has(w))) return false;
  const strong = new Set([...(STRONG_AFFIRMATIVES[language] || []), ...ENGLISH_AFFIRMATIVES]);
  if (!words.some((w) => strong.has(w))) return false;
  return words.every((w) => strong.has(w) || AFFIRMATION_FILLER.has(w));
}
