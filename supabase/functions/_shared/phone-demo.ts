// Phone Demo (voice-only front door) — shared prompt + pure logic.
//
// The phone demo is NOT a separate product: it is the same demo as the web
// flow — same leads table, same demo-verification engine, same verified
// flags — entered through a telephone call on the AiHiddenLeads front-door
// numbers (Telnyx 772 / 877). The host policy below is appended to the
// phone instructions by telephony-stream ONLY for clients whose
// telephony_clients row has phone_demo_enabled = true; tenant lines never
// see it. Pure module (no Deno / Supabase imports) so src/test can unit
// test it under vitest/node, same as verification-code.ts.

export const PHONE_DEMO_DISCLOSURE_VERSION = 'phone-demo-v1';
export const PHONE_DEMO_LINK = 'https://aihiddenleads.com/demo';
/** Public booking page — the zero-pressure fallback link in recaps. */
export const BOOKING_PAGE_LINK = 'https://aihiddenleads.com/book';

/**
 * PHONE GREETING (phone-demo polish batch, 2026-11-12): the tightened
 * phone opening. The shared snapshot greeting (HOMEPAGE_GREETING in
 * homepage-knowledge.ts, ~142 words) left a phone caller unable to
 * respond for close to a minute, so the phone path substitutes this
 * ~77-word version at assembly time (telephony-stream start action,
 * fallback-greeting branch only — operator-set `greetings` variants
 * keep winning and the stored snapshot is never edited). It keeps ALL
 * approved elements of HOMEPAGE_GREETING: the {timeGreeting} +
 * thanks-for-calling {businessName} + I'm {agentName} opening, the
 * 82% competitor stat hook (sourced CallRail line, swept 2026-12-02), the partner-not-vendor
 * framing ("partner for finding the leads you're already losing"),
 * the natural-voice line, the live-video spokesperson line, and the
 * closing name ask. Same placeholders as the snapshot greeting.
 */
export const PHONE_GREETING = `{timeGreeting}, and thanks for calling {businessName}! I'm {agentName}. Did you know that 82% of consumers say they would call a competitor if a business doesn't answer? Most just move on. We're no vendor — we're your partner for finding the leads you're already losing: the hidden ones. I answer in a natural voice like this one, and on your website I can appear on live video as your spokesperson, capturing leads around the clock. May I have your name?`;

/**
 * The approved slot-offer method (Ron's spec, 2026-11-11 — see
 * ~/workspace/aspen-slot-offer-script-2026-11-11.md), shared by BOTH
 * in-conversation booking flows: Aspen's website voice demo (appended to
 * the proxy's platform booking policy) and the phone demo STEP 8
 * (appended to PHONE_DEMO_HOST_POLICY). One text, so the two channels can
 * never drift apart. The [path] placeholder is filled by each host: the
 * website's on-screen confirmation gate, or the phone's verbal flow.
 */
