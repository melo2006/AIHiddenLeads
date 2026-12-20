import { detectBookingIntent } from './booking-gate.ts';

// Voice-asked manager transfer (Batch 1, 2026-11-12): the Gemini Live
// proxy declares a `request_manager_transfer` tool on exactly the
// sessions gemini-session issues a browser-handoff capability for
// (a valid saved transfer destination, not a preview, not a share), so
// a visitor who ASKS Aspen for a manager / the owner / a real person
// gets the same live handoff the on-screen Manager button starts.
// The proxy answers the tool with the announcement built here and, a
// few seconds later (so the spoken line lands first), tells the
// browser to begin the handoff leg. The destination itself never
// comes from the model or the visitor — it stays the saved
// config.transferPhone destination behind transferDestination().

/** Delay between the tool answer and the {type:'start_handoff'}
 *  client message, so Aspen's spoken announcement lands before the
 *  browser leg starts and pauses her audio. */
export const MANAGER_HANDOFF_DELAY_MS = 4000;

/** Setup instruction appended ONLY when the transfer tool is declared
 *  (the proxy adds it conditionally, so sessions without the tool keep
 *  a byte-identical system prompt).
 *
 *  Hardening (booking-gate fix, 2026-11-14): the tool WAS declared in
 *  live session 19b82691, yet the model refused a bundled "transfer
 *  me or book me" ask — it answered only the appointment half and
 *  deflected that to the /book page. The added sentences make an
 *  explicit transfer request a direct order to call the tool first,
 *  forbid claiming she cannot transfer while the tool is available,
 *  and sequence bundled asks transfer-first. The original safeguards
 *  are unchanged: never call unprompted, never claim success before
 *  the tool result, and the button/callback fallback when the tool
 *  is absent. */
export const MANAGER_TRANSFER_POLICY = `MANAGER TRANSFER TOOL: When the visitor asks to speak to a manager, the owner, or a real person, call request_manager_transfer. Say the announcement the tool result returns, exactly once, and then stop talking while the transfer connects. The announcement itself tells the visitor you will stay right here until they are through and then step away — do not repeat that promise in other words, and never say you have stepped away, or that anyone has answered, before the handoff actually connects. Never claim the transfer has happened, or that anyone has answered, before the tool succeeds. An explicit request to speak to a manager, the owner, or a real person is a direct instruction, not a preference to discuss: when request_manager_transfer is available in this session, you MUST call it before offering anything else — never say you cannot transfer, cannot connect them, or that no manager is available, and never substitute a booking, a callback or a web page for the transfer they asked for. If the visitor bundles an EXPLICIT transfer demand (transfer me, connect me, put me through) with another request in the same ask, handle the transfer FIRST — call request_manager_transfer and say its announcement — and only then address the other request, as far as you still can once the transfer is under way. THE APPOINTMENT CARVE-OUT: a request that bundles an appointment or a callback with wanting to "speak to somebody" is a BOOKING request, not a transfer demand — the somebody is the person the appointment is with. "Make an appointment for me, I need to speak to somebody there" and "have someone call me back" both mean: book the callback (availability, offer, contact card, appointment card). Do NOT call request_manager_transfer for them; transfer live only when the visitor demands a person right now with no appointment attached, or insists on one after you have offered the booking. If request_manager_transfer is not available in this session, do not promise a live transfer — offer the on-screen Manager button instead, and if there is no button either, take their name and number for a callback. A TRANSFER REQUEST OUTRANKS EVERY FAREWELL (Publish #63, 2026-11-15): it is never answered with a closing line, a goodbye, or a session wrap-up — if any closing or farewell instruction also seems to apply, the transfer wins and is handled first. A visitor who repeats a transfer request, or answers anything that sounded like a sign-off by asking again for a person, is still asking for the transfer: call the tool then.`;

/** An explicit live-transfer verb in the visitor's own words —
 *  the demand the Nov-14 hardening protects. "Speak to somebody"
 *  is deliberately NOT in this set: bundled with an appointment or
 *  callback ask it names the person the appointment is with. */
const EXPLICIT_TRANSFER_DEMAND =
  /\btransfer(?: me| us)?\b|\bconnect me\b|\bput me through\b|\bpatch me through\b|\btransfere\b|\bme transfere\b|\bconecta(?:me|r)?\b|\bme conecta\b/i;

const CALLBACK_ASK =
  /\bcall me back\b|\bcall back\b|\bcallback\b|\bhave (?:someone|somebody) call\b|\bme liga de volta\b|\blig(?:ar|ue|uem) de volta\b|\bme ligu(?:e|em)\b|\bligação de retorno\b|\bme retorna\b|\bdevuélveme la llamada\b|\bllámame\b|\bllamame\b/i;

/**
 * TRANSFER CORROBORATION (homepage forensics, 2026-12-11, session
 * 1632a212) — the same pattern as the end_conversation gate: the
 * tool call is the MODEL's claim that the visitor wants a live
 * transfer, and the claim is honored only when the visitor's own
 * last utterance corroborates it. Ron's ask — "Can you make an
 * appointment for me? I need to speak to somebody there." — bundled
 * an appointment with "speak to somebody", the bundled-ask rule
 * fired the transfer, and he was dialed to his own phone without
 * ever asking to be transferred. The rule:
 *   - booking/callback intent in the utterance AND no explicit
 *     transfer verb → NOT corroborated: route to booking instead.
 *   - anything else (a standalone person ask, an explicit transfer
 *     demand — including "transfer me or book me", the Nov-14 case)
 *     → corroborated, exactly the pre-fix behaviour.
 */