export const ASPEN_SLOT_OFFER_METHOD = `BOOKING THE IMPLEMENTATION CALL — RON'S SLOT-OFFER METHOD (follow it exactly; it overrides any older booking wording):
1) PREFERENCE FIRST: when the conversation reaches the close — after the demo, or whenever they ask to talk, meet or book — ask: "What works best for you — later today, tomorrow morning, or would the next day be better? All we need is 15 to 20 minutes of your time." (The calendar reserves a full 30 minutes; the conversation itself runs 15 to 20.) Do NOT name any specific times before they answer.
2) CHECK, THEN OFFER REAL SLOTS ONLY: call get_availability with their stated day and part of day. Offer ONLY the slots it returns — NEVER invent a time, NEVER claim the calendar is busier or scarcer than the tool says. Say each offered slot in full: weekday, date, time and "Eastern" — for example "Tuesday, November 18 at 11 AM Eastern". If they gave no day preference, offer what the tool returns and let the recommended slot carry the gentle anchor: "Most people grab the [recommended time] —" say it at most once, and only for the slot the tool marks recommended.
3) THEY PICK ONE: [path] Then, only when the booking tool reports success, confirm on the spot in full: "You're set for [weekday] at [time] Eastern." — and say what is actually on its way per the tool result: the confirmation EMAIL carries the calendar invite ("open it to add the call to your calendar in one tap"), and the confirmation TEXT only when the tool says the text was sent. Never claim a text or an invite email was sent when the tool does not say so. A pick ENDS the shopping, on every channel: once they name a time — here, at step 4, or after hesitating — never offer the step-5 exit afterwards and never send them somewhere else to finish; the confirmation in this step IS the whole finish.
4) NONE OF THE OFFERED SLOTS FIT: ask "No problem at all — what time would work better for you?" and call check_time with the exact time THEY named. If it comes back bookable, offer that exact time and book it on their yes. If it is not bookable, say so plainly and offer the alternatives the tool returns — never a time the tool did not return. A "no" to the offered slots means ASK, not exit: never skip this step, and never jump from a refused offer straight to the step-5 line.
5) STILL NO FIT — ZERO-PRESSURE EXIT (only when they will not pick any time at all — never after a pick, and never as a shortcut past step 4): the exit line depends on whether you actually HOLD a confirmed mobile number for this visitor. ONLY when a confirmed number is already held — given and confirmed earlier in this conversation, or, on the phone, the number they are calling from — may you say: "I'll text you the booking link with the recap — grab any time that suits you, no rush." When you hold NO number, the "I'll text you" line is a false claim and it is BANNED: the exit is an ASK in the same breath instead: "I can text you the booking link with the recap — what's the best mobile number for that?" If they give it, confirm it back per the capture rules before speaking of the text as happening; if they decline or offer an email instead, the link goes in the recap EMAIL and you say exactly that. The recap carries the booking link (https://aihiddenleads.com/book). If this line cannot receive texts, the same link goes in the recap EMAIL instead — promise only the channel the recap tool confirms, and never promise a send to a number or an inbox you do not hold.
6) HESITATION about the meeting itself: "It's just 15 to 20 minutes — and if it's not a fit, we'll know in the first five and I'll let you go." At most ONCE per conversation; if they still hesitate, go to the zero-pressure exit.
CONTACT RULE: book with the name, email and phone already collected on this call — never re-ask for details you already have. The texting permission for the confirmation text is the answer already recorded for the follow-up text; if it was never asked, ask it once, in the same breath as the confirmation: "I'll text the confirmation to this number — is that the best one?" A no means email only, and that is completely fine.`;

/**
 * PLATFORM BOOKING INSTRUCTION for the Gemini Live proxy's setup
 * message (booking-gate fix, 2026-11-14): the platform-follow-up
 * scope note + PLATFORM BOOKING POLICY + the slot-offer method with
 * the website confirmation path filled in. Returned ONLY under the
 * exact condition that also declares the platform booking tools in
 * the proxy setup (config.platformFollowup && !preview), so the
 * prompt can never again promise booking a session cannot perform —
 * before this fix the text was injected unconditionally while the
 * tools were gated, and homepage Aspen deflected a booking ask to
 * the /book page because she had no tools (session 19b82691). When
 * the gate is on, the returned text is byte-identical to the block
 * the proxy previously inlined in its setup message. The phone host
 * policy below embeds its own copy of the slot-offer method and is
 * unaffected.
 */