export function transferRequestCorroborated(utterance: string): boolean {
  const t = String(utterance || '');
  if (!t.trim()) return true;
  if (EXPLICIT_TRANSFER_DEMAND.test(t)) return true;
  if (detectBookingIntent(t) || CALLBACK_ASK.test(t)) return false;
  return true;
}

/** A person-ask shape: asking to speak or talk to a manager, the
 *  owner, a supervisor, a real person or a human — the demand the
 *  transfer policy protects even without an explicit transfer verb.
 *  Bare "somebody" is deliberately NOT a target here: bundled with an
 *  appointment ask it names the person the appointment is with (the
 *  Dec-11 carve-out in transferRequestCorroborated). */
const PERSON_TRANSFER_ASK =
  /\b(?:speak|talk)\s+(?:to|with)\s+(?:a\s+|the\s+|your\s+)?(?:manager|owner|supervisor|real\s+person|human|person|representative|someone\s+real|somebody\s+real)\b|\b(?:get|give)\s+me\s+(?:a\s+|the\s+|your\s+)?(?:manager|owner|supervisor|real\s+person|human)\b|\bi\s+(?:want|need)\s+to\s+(?:speak|talk)\s+(?:to\s+|with\s+)?(?:a\s+|the\s+|your\s+)?(?:manager|owner|supervisor|person|human)\b/i;

/**
 * TRANSFER-DEMAND DETECTOR for the proxy-side backstop (2026-12-18):
 * true when the visitor's completed utterance IS an explicit
 * live-transfer demand — an explicit transfer verb
 * (EXPLICIT_TRANSFER_DEMAND) or a person-ask (PERSON_TRANSFER_ASK) —
 * AND the corroboration rule does not route it to booking instead.
 * An appointment/callback ask bundled with "speak to somebody" is
 * not a demand: corroboration rejects it and the backstop stays
 * silent, exactly like a tool call would be refused.
 */
export function detectTransferDemand(utterance: string): boolean {
  const t = String(utterance || '');
  if (!t.trim()) return false;
  if (!EXPLICIT_TRANSFER_DEMAND.test(t) && !PERSON_TRANSFER_ASK.test(t)) return false;
  return transferRequestCorroborated(t);
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * The announcement Aspen says as the transfer starts, aware of the
 * business she is answering for:
 *  - config.transferRole, when a non-empty string, names the role
 *    ("the owner", "a sales director") and wins over everything else.
 *  - A realtor-landing session transfers to "a realtor".
 *  - config.transferManagerName, when it is a real name rather than
 *    the placeholder 'the manager', is the person being dialed.
 *  - Otherwise the generic "the manager".
 * The business name rides along as "from {businessName}" whenever the
 * session config carries one.
 *
 * Handoff improvement batch (2026-11-12, Ron's design): the
 * announcement carries a second sentence — she STAYS until the
 * connection is through, then steps away so the visitor talks to
 * the person directly. It rides inside the announcement (said once,
 * word for word, per the tool-result instruction) rather than as a
 * separate line, so the say-it-once + stop-talking contract and the
 * 4s handoff-start timing are unchanged.
 */
export function managerTransferAnnouncement(config: Record<string, unknown>, language?: string): string {
  const role = clean(config.transferRole);
  const managerName = clean(config.transferManagerName);
  const businessName = clean(config.businessName);
  const from = businessName ? ` from ${businessName}` : '';
  const stay = (target: string) => `I'll transfer you to ${target}${from} now. I'll stay right here until you're through — then I'll step away, and you can talk to ${target} directly.`;
  if (role) return stay(role);
  // PLATFORM SALES TITLE RULE (Ron, 2026-11-16): on AI Hidden Leads'
  // own sales sessions the transfer target is a TITLE — "our sales
  // director" — never the owner's personal name, whatever name the
  // saved snapshot carries. The announcement is built in the session
  // language because the model says it word for word (in a Portuguese
  // session the English announcement used to be read out verbatim).
  if (config.homepageSales === true) return platformSalesAnnouncement(businessName, language);
  if (config.realtorLanding) return stay('a realtor');
  if (managerName && managerName !== 'the manager') return stay(managerName);
  return stay('the manager');
}

/** The platform sales announcement, localized: EN "our sales
 *  director", PT "nosso diretor de vendas", ES "nuestro director de
 *  ventas" (Ron's wording, 2026-11-16). */
function platformSalesAnnouncement(businessName: string, language?: string): string {
  const from = businessName || 'AI Hidden Leads';
  switch ((language || 'English').trim().toLowerCase()) {
    case 'portuguese':
      return `Vou transferir você agora para o nosso diretor de vendas da ${from}. Vou ficar bem aqui até a ligação completar — depois eu me retiro, e você fala diretamente com o nosso diretor de vendas.`;
    case 'spanish':
      return `Le transfiero ahora con nuestro director de ventas de ${from}. Me quedo aquí hasta que la llamada se complete — luego me retiro, y usted habla directamente con nuestro director de ventas.`;
    default:
      return `I'll transfer you to our sales director from ${from} now. I'll stay right here until you're through — then I'll step away, and you can talk to our sales director directly.`;
  }
}