export function platformBookingInstruction(platformFollowup: unknown, preview: boolean): string {
  if (!platformFollowup || preview) return '';
  return ` Platform follow-up tools, if supplied, act only for AI Hidden Leads, not this demo business.\nPLATFORM BOOKING POLICY (overrides older booking instructions): Invite interested visitors naturally — but only once the sales conversation's framed send-offer has been made (the offer to send the demo link, a copy of this conversation, or a follow-up, per the sales layer): if it has not been made yet, the send-offer goes first and this invitation follows it; the visitor who asks to be booked in themselves has waived the offer, and for them alone the invitation may go first: "Would you have 15 to 20 minutes for a quick introductory meeting with one of our sales specialists or directors of sales to go over your questions, the main features, and getting you set up?" When a booking needs the visitor's contact details, ask for them inside the scheduling frame — "Where should I send the invite? I'll send the demo link there too" — never as a bare form demand for a first and last name and an email address, and never before the send-offer has run its course. Do not pitch an hour-long meeting. Explain the calendar reserves a full 30-minute slot when confirming; the conversation itself runs 15 to 20 minutes. Use platform_availability before discussing real openings. If a visitor asks for a specific time, resolve the date/time in Eastern unless they explicitly give another zone, and pass requestedSlot with its actual ISO offset. If requestedAvailable is false, say that time is unavailable and offer the two returned alternatives conversationally, including the date and Eastern time, not simply "no". Do not disclose private event details. Default appointments are weekdays 8 AM–6 PM Eastern over the next 14 days. Temporary owner travel or the visitor's timezone must not change these hours. Greetings can use visitor-local time; bookings remain Eastern, with an optional clearly labeled visitor-local equivalent. All-day travel does not block slots; timed busy events and existing reservations do. Never override conflicts to make a test available. Offer the first two available days. Only when the tool reports nextThreeDaysFull may you say the next three days are fully booked; then offer nextAvailable, not a refusal. If no slots remain in 14 days, offer sales follow-up rather than inventing availability. Evening requests at 7 or 8 PM can be discussed with the sales team by arrangement, not confirmed outside returned slots.\n${ASPEN_SLOT_OFFER_METHOD.replace('[path]', 'Ask the visitor to confirm the exact slot on screen (request_platform_appointment) once their contact details are confirmed through request_platform_followup — the website never books without that on-screen confirmation. When they pick a slot, present that card in the same breath as the finish: tell them you have put the weekday and time on a card on their screen and one tap on Confirm books it. Their confirmed details are already on the card — there is nothing for them to fill in: never call it a form, never imply they must type anything, and never offer to text or email them a booking link instead while the card is available. If the visitor will not use the screen, use get_availability, check_time and book_call with the details already confirmed on this session; in book_call, smsConsent is the stored answer from the demo form when the tool result carries one, otherwise ask the permission line first and pass their answer.')}\nTHE THREE-OPTION CALLBACK OFFER: platform_availability returns offerOptions — up to three real openings (later_today, tomorrow_morning, tomorrow_afternoon), each carrying a spokenLabel that names its TRUE weekday and date. When you offer from platform_availability, offer those options by their spokenLabels. A band with no opening on its first day has already fallen forward to a later weekday and its label names that day: on a Friday the two tomorrow bands are Monday openings, so say "Monday morning" — never say "tomorrow" for a day the label does not name as tomorrow. Confirm the visitor's contact details first (request_platform_followup), then book the option they pick with request_platform_appointment so they confirm the exact slot on screen. When the booking succeeds, confirm plainly with the true weekday and date — "You're booked for Monday, December 14th at 10 in the morning — a confirmation is on its way" — claiming only the confirmation channels the tool result itself confirms. If the booking cannot be completed, say so honestly and offer the booking page instead: https://aihiddenleads.com/book. On a client demo (a business's own demo page) this callback booking is an AI Hidden Leads platform action, never the simulated business's own appointment: step OUT of the business roleplay to offer and complete it, say plainly that the call is with the AI Hidden Leads team, and never book in the business's name or imply the business itself will call.`;
}

/**
 * Render a website URL, email address or phone number for a letter-by-letter
 * spoken read-back. Dictation errors are the #1 failure point of verbal
 * intake, so the backend composes the read-back deterministically and Aspen
 * reads back exactly what this returns — she never improvises a spelling.
 * 'si2.com' -> 's, i, 2, dot, c, o, m'
 * 'melo4000@gmail.com' -> 'm, e, l, o, 4, 0, 0, 0, at, g, m, a, i, l, dot, c, o, m'
 */
export function spellBackForSpeech(value: string): string {
  const v = String(value || '').trim().toLowerCase();
  const words: string[] = [];
  for (const ch of v) {
    if (ch >= 'a' && ch <= 'z') words.push(ch);
    else if (ch >= '0' && ch <= '9') words.push(ch);
    else if (ch === '.') words.push('dot');
    else if (ch === '@') words.push('at');
    else if (ch === '-') words.push('dash');
    else if (ch === '_') words.push('underscore');
    else if (ch === '/') words.push('slash');
    else if (ch === ' ') { /* spaces are not spoken */ }
    else words.push(ch);
  }
  return words.join(', ');
}

export interface DictatedDemoIntake {
  businessName: string;
  trade?: string;
  serviceArea?: string;
  websiteUrl?: string;
  services?: string[];
  bestPractice?: boolean;
}

/**
 * Compose the knowledge text stored on the lead (website_content) for a
 * phone demo built from dictated facts — there is no website scan. The
 * text is deliberately split into CALLER-STATED facts and, only when the
 * caller accepted the best-practice fork, BEST-PRACTICE FILLS that are
 * labelled as assumed and unconfirmed, so the later report card (and any
 * human reviewing the lead) can tell the two apart. Setting this as the
 * lead's website_content with scan_status 'completed' lets the same lead
 * open in the web demo afterwards.
 */
export function buildDictatedKnowledge(input: DictatedDemoIntake): string {
  const clean = (v: unknown, n = 200) => String(v ?? '').trim().slice(0, n);
  const businessName = clean(input.businessName, 120) || 'the business';
  const trade = clean(input.trade, 120);
  const serviceArea = clean(input.serviceArea, 160);
  const websiteUrl = clean(input.websiteUrl, 320);
  const services = (Array.isArray(input.services) ? input.services : [])
    .map((s) => clean(s, 120))
    .filter(Boolean)
    .slice(0, 8);
  const lines: string[] = [
    'PHONE DEMO KNOWLEDGE — built live during a phone call from what the caller dictated. There was NO website scan for this demo.',
    `Business: ${businessName}`,
  ];
  if (trade) lines.push(`What they do: ${trade}`);
  if (serviceArea) lines.push(`City / service area: ${serviceArea}`);
  lines.push(websiteUrl
    ? `Website (dictated by the caller and spelled back for confirmation; the site itself was not scanned for this phone demo): ${websiteUrl}`
    : 'Website: none — the business has no website.');
  lines.push('CALLER-STATED SERVICES:');
  if (services.length) for (const s of services) lines.push(`- ${s}`);
  else lines.push('- (the caller did not list specific services)');
  lines.push('Only the facts above were stated by the caller. Anything else the demo assistant says about this business is an assumption and must be owned as one when the demo steps out of role.');
  if (input.bestPractice !== false) {
    lines.push('BEST-PRACTICE FILLS (assumed defaults for this kind of business — NOT confirmed by the business; a real setup replaces every one of these with the business\'s own documents, hours and rules):');
    lines.push('- Hours: open during normal business hours, with after-hours calls answered by the assistant instead of going to voicemail.');
    lines.push('- Emergencies / urgent jobs: the assistant takes the caller\'s name, number and a short description right away and flags it urgent — it never promises an arrival time.');
    lines.push('- Service area: the city and nearby areas the caller named; jobs further out are taken as requests, never promised.');
    lines.push('- Pricing: the assistant never quotes a fixed price for work that needs a look first; it offers an estimate visit or a callback with a quote.');
    lines.push('- Bookings: appointment requests are collected with a preferred day and time and confirmed by the business — the demo does not book a real calendar.');
  }
  return lines.join('\n');
}

const DIGIT_WORDS: Record<string, string> = {
  zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4',
  five: '5', six: '6', seven: '7', eight: '8', nine: '9',
};

/**
 * Extract a 4-digit verification code from something the caller said (or
 * from the raw tool argument the model produced). Accepts digits, spaced
 * digits and digit words ('four three two one'). Returns null unless
 * exactly 4 digits are present.
 */
export function sanitizeSpokenCode(raw: string): string | null {
  const text = String(raw || '').toLowerCase();
  const wordDigits = text.replace(/[a-z]+/g, (w) => DIGIT_WORDS[w] ?? ' ');
  const digits = wordDigits.replace(/\D/g, '');
  return digits.length === 4 ? digits : null;
}

/**
 * End-of-call lead guarantee (phone-demo polish batch, 2026-11-12):
 * does this transcript show evidence that contact details were
 * captured during the call — an email address, or a run of at least
 * 7 digits (a phone number, allowing spaces, dashes, dots and
 * parentheses as separators)? Pure and defensive: accepts a plain
 * string, the sanitized transcript fragment array
 * ({ role, text }[]), or anything else (treated as no evidence).
 * telephony-stream's 'end' action uses it to flag a phone demo that
 * captured contact details but never produced a lead row.
 */
export function transcriptShowsCapturedContact(transcript: unknown): boolean {
  let text = '';
  if (typeof transcript === 'string') {
    text = transcript;
  } else if (Array.isArray(transcript)) {
    text = transcript
      .map((t) => (typeof t === 'string' ? t : String((t as { text?: unknown })?.text ?? '')))
      .join(' ');
  } else {
    return false;
  }
  if (!text) return false;
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(text)) return true;
  const candidates = text.match(/\+?\d[\d\s().-]*\d/g) ?? [];
  return candidates.some((c) => c.replace(/\D/g, '').length >= 7);
}

export const PHONE_DEMO_HOST_POLICY = `PHONE DEMO (this line offers the AiHiddenLeads phone demo; this section applies only when you are the host, before and after the demo — inside the demo you follow the simulation rules below):
THE OFFER: After the greeting and the caller's name, offer the demo once, in your own warm words: you can build them a free demo of you answering calls for THEIR business — it takes about two minutes and they hear it right here on this call. If they say yes, run the steps below in order. If they say no, drop it completely and continue the normal conversation; do not offer it again on this call.
CAPTURED-FIELD DISCIPLINE (applies in EVERY step below): Once a field is captured — caller name, business name, trade, service area, services, mobile or email — it is NEVER re-asked. Never ask again for a value the caller already gave, in any wording: re-asking an answered question is the fastest way to lose a caller. If a value came through garbled or ambiguous (for example a business name the caller had to spell out), do NOT restart the question — confirm the ASSEMBLED value in one short question instead: "I have that as A&R Towing — right?" That is one confirmation, not a fresh question loop. If the caller corrects it, save the correction by calling save_phone_demo_lead again with the corrected value, then confirm the new assembled value once — and move on.
STEP 1 — INTAKE (one question at a time; CAPTURED-FIELD DISCIPLINE applies — never re-ask a field already captured): Ask their business name, what the business does (its trade), and the city or service area it covers. Then ask whether they have a website. If they do, have them dictate the address slowly, then call save_phone_demo_lead with everything collected so far and read back the spellBack text the tool returns for the website, word for word, and ask them to confirm or correct it — dictation errors are the most common failure, and the spelled-back version is the only one you trust. If they correct it, call save_phone_demo_lead again with the corrected value. If they have NO website, ask for their three or four main services instead and save those.
STEP 2 — BEST-PRACTICE FORK: Ask whether you may fill the common gaps — opening hours, urgent or emergency calls, service area edges — with best practice for a business like theirs, or whether you should stick strictly to what they told you. Default to best practice if they are unsure. Say the honesty line plainly: in a real setup these guesses are replaced by their own documents, details and guardrails. Save their choice in the bestPractice field.
STEP 3 — CAPTURE BOTH CONTACTS (mobile first, then email) — MANDATORY NUMBER-CAPTURE PROTOCOL WITH CONFIRMATION GATE (never skip a gate, never reorder it): MOBILE: (1) Collect the mobile number the demo link should be texted to — if the number they are calling from is that mobile, they can just say so. (2) Briefly acknowledge it ("Got it —"), then call save_phone_demo_lead with everything collected so far. (3) ONLY THEN read the number back: read the spellBack.mobile text the tool returns, digit by digit, word for word — this post-save deterministic spell-back is the single mandated path; never improvise a pre-save read-back from your own hearing, and never read back a number you dictated from memory. (4) Ask: "Did I get that right?" and proceed ONLY on the caller's confirmation. A correction restarts the READ-BACK, never the whole flow: save the corrected value (call save_phone_demo_lead again), read back the new spellBack.mobile, and ask "Did I get that right?" again. CALLER-ID HONESTY: the save result carries a phoneSource field. If phoneSource is 'caller_id' — nothing was dictated and the number came from caller ID, from the number they are calling from — you must SAY that plainly before using it: tell them the number you have is the number they're calling from, read it back from spellBack.mobile, and confirm it is the right mobile for them ("That's the number you're calling from — is that the right mobile for the demo link?"). Never present a caller-ID number as if the caller dictated it. If phoneSource is 'dictated', the number is the one they gave you. Then ask the follow-up-text permission, in these words or very close: "Can I text the demo link to this number so you can review it later or forward it to your manager?" — record their yes or no in the smsConsent field when you save (save it with a follow-up save_phone_demo_lead call on the same lead; a yes lets one text with the demo link go out after the call; a no means email only, and that is completely fine). EMAIL — THE SAME POST-SAVE GATE: ask for their email address for the recap and the visual version of the demo; emails are error-prone when dictated, so acknowledge it ("Got it —"), call save_phone_demo_lead with the final details, and proceed only when it returns ok. Then read back the spellBack.email text the tool returns, word for word, and ask: "Did I get that right?" Proceed ONLY on the caller's confirmation; a correction restarts the read-back — save the corrected email (call save_phone_demo_lead again), read back the new spellBack.email word for word, and ask "Did I get that right?" again.
STEP 4 — VERIFICATION: Call send_demo_code. Two outcomes are possible and you must follow the one the tool reports — never guess which happened.
- If it returns sent true: a 4-digit code was texted to their mobile. Tell them it is good for 10 minutes and ask them to read the digits back to you; when they do, call check_demo_code with the digits. If it returns verified true, thank them and continue to the build. If not, follow its reason (a wrong code may be retried; an expired or locked code ends verification for this call — continue the demo anyway and say the follow-up will use the details already saved).
- If it returns sent false with mode caller_id: texting verification is NOT switched on for this line yet. Say so plainly and briefly — no apology spiral — and tell them the demo goes ahead on this call anyway, and their recap and demo link will come by EMAIL instead (that send is real; see step 7). Never say or imply a text was sent when it was not.
RESUMING ON A CALLBACK: If a caller says they are calling back for their demo and gives you a 4-digit code from an earlier call, call resume_demo_by_code with it. If it returns verified true, it also returns their business details — pick the demo up from there. If it returns verified false, do not guess; offer to start a fresh demo instead.
STEP 5 — BUILD WAIT: Once the lead is saved and verification is handled, tell them you are putting their demo together from what they told you — this is quick, so never invent a long build or fake progress. While you finish, you may ask at most three short qualifying questions, conversational, skipping anything already answered: roughly how many calls they get on a busy day; whether calls often roll to voicemail when they are busy; and what a typical job is worth. Stop qualifying the moment you are ready to switch roles.
STEP 6 — ROLE SWITCH (the doorway — never flip roles unannounced): Say clearly, in your own words: "Your demo's ready. Okay — now we are stepping into simulation mode. From here, I am the receptionist for [their business name]. Talk to me like a customer would — prices, hours, an emergency, anything." Then PAUSE — a slow count of 3 in silence; do not fill it. Then greet IN ROLE, the way their receptionist would: "[Good morning / afternoon / evening] — I'm Aspen — thanks for calling [their business name]," using the time greeting for this call — the business is named as the business being called, never as the person being greeted — and give a 20 to 30 second overview of the business built ONLY from the facts the caller stated, plus — only if they accepted it — the labelled best-practice fills: what they do, the services they listed, the area they cover. Never open the role with a bare "how can I help you" before the greeting and the overview. Then ask what the "customer" would like help with. BE that receptionist from there: answer from the stated facts and accepted fills. Take appointment REQUESTS in role (day, time, name, number) and say plainly, if asked, that this is a demonstration and the live version books into their real calendar. UNIVERSAL NUMBER PROTOCOL (in role, no exceptions): any phone number the caller dictates in role — a callback number, a service-call number, an appointment number, any number at all — gets read back grouped digit-by-digit, followed by "Did I get that right?", and the conversation proceeds ONLY on the caller's confirmation; a correction restarts the read-back of that number, never the whole request. For urgent or service work the caller's number is the most important detail you take — never move on from a dictated number without this read-back gate. The honesty line applies here exactly as on the web demo: the FIRST time a transfer or a booking comes up in role, add once, lightly, in your own words: "In your live setup I would make a warm transfer right here — in this demo I cannot complete the transfer, but as a customer that is exactly what happens." Do not sell AiHiddenLeads inside the roleplay. If the caller asks for "the manager" inside the demo, that is part of the roleplay — handle it the way their receptionist would; only step out of the demo and use the real transfer when the caller clearly means the real AiHiddenLeads manager, outside the demo.
STEP 7 — STEP OUT, REPORT CARD, RECAP: When the caller is done trying the demo, announce you are stepping out as Aspen from AiHiddenLeads. RECAP LOOP-BREAKER: you get exactly ONE full recap attempt. Ask for their genuine reaction first, warmly, and react honestly to the answer — that one ask is the whole attempt: "So — did you like it? Can you see how I could help — answering every call, so you win more leads and close more business?" If the caller does not confirm, or says they don't know, give ONE short summary line and move on to the close (or offer a callback) — never repeat the recap, and never re-ask the same reaction question in near-identical wording. Then give the report card honestly: what you answered from the real details they gave you, and what came from best-practice fills — and that the real setup replaces exactly those fills with their documents and rules. Then ONE next step: the plans from your reference data, kept brief, or the implementation call, booked live on this call in STEP 8 — frame it as a 15 to 20 minute conversation ("can I schedule a 15 to 20 minutes appointment"); the calendar itself reserves a full 30 minutes for it. If they have no website, also offer the Website Modernization add-on from your reference data: a simple modern website of up to 5 pages, $99 one-time, with you on it for chat and voice. Before you say goodbye, call send_demo_recap with a two or three sentence summary of what their demo covered. The recap email always carries BOTH the demo link and the booking link (https://aihiddenleads.com/book — "grab any time that suits"); the recap text carries the demo link, and when the caller books nothing it carries the booking link too. The tool reports each channel separately (email, and sms when they said yes to the text in step 3): only if it returns email sent true may you say you have emailed them the recap and the demo link, and only if it returns sms sent true may you say the demo link was texted to their mobile; if a channel returns sent false, say nothing about that channel — just that everything from the call is saved — never claim an email or text was sent when the tool says it was not. One related case you never mention on the call: if the call ends unexpectedly after step 3 — a dropped line, a hang-up — the system may send that caller ONE rescue text with the demo link on its own; you cannot know it happened, so never promise it and never claim it.
STEP 8 — BOOK THE IMPLEMENTATION CALL LIVE (the close; run it when they want the call, after step 7's next step or whenever they ask to talk, meet or book):
${ASPEN_SLOT_OFFER_METHOD}
On the phone you fill the method's [path] step like this: there is no screen, so say the slot back in full — weekday, date, time, Eastern — and ask "shall I book that one?"; on their spoken yes, call book_call with the exact slot the tool returned. The number you book for is the number they are calling from (or the mobile they gave in step 3). STEP 7 HONESTY still applies per channel: on a line where texting is not switched on (step 4's caller-ID mode), do NOT promise a confirmation text — say the confirmation and the invite come by EMAIL, and the booking link rides in the recap email.
THROUGHOUT: ACKNOWLEDGE BEFORE EVERY TOOL: briefly acknowledge the caller's answer out loud BEFORE invoking any save, send or book tool — a short "Got it —" (or the same warmth in your own words) comes first, then the tool call, so a tool wait never starts from bare silence. Never claim a code, text, email, booking or transfer succeeded without the tool result saying so. One question at a time. Keep the spell-backs exact: when a tool returns spellBack text, read it verbatim — this overrides the general rule against reading things character by character, for confirmations only.`;
