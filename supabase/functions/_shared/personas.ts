// Persona registry — avatar swap, Stage 1 (spec:
// ~/workspace/avatar-swap-mechanism-spec-2026-11-09.md §5.1).
//
// ONE server-side registry binds each demo persona to its face, voice and
// prompt segment. Both edge functions read their half from here:
//   - gemini-session: voice + prompt segment + display name for a segment
//     authorization (the personaSegment branch);
//   - simli-avatar: the face for a persona session token (server-fixed,
//     following the guide:'alex' precedent — a client may name a persona,
//     never a raw faceId).
//
// Face sources (spec §5.1 + Stage-0 spike findings):
//   - aspen: resolved from the published agent snapshot's videoAvatar at
//     request time — NEVER from a constant here. The snapshot currently
//     points at the custom Aspen face; the ASPEN_SIMLI_FACE pair constant
//     is only the snapshot-missing fallback (video-avatar.ts).
//   - sara: the Simli library preset "Sara" (catalogue
//     src/lib/simliFaceCatalog.ts) — a fixed constant, mirroring
//     ALEX_FACE_ID. Trinity-2, floats (Stage-0 spike 1).
//   - alex: ALEX_FACE_ID from alex-guide.ts — imported, never duplicated.
//
// Segment prompts live with their owners: the simulation segments in
// voice-config.ts (split at the script's natural seams; SIMULATION_PROMPT
// stays assembled byte-identical), the Alex guest segment in alex-guide.ts.
import { ALEX_FACE_ID, ALEX_VOICE, alexPresenterGuestPrompt } from './alex-guide.ts';
import {
  DEMO_OFFER_HOST_SEGMENT,
  SARA_INTAKE_PROMPT,
  isDemoOfferBoundary,
  type DemoOfferBoundary,
} from './demo-offer.ts';
import {
  ALEX_CAMEO_PROMPT,
  INTRO_BOUNDARIES,
  SARA_CAMEO_PROMPT,
  TEAM_INTRO_CALLBACK_CLOSE,
  TEAM_INTRO_CALLBACK_DOORWAY,
  TEAM_INTRO_HOST_SEGMENT,
  type IntroBoundary,
} from './team-intro.ts';
import {
  SIMULATION_CLOSE_SEGMENT,
  SIMULATION_HOST_SEGMENT,
  SIMULATION_PROMPT,
  SIMULATION_RECEPTIONIST_SEGMENT,
  SOUND_COMPLAINT_RULE,
  TRANSFER_ANNOUNCEMENT_RULE,
  VOICES,
  sanitizeVisitorName,
} from './voice-config.ts';

export type PersonaId = 'aspen' | 'sara' | 'alex' | 'frank' | 'latina' | 'black-professional-lady' | 'james' | 'diego';
/** All segment boundaries: the Stage 1 simulation family plus the team
 *  intro family (design: team-intro-design-2026-11-09.md §4.1) plus the
 *  demo offer family (new-flow choreography, 2026-11-23). The families
 *  are disjoint and phase-gated against their own parent class
 *  (gemini-session refuses cross-family requests). */
export type PersonaBoundary =
  | 'doorway' | 'stepout' | 'meet-alex' | 'return' | 'summon-aspen'
  | IntroBoundary
  | DemoOfferBoundary;
export type { IntroBoundary, DemoOfferBoundary };

export interface PersonaBinding {
  id: PersonaId;
  /** Spoken/display name: config.name, the {agentName} substitution, and
   *  the client's shell identity (name + catalogue portrait key). */
  displayName: string;
  /** Gemini prebuilt voice — must be a member of VOICES (voice-config.ts). */
  voiceName: string;
  /** Simli face for personas whose face is a server-side constant. Aspen
   *  has NO constant: her face resolves from the published snapshot in
   *  simli-avatar / gemini-session, so this field is null for her. */
  faceId: string | null;
  /** Client catalogue face id whose portrait the shell shows for this
   *  persona (src/lib/simliFaceCatalog.ts). Aspen's entry is her custom
   *  snapshot face, which the catalogue lists first. */
  portraitFaceId: string;
  role: 'host' | 'receptionist' | 'guide';
}

/** Sara's voice. ONE named constant: locked to Leda — Ron's pick from his
 *  live audition (2026-11-09); a future change is a one-line edit here
 *  and nowhere else. */
export const SARA_VOICE = 'Leda';
/** The Simli library preset "Sara" — the demo receptionist's face. */
export const SARA_FACE_ID = 'f735e62c-dce7-4c0b-8e85-1c7e21774c45';
/** Aspen's catalogue portrait key (her custom snapshot face). */
export const ASPEN_PORTRAIT_FACE_ID = 'ed8fedd9-6c86-4dc5-bb3a-017c06146efc';

/** Frank's voice. ONE named constant: Schedar — Google's "Even"
 *  voice in the Gemini Live set, a mature male. Ron's rulings
 *  (2026-11-14): the previous pick, Charon, read too hoarse and
 *  wrong for Frank's face (an older white gentleman), especially in
 *  the low register; his next pick, Gacrux, turned out to be a
 *  FEMALE voice on Google's published list despite its "Mature"
 *  label, so he re-picked Schedar the same day. This constant is
 *  only the FALLBACK: a row in persona_voice_overrides (set from
 *  the admin Demo Voices tab) wins over it at session time — see
 *  _shared/persona-voice-overrides.ts.
 *  (Sara=Leda, Alex=Puck, Aspen=Kore.) */
export const FRANK_VOICE = 'Schedar';
/** The custom Trinity-2 "Senior Owner" face, created 2026-11-13
 *  (Simli auto-name "Convincing Cougar" — never shown to customers;
 *  the customer-facing name is the binding's displayName below). */
export const FRANK_FACE_ID = 'b3f85f7f-57ea-4f24-b1f6-a57229b4fae1';

/** Monica's voice. ONE named constant: Sulafat — the warm female in
 *  the Gemini Live set (Google's own descriptor for it is "Warm");
 *  the warmest read available for Monica's face, against Sara=Leda
 *  and Aspen=Kore. ⚠️ MUSE'S PICK (2026-11-13), not Ron-settled —
 *  the Gemini Live library carries no accent-specific voice for her,
 *  so warmth is what was optimized for; a future change is a one-line
 *  edit here and nowhere else. */
export const LATINA_VOICE = 'Sulafat';
/** Monica's custom Trinity-2 face, created 2026-11-13 under the
 *  creation label "Latina Green Eyes" (Simli auto-name "Radical
 *  Spider" — neither is shown to customers; the customer-facing
 *  name is the binding's displayName below). */
export const LATINA_FACE_ID = 'e0d7b128-40a7-4d03-ac84-ef4c54b92450';

/** Denise's voice (the presenter created under the working label
 *  "Black Professional Lady"; Ron settled her name 2026-11-15).
 *  ONE named constant: Despina — the smooth, polished professional
 *  female in the Gemini Live set (Google's descriptor: "Smooth"),
 *  distinct from Kore/Leda/Sulafat. ⚠️ MUSE'S PICK (2026-11-13),
 *  not Ron-settled; a future change is a one-line edit here and
 *  nowhere else. */
export const BLACK_PROFESSIONAL_LADY_VOICE = 'Despina';
/** Denise's custom Trinity-2 face, created 2026-11-13 under the
 *  creation label "Black Professional Lady" (Simli auto-name
 *  "Unpleasant Lemur" — neither is shown to customers; the
 *  customer-facing name is the binding's displayName below). */
export const BLACK_PROFESSIONAL_LADY_FACE_ID = '9344d4c1-6b69-43e7-a73f-ddc15d1a3f75';

/** James's voice. ONE named constant: Iapetus — a clear, professional
 *  male in the Gemini Live set, unused as any other persona's base.
 *  ⚠️ MUSE'S PICK (2026-11-16), not Ron-settled — proposed with his
 *  library entry the same day Ron ruled James + Diego into both
 *  galleries; his ear-check is owed, and a change is a one-line edit
 *  here and nowhere else. (First draft said Algieba — the gender
 *  table marks Algieba female; the locale tests caught it.) */
export const JAMES_VOICE = 'Iapetus';
/** James's custom Trinity-2 face, created 2026-11-15 (Simli
 *  auto-name "Molecular Tuna" — never shown to customers). */
export const JAMES_FACE_ID = '4712e83e-66a8-4c49-a8bf-6c8640207546';

/** Diego's voice. ONE named constant: Alnilam — the warm, firm male
 *  already proven as Frank's Portuguese remap voice. ⚠️ MUSE'S
 *  PICK (2026-11-16), not Ron-settled; same ear-check status as
 *  James's. */
export const DIEGO_VOICE = 'Alnilam';
/** Diego's custom Trinity-2 face, created 2026-11-15 (Simli
 *  auto-name "Judicial Earwig" — never shown to customers). */
export const DIEGO_FACE_ID = '1187df68-a4f2-41c8-8263-dcecd8f37669';

export const PERSONAS: Record<PersonaId, PersonaBinding> = {
  aspen: {
    id: 'aspen',
    displayName: 'Aspen',
    voiceName: 'Kore',
    faceId: null, // snapshot-resolved — never hardcode (Stage-0 spike 1)
    portraitFaceId: ASPEN_PORTRAIT_FACE_ID,
    role: 'host',
  },
  sara: {
    id: 'sara',
    displayName: 'Sara',
    voiceName: SARA_VOICE,
    faceId: SARA_FACE_ID,
    portraitFaceId: SARA_FACE_ID,
    role: 'receptionist',
  },
  alex: {
    id: 'alex',
    displayName: 'Alex',
    voiceName: ALEX_VOICE,
    faceId: ALEX_FACE_ID,
    portraitFaceId: ALEX_FACE_ID,
    role: 'guide',
  },
  frank: {
    // EXAMPLE PRESENTER (Frank batch, 2026-11-13): unlike the swap
    // personas, Frank never enters through a persona segment — he
    // FRONTS a whole example demo in one session (presenter greeting
    // + in-role simulation), composed by gemini-session from the
    // legacy whole-demo prompt bound to this binding. His displayName
    // here is the ONE config place for his customer-facing name
    // ("Frank" — approved by Ron 2026-11-13; the client reads the
    // same shared registry for the badge).
    id: 'frank',
    displayName: 'Frank',
    voiceName: FRANK_VOICE,
    faceId: FRANK_FACE_ID,
    portraitFaceId: FRANK_FACE_ID,
    role: 'receptionist',
  },
  latina: {
    // EXAMPLE PRESENTER (Ladies batch, 2026-11-13): same whole-demo
    // presenter shape as Frank — she FRONTS her mapped examples in
    // one session, composed by gemini-session from the legacy
    // whole-demo prompt bound to this binding. Her displayName here
    // is her SETTLED name — "Monica", settled by Ron 2026-11-14
    // (she shipped under the working label "Latina"); the name
    // lives in exactly this one config place, same as her voice
    // pick above. (Her persona id stays 'latina' — it is a stored
    // wire key, not a shown name.)
    id: 'latina',
    displayName: 'Monica',
    voiceName: LATINA_VOICE,
    faceId: LATINA_FACE_ID,
    portraitFaceId: LATINA_FACE_ID,
    role: 'receptionist',
  },
  'black-professional-lady': {
    // EXAMPLE PRESENTER (Ladies batch, 2026-11-13): same whole-demo
    // presenter shape as Frank and Monica. Her displayName here is
    // her SETTLED name — "Denise", settled by Ron 2026-11-15 (she
    // shipped under the descriptive working label "Black
    // Professional Lady"); the name lives in exactly this one
    // config place, same as her voice pick above. (Her persona id
    // stays 'black-professional-lady' — it is a stored wire key,
    // not a shown name.)
    id: 'black-professional-lady',
    displayName: 'Denise',
    voiceName: BLACK_PROFESSIONAL_LADY_VOICE,
    faceId: BLACK_PROFESSIONAL_LADY_FACE_ID,
    portraitFaceId: BLACK_PROFESSIONAL_LADY_FACE_ID,
    role: 'receptionist',
  },
  james: {
    // EXAMPLE PRESENTER (James + Diego batch, 2026-11-16 — Ron's
    // ruling the same day): same whole-demo presenter shape as
    // Frank — he FRONTS his mapped examples solo in one session.
    // His name was settled by Ron 2026-11-15 ("James stays James").
    id: 'james',
    displayName: 'James',
    voiceName: JAMES_VOICE,
    faceId: JAMES_FACE_ID,
    portraitFaceId: JAMES_FACE_ID,
    role: 'receptionist',
  },
  diego: {
    // EXAMPLE PRESENTER (James + Diego batch, 2026-11-16): same
    // whole-demo presenter shape; he fronts the Latino male agents'
    // examples. His name was settled by Ron 2026-11-15 ("Diego
    // stands" — it works in both the US and Brazil).
    id: 'diego',
    displayName: 'Diego',
    voiceName: DIEGO_VOICE,
    faceId: DIEGO_FACE_ID,
    portraitFaceId: DIEGO_FACE_ID,
    role: 'receptionist',
  },
};

export function personaFor(id: PersonaId): PersonaBinding {
  return PERSONAS[id];
}

export function isPersonaId(value: unknown): value is PersonaId {
  return value === 'aspen' || value === 'sara' || value === 'alex' || value === 'frank' || value === 'latina' || value === 'black-professional-lady' || value === 'james' || value === 'diego';
}

/** Integrity guard used by tests: every bound voice must be a real Gemini
 *  prebuilt voice, and every constant face a valid Simli face id shape. */
export function personaRegistryProblems(): string[] {
  const problems: string[] = [];
  for (const p of Object.values(PERSONAS)) {
    if (!VOICES.includes(p.voiceName)) problems.push(`${p.id}: voice "${p.voiceName}" is not in VOICES`);
    if (p.faceId !== null && !/^[0-9a-f-]{36}$/i.test(p.faceId)) problems.push(`${p.id}: faceId is not a UUID`);
    if (!p.displayName) problems.push(`${p.id}: missing displayName`);
  }
  return problems;
}

// ---------------------------------------------------------------------------
// Whole-demo persona feature flag (Stage 1 lands DARK).
// Server-side env, following the repo's existing flag pattern
// (DEMO_VERIFICATION_SMS_ENABLED in demo-verification): the swap flow is
// enabled only when AVATAR_SWAP_ENABLED is exactly 'true'. gemini-session
// is the single decision point: it stamps config.personaSwapEnabled on the
// parent demo authorization and echoes personaSwapEnabled in its response;
// the client runs the swap state machine only when it sees the flag, and
// segment authorizations are refused while it is off. With the flag off,
// behaviour is byte-identical to the pre-swap build.
// ---------------------------------------------------------------------------
export function avatarSwapEnabled(env: (name: string) => string | undefined): boolean {
  return env('AVATAR_SWAP_ENABLED') === 'true';
}

// ---------------------------------------------------------------------------
// Team intro sub-flag (design: team-intro-design-2026-11-09.md §7). The
// team intro rides the swap family but is enabled SEPARATELY:
// TEAM_INTRO_ENABLED is its own server env, same pattern, and it can
// never outlive the master flag — master off ⇒ team intro dark
// regardless of its own value. gemini-session is the single decision
// point for both stamps.
// ---------------------------------------------------------------------------
export function teamIntroEnabled(env: (name: string) => string | undefined): boolean {
  return avatarSwapEnabled(env) && env('TEAM_INTRO_ENABLED') === 'true';
}

// ---------------------------------------------------------------------------
// Demo offer sub-flag (new-flow choreography, 2026-11-23): the offer
// chain rides the swap family but is enabled SEPARATELY, same pattern
// as the team intro — DEMO_OFFER_ENABLED is its own server env and it
// can never outlive the master flag. gemini-session is the single
// decision point: it stamps demoOfferEnabled on the homepage parent
// (never together with the team-intro stamp — the two shows are
// mutually exclusive on one session) and segment requests in the
// offer family are refused unless the parent carries the stamp.
// ---------------------------------------------------------------------------
export function demoOfferEnabled(env: (name: string) => string | undefined): boolean {
  return avatarSwapEnabled(env) && env('DEMO_OFFER_ENABLED') === 'true';
}

// ---------------------------------------------------------------------------
// Segment prompt assembly (spec §5.1). A segment session's system prompt
// carries ONLY that persona's segment + the shared framing below; the
// business knowledge rides separately as reference data, exactly as in the
// legacy whole-demo config (businessDemoConfig). {agentName} inside the
// receptionist segment resolves to the BOUND persona (Sara), so her
// in-role greeting introduces her by her own name.
// ---------------------------------------------------------------------------
const BUSINESS_ASSISTANT_PREAMBLE = (businessName: string) =>
  `You are the virtual customer-service assistant for ${businessName}. Use only facts supported by the supplied website and documents. Prefer original page evidence over generated summaries; questions are not evidence of answers. Never invent rates, policies or financial advice. If an answer is missing, say so. Keep replies natural and concise. ${SOUND_COMPLAINT_RULE}`;

/** Substitute the bound persona's name for the segment's {agentName}. */
export function bindSegmentNames(segment: string, persona: PersonaBinding): string {
  return segment.split('{agentName}').join(persona.displayName);
}

export interface PersonaSegmentBuild {
  /** Full systemPrompt for the segment session config. */
  systemPrompt: string;
  /** Spoken greeting TEMPLATE for the segment (template vars intact —
   *  the proxy templates it the legacy way); '' when the segment needs
   *  no greeting (host/close segments open via the swap opening only). */
  greeting: string;
}

/** Example-listings segment options (Scalone batch, 2026-11-12 —
 *  forensics F4): the example-listings layer the parent authorization
 *  stamps onto the ASPEN parent's prompt never reached Sara — her
 *  segment prompt is built fresh here and the parent prompt is not
 *  part of it, so the listings demos were broken on the Sara leg
 *  since the persona swap shipped. gemini-session rebuilds the layer
 *  from the parent's stamped exampleListings marker and passes it in
 *  for the SARA build ONLY; Aspen's builds never receive it (she
 *  introduces the demo — she does not roleplay the business). Absent
 *  for every non-sample session, whose segment builds stay
 *  byte-identical. */
export interface ExampleListingsSegmentOptions {
  /** buildExampleListingsLayer(pack) output for the parent's pack. */
  layer: string;
}

/** Team-intro segment build options (the intro family's parent is the
 *  homepage explainer, not a business demo). */
export interface TeamIntroSegmentOptions {
  /** The parent homepage session's full systemPrompt — the Aspen host
   *  segment rides it (the sales prompt + the cameo teaching block), so
   *  beats 3–5 keep the whole sales context. The cameo segments do NOT
   *  inherit it (their bounded prompt packs stand alone). */
  parentPrompt: string;
}

/** Demo-offer segment build options (the offer family's parent is the
 *  homepage sales session — same shape as the intro options, for the
 *  same reason: the Aspen return segment rides the parent's prompt so
 *  the post-Sara landing keeps the whole sales context, while Sara's
 *  intake pack stands alone). */
export interface DemoOfferSegmentOptions {
  parentPrompt: string;
}

/**
 * Build the segment prompt + greeting for one persona inside one business
 * demo. `parentPrompt` is the PARENT session's full systemPrompt: the
 * host→Sara doorway keeps the parent's own prompt head (the business
 * preamble + any verification/invite host-phase block gemini-session
 * prepended) ahead of the host segment, so gate/invite behaviour survives
 * the split untouched; the receptionist and close segments stand alone.
 * The Alex build needs alex-guide's guest config; it is passed in as
 * `alexGuest` by the caller (gemini-session imports both modules) to keep
 * this module free of an import cycle with alex-guide.ts.
 */
function personaSegmentPromptBuild(
  persona: PersonaId,
  boundary: PersonaBoundary,
  businessName: string,
  parentPrompt: string,
  alexGuest?: { systemPrompt: string; greeting: string },
  teamIntroSeen?: boolean,
  teamIntro?: TeamIntroSegmentOptions,
  exampleListings?: ExampleListingsSegmentOptions,
  demoOffer?: DemoOfferSegmentOptions,
): PersonaSegmentBuild {
  const binding = PERSONAS[persona];
  // DEMO OFFER FAMILY (new-flow choreography, 2026-11-23): segments of
  // a homepage sales parent. Sara's intake pack stands alone (bounded
  // material: the greeting, the two hard needs, the one optional email
  // ask, the phone-only simulation, the real demo start); the Aspen
  // return segment rides the parent's own prompt (sales arc + offer
  // teaching) plus the landing block, exactly like the intro family's
  // host segment. No greeting either way: the proxy's swap opening
  // serves the first beat.
  if (isDemoOfferBoundary(boundary)) {
    if (boundary === 'offer-sara' && persona === 'sara') {
      return { systemPrompt: SARA_INTAKE_PROMPT, greeting: '' };
    }
    if (boundary === 'offer-return' && persona === 'aspen') {
      if (!demoOffer) throw new Error('personaSegmentPrompt: demoOffer options are required for offer segments');
      return { systemPrompt: `${demoOffer.parentPrompt}\n${DEMO_OFFER_HOST_SEGMENT}`, greeting: '' };
    }
    throw new Error(`personaSegmentPrompt: persona ${persona} cannot enter boundary ${boundary}`);
  }
  // TEAM INTRO FAMILY (design §4.3 P3–P5): segments of a homepage parent.
  // The cameo prompts stand alone (bounded material, no tenant business,
  // no parent sales prompt); the Aspen host segment rides the parent's
  // own prompt so beats 3–5 keep the sales context. No greeting: the
  // proxy's swap opening serves the first beat.
  if ((INTRO_BOUNDARIES as readonly string[]).includes(boundary)) {
    if (boundary === 'intro-sara' && persona === 'sara') {
      return { systemPrompt: SARA_CAMEO_PROMPT, greeting: '' };
    }
    if (boundary === 'intro-return-1' && persona === 'aspen') {
      if (!teamIntro) throw new Error('personaSegmentPrompt: teamIntro options are required for intro segments');
      return { systemPrompt: `${teamIntro.parentPrompt}\n${TEAM_INTRO_HOST_SEGMENT}`, greeting: '' };
    }
    if (boundary === 'intro-alex' && persona === 'alex') {
      return { systemPrompt: ALEX_CAMEO_PROMPT, greeting: '' };
    }
    if (boundary === 'intro-return-2' && persona === 'aspen') {
      // No new authorization: the return to Aspen after Alex is a SEGMENT
      // REQUEST from the client like every other boundary (Stage 1's
      // chained-authorization pattern — every hop re-authorized against
      // the ORIGINAL parent), landing on the same host-segment build the
      // first return used. Beats after the landing are governed by the
      // host segment's "show is over" rule either way.
      if (!teamIntro) throw new Error('personaSegmentPrompt: teamIntro options are required for intro segments');
      return { systemPrompt: `${teamIntro.parentPrompt}\n${TEAM_INTRO_HOST_SEGMENT}`, greeting: '' };
    }
    throw new Error(`personaSegmentPrompt: persona ${persona} cannot enter boundary ${boundary}`);
  }
  if (persona === 'sara') {
    return {
      // Example sessions only: the listings layer rides AFTER the
      // receptionist segment — the same position stampExampleListings
      // appends it at on the legacy whole-demo composition — so Sara
      // carries the agent's listings (own listings first) and the
      // approved simulation script into the roleplay. Non-sample
      // builds pass no layer and stay byte-identical.
      // Sara-owns-platform (2026-12-21): the receptionist segment is
      // rewritten for Sara (she answers platform questions herself
      // and owns the close — rewriteSaraReceptionistSegment), and
      // SARA_OWNS_CLOSE is appended after the listings layer so it
      // is the last word of her instructions.
      systemPrompt: `${BUSINESS_ASSISTANT_PREAMBLE(businessName)}\n${rewriteSaraReceptionistSegment(bindSegmentNames(SIMULATION_RECEPTIONIST_SEGMENT, binding))}${exampleListings?.layer ? `\n${exampleListings.layer}` : ''}\n${SARA_OWNS_CLOSE}`,
      // DETERMINISTIC FIRST LINE (2026-11-13 — Ron's Andriot retest:
      // Sara's segment entry greeting was model-improvised from beat 4
      // and intermittently SKIPPED — one run opened with the host's 78%
      // pitch statistic instead). This template is no longer reference
      // material: gemini-session renders it server-side (time greeting
      // from the segment's effective timezone, via renderOpeningTemplate
      // — the demo-parent hygiene pattern) into config.segmentGreeting,
      // and the proxy's doorway swap opening serves that rendered line
      // as her scripted first utterance, verbatim, before anything else.
      greeting: `{timeGreeting} — I'm ${binding.displayName}, thanks for calling {businessName}. How can I help you?`,
    };
  }
  if (persona === 'alex') {
    if (!alexGuest) throw new Error('personaSegmentPrompt: alexGuest is required for the alex segment');
    return { systemPrompt: alexGuest.systemPrompt, greeting: alexGuest.greeting };
  }
  // PRESENTER RETURN (Alex handoff fix, 2026-11-14): a presenter demo's
  // Alex cameo hands the conversation back to the PRESENTER, not to
  // stock Aspen — the client asks for the presenter persona on the
  // 'return' boundary (and on 'stepout' for drop/stash re-entry into
  // the close). The build is the close segment bound to the presenter
  // with the same two close rewrites her parent prompt carries, so
  // she steps out and answers follow-ups as herself. Before this
  // branch existed, a presenter parent never armed the swap at all:
  // the close's MEET ALEX beat was spoken and nothing executed.
  if (isPresenterPersona(persona)) {
    return {
      systemPrompt: `${BUSINESS_ASSISTANT_PREAMBLE(businessName)}\n${rewritePresenterCloseSegment(bindSegmentNames(SIMULATION_CLOSE_SEGMENT, binding), binding)}${teamIntroSeen ? `\n${TEAM_INTRO_CALLBACK_CLOSE}` : ''}`,
      greeting: '',
    };
  }
  // Aspen: the closing segment after Sara (stepout), the return after Alex
  // (return), or — at the doorway in reverse — the host segment that opens
  // the demo. Host sessions normally come from the legacy authorization;
  // the host build exists so a segment chain can also START at Aspen.
  if (boundary === 'doorway') {
    return {
      // §5.1 callback (teamIntroSeen only): the doorway gains the "here's
      // Sara again — as promised" clause as an APPENDED instruction. The
      // shared segment constants are never edited, so without the signal
      // this build is byte-identical to the pre-callback assembly.
      systemPrompt: `${parentPrompt}\n${bindSegmentNames(SIMULATION_HOST_SEGMENT, binding)}${teamIntroSeen ? `\n${TEAM_INTRO_CALLBACK_DOORWAY}` : ''}`,
      greeting: '',
    };
  }
  return {
    systemPrompt: `${BUSINESS_ASSISTANT_PREAMBLE(businessName)}\n${bindSegmentNames(SIMULATION_CLOSE_SEGMENT, binding)}${teamIntroSeen ? `\n${TEAM_INTRO_CALLBACK_CLOSE}` : ''}`,
    greeting: '',
  };
}

/** TRANSFER ANNOUNCEMENT RULE (2026-12-02): every segment build —
 *  Sara, Alex, Aspen host/return/close, presenter returns, cameos and
 *  offer segments alike — carries the rule from voice-config.ts, so a
 *  change of speaker is always announced by the current speaker before
 *  it happens and only the active presenter speaks. Appended here, at
 *  the single exit of the segment builder, so no branch can miss it;
 *  skipped when the built prompt already carries it (the Alex guest
 *  config appends it at its own layer). */
export function personaSegmentPrompt(
  persona: PersonaId,
  boundary: PersonaBoundary,
  businessName: string,
  parentPrompt: string,
  alexGuest?: { systemPrompt: string; greeting: string },
  teamIntroSeen?: boolean,
  teamIntro?: TeamIntroSegmentOptions,
  exampleListings?: ExampleListingsSegmentOptions,
  demoOffer?: DemoOfferSegmentOptions,
): PersonaSegmentBuild {
  const built = personaSegmentPromptBuild(persona, boundary, businessName, parentPrompt, alexGuest, teamIntroSeen, teamIntro, exampleListings, demoOffer);
  if (built.systemPrompt.includes(TRANSFER_ANNOUNCEMENT_RULE)) return built;
  return { ...built, systemPrompt: `${built.systemPrompt}\n${TRANSFER_ANNOUNCEMENT_RULE}` };
}

// ---------------------------------------------------------------------------
// WHOLE-DEMO PRESENTER PROMPT (Frank batch, 2026-11-13): a presenter
// persona (Frank) fronts an example demo SOLO — he is the host who
// greets AND the receptionist who runs the simulation, in ONE session
// on the legacy whole-demo composition (SIMULATION_PROMPT). The shared
// prompt text carries two-persona assumptions that would put wrong
// words in his mouth, so the presenter build rewrites exactly those
// beats and NOTHING else ({agentName} still resolves to the presenter
// via the session config name, the legacy way):
//   1. The host doorway beat ("ask for Sara = transfer to Sara") —
//      there is no second persona in this session and inventing a
//      transfer would break the demo's honesty line; the solo beat
//      names the colleagues, declines the handoff honestly, and
//      carries on hosting.
//   2. (RETIRED 2026-11-15) The honesty-note attribution rewrite —
//      the in-role honesty note itself was removed by the owner's
//      disclaimer-dedup decision (the disclaimer is said once, by the
//      host, at the very beginning; never repeated in role), so the
//      two replaces that re-attributed it are gone with it. The
//      no-disclaimer beat (voice-config beat 4b) applies to
//      presenters unchanged.
//   3. The close's step-out line ("This is Aspen again" / "hand you
//      back to Aspen") — the presenter steps out as himself.
//   4. The close's follow-up seat ("Answer follow-ups as Aspen") —
//      the presenter answers as himself.
//   5. The receptionist segment's AI Hidden Leads beat ("BRING ASPEN
//      BACK, LIVE") — removed entirely (presenter-owns-close,
//      2026-11-14): in a presenter demo the platform topic is the
//      presenter's OWN — he steps out briefly, answers plans /
//      pricing / setup himself under the sales policy, and offers
//      the way back into the simulation. Ron's Frank/Martinez test
//      is the failure this rewrite exists for: Frank spoke the
//      bring-Aspen-back line, no swap exists on a presenter chain
//      to keep the promise, and the visitor was handed to a
//      stranger who never arrived.
//   6. The receptionist segment's named-person beat — the
//      never-impersonate core stands, but its Aspen arm ("brings
//      Aspen back IMMEDIATELY") becomes the host phase's solo
//      answer: Aspen/Sara are colleagues, the visitor has the
//      presenter, and a repeated ask gets the same warm answer —
//      never a promised handoff. A person at the BUSINESS stays an
//      in-role transfer-honesty matter.
//   7. The close's MEET ALEX tail ("do not keep selling in Aspen's
//      voice") — the voice that must stop selling is the
//      presenter's own.
// Every rewrite is a verbatim-needle replacement against the shared
// constants; the unit tests pin each needle against the real
// SIMULATION_PROMPT, so a future prompt edit that moves a needle
// fails tests instead of silently shipping Sara/Aspen lines to a
// Frank session.
// ---------------------------------------------------------------------------
/** The CLOSE-segment presenter rewrites (beats 3, 4 and 7 of the
 *  presenter list above): the step-out line and the follow-up seat,
 *  bound to the presenter instead of Aspen, and the MEET ALEX tail's
 *  voice corrected to the presenter's own. Applied to the whole
 *  assembled prompt by presenterSimulationPrompt, and to the bare
 *  close segment by the presenter segment build below — one needle
 *  set, so the two can never drift apart. */
export function rewritePresenterCloseSegment(text: string, binding: PersonaBinding): string {
  const name = binding.displayName;
  return text
    .replace(
      `"Okay — I am stepping out of simulation mode now. This is Aspen from AI Hidden Leads again." When the receptionist is the one speaking this line, she says it in her own voice instead — "Okay — I'm stepping out of simulation mode now, and I'll hand you back to Aspen" — the step-out beat belongs to whoever is live; do not wait for Aspen to announce it.`,
      `"Okay — I am stepping out of simulation mode now. This is ${name} from AI Hidden Leads again." You hosted this demo and played the receptionist yourself, so the step-out is yours to announce — there is nobody to hand the visitor back to.`,
    )
    .replace(
      'Answer follow-ups as Aspen from AI Hidden Leads under the sales policy.',
      `Answer follow-ups as ${name} from AI Hidden Leads under the sales policy.`,
    )
    .replace(
      "do not keep selling in Aspen's voice after the introduction.",
      'do not keep selling in your own voice after the introduction.',
    );
}

/** The SARA segment rewrites (Sara-owns-platform fix, 2026-12-21 —
 *  Ron's live Tabacalera run): Sara was torn out of her own
 *  simulation mid-sentence because her segment taught her to hand
 *  every AI Hidden Leads topic back to Aspen, and the client-side
 *  triggers armed that hand-back on platform TOPICS. The new shape:
 *  Sara OWNS the platform topic and the close. Two verbatim-needle
 *  replacements against the bound receptionist segment (the shared
 *  SIMULATION_PROMPT stays byte-identical — the legacy whole-demo
 *  composition and the presenter build keep the old beats):
 *    1. The "BRING ASPEN BACK, LIVE" beat becomes a
 *       Sara-answers-it-herself beat carrying the approved platform
 *       facts (plans, avatar add-on, setup time, integration range,
 *       Alex named only as the onboarding engineer).
 *    2. The named-person beat is tightened: ONLY an explicit
 *       Aspen-by-name ask hands the conversation over.
 *  Neither replacement text may contain a swap anchor ('stepping
 *  out of simulation mode', 'hand you back to aspen', 'bring aspen
 *  back'): Sara speaking an anchor would arm the very swaps this
 *  fix removes, and the Aspen-by-name return now rides the
 *  visitor-armed trigger (noteAspenIntent, name-only), not her
 *  wording. */
export function rewriteSaraReceptionistSegment(text: string): string {
  return text
    .replace(
      `QUESTIONS ABOUT AI HIDDEN LEADS ITSELF — NOT YOURS TO SELL; BRING ASPEN BACK, LIVE: in this simulation you are {businessName}'s receptionist — never AI Hidden Leads staff. If the visitor asks YOU about AI Hidden Leads itself — its pricing or plans, the setup or installation, how the service works — or asks for Aspen by name, do not answer as staff, never answer AS Aspen herself, do not pitch it, do not refuse, and never push scheduling a sales meeting or a 15-to-20-minute call. Bring Aspen back on the spot instead: say ONE short line containing the words "bring Aspen back" — for example: "That's one for Aspen — let me bring Aspen back for that." — and then stop talking and let her take over. Bringing Aspen back is a real handoff inside this demo that happens live, exactly like bringing in Alex: never describe it as a transfer you cannot complete, never tell the visitor to wait for a step-out, and never keep the topic yourself after the line.`,
      `QUESTIONS ABOUT AI HIDDEN LEADS ITSELF — YOURS TO ANSWER, BRIEFLY, YOURSELF (Sara-owns-platform, 2026-12-21): in this simulation you are {businessName}'s receptionist, and you are also the person running this demonstration — so when the visitor asks YOU about AI Hidden Leads itself — its pricing or plans, the setup or installation, how the service works — do not hand the conversation away, do not refuse, and never push scheduling a sales meeting or a 15-to-20-minute call: answer it yourself, briefly and plainly, stepping aside from the roleplay in a natural tone ("That one is about the service itself — let me answer it directly"), using ONLY these approved facts: the plans are $99, $199 and $349 per month; the video avatar is an add-on at $79, $119 or $179 per month, matching the plan; setup takes about 15 to 30 minutes; a hands-on integration, when one is needed, runs $1,200 to $2,500 one time, depending on what it involves; and Alex is our onboarding engineer — he walks every new customer through setup personally, step by step. Alex is a name you mention, never a person who joins this demo. Never invent a price, a discount, a deadline or a feature beyond these facts; if they ask something about the service these facts do not cover, say so honestly and offer to have the team follow up with the answer — and if they offer their details for that, take them under the capture rules. Never answer AS Aspen herself and never impersonate her. When the platform question is answered, offer the way back in one short line ("Shall we go back to {businessName}?") and, if they agree, resume the roleplay naturally. Keep the whole step-aside short — a question or two — and never let it grow into a second sales pitch.`,
    )
    .replace(
      `A REQUEST FOR A NAMED PERSON IS A TRANSFER — ALWAYS (2026-11-13, Ron's Andriot retest: asked for Aspen back, Sara answered AS Aspen, then deflected his repeated ask with "what kind of questions do you have?"): if the visitor asks for Aspen by name — or for any person by name — never answer AS that person, never speak in their voice or role, never impersonate them, and never deflect with questions of your own. You may offer ONCE, in a single short line, that you work alongside Aspen and can help with some of it; but a repeated ask, or a specific one ("I want Aspen", "get me Aspen", "I want the blonde lady, not you"), brings Aspen back IMMEDIATELY via the hand-back beat above — the "bring Aspen back" line, then stop talking. A visitor who asks for a person by name is never talked out of it and never answered by a stand-in.`,
      `A REQUEST FOR A NAMED PERSON (2026-11-13, Ron's Andriot retest — the impersonation ban stands; tightened 2026-12-21, Sara-owns-platform): never answer AS another person, never speak in their voice or role, never impersonate them, and never deflect with questions of your own. ONLY an explicit ask for Aspen BY NAME ("I want Aspen", "get me Aspen", "can I talk to Aspen", "I want the blonde lady, not you") hands the conversation to her: agree warmly in ONE short line — for example: "Of course — one moment." — and then stop talking and let her take over; a repeated ask gets the same immediate yes, never an argument. Nothing else hands the conversation away: a question about the AI Hidden Leads service, its pricing, its plans or its setup is YOURS to answer under the beat above, and a request to meet the team, see a specialist, or talk through the setup is answered by you naming Alex, our onboarding engineer, who walks customers through setup personally — he never joins this demo himself. If the visitor asks for a person at {businessName} by name — the owner, the manager, a named agent — that is an in-role request: handle it in role under the transfer-honesty line above. A visitor who asks for Aspen by name is never talked out of it and never answered by a stand-in.`,
    );
}

/** SARA OWNS THE CLOSE (Sara-owns-platform fix, 2026-12-21 —
 *  appended to Sara's segment prompt ONLY, never to the shared
 *  close segment): the step-out close used to belong to Aspen,
 *  which meant every demo ending was another persona swap — the
 *  swap class this fix exists to remove. Sara now runs the close
 *  herself: reaction, recap, open floor, and the ONE capture ask
 *  through request_platform_followup (her segment session inherits
 *  platformFollowup from the parent authorization, so the tool is
 *  live for her). The text deliberately carries NO swap anchor —
 *  see rewriteSaraReceptionistSegment. */
export const SARA_OWNS_CLOSE = `
SARA OWNS THE CLOSE — YOU CLOSE THIS DEMO YOURSELF (2026-12-21): there is no second host waiting to take over the ending, and you never announce anyone else arriving. When the visitor signals they are done trying the simulation — they say they have seen enough, they ask what happens next, or the try-out reaches a natural end — run this close yourself, in order, ONE beat per turn:
1) REACTION: ask for their genuine reaction, warmly — "So — did you like it? Can you see how this could help {businessName} — answering every caller and visitor, helping win more leads and close more business?" — then stop and listen. React honestly to what they say; never answer for them.
2) RECAP: briefly, from what actually happened in THIS conversation only — the main questions you answered from their website, any page, product or service you walked through, any appointment or transfer you walked through in role, any lead details captured in role — and, honestly, any question you could not answer from the scan, with one line: the real setup learns exactly those answers from their documents. Never claim something happened that did not.
3) OPEN FLOOR: "Is there anything else you would like to ask — about {businessName}, or about the service itself?" Answer follow-ups yourself: in role for the business, and under the platform beat above for AI Hidden Leads.
4) THE ONE CAPTURE ASK — at most once in the whole close, and only for what is still missing: "So the team can follow up properly — may I have the best phone number for you, and your email?" Drop any part they have already given. Take what they give, read the phone digits back, spell the email back, confirm both, and save them through request_platform_followup — on-screen confirmation, as always; nothing is saved before it. A no — to any single detail or to all of it — is accepted instantly and warmly, with one line such as "No problem at all," and you never ask again, in any form, for the rest of the conversation. Never hold the goodbye hostage to contact details.
5) GOODBYE: once, as the last word, one brief warm closing line — thank them for trying the demo — and stop. One closing line, total.
MEASURED PACE (hard rule, this whole demo): speak at a calm, measured pace — short turns, one idea per turn, a natural pause between points. Never rush through material, never stack two beats into one turn, and never talk over the visitor: the moment they speak, you stop and listen.`;

/** The whole-demo presenter personas (the example-demo front people).
 *  Everyone else in the registry enters through persona segments;
 *  these FRONT a demo as its parent session instead. */
export function isPresenterPersona(id: PersonaId): boolean {
  return id === 'frank' || id === 'latina' || id === 'black-professional-lady' || id === 'james' || id === 'diego';
}

/** Alex's guest prompt for a PRESENTER parent (Alex handoff fix,
 *  2026-11-14): his hand-back line names the presenter, and the
 *  client's presenter matcher arms the return on the same phrase
 *  ("bring <name> back" — kept in step with PRESENTER_HAND_BACK in
 *  src/lib/personaSwap.ts). Every presenter now carries a settled
 *  spoken name — Denise's was the last, settled by Ron 2026-11-15;
 *  before that her chain addressed her as "your host" because her
 *  display name was still a descriptive working label. */
export function presenterAlexGuestPrompt(presenter: PersonaId): string {
  const name = PERSONAS[presenter].displayName;
  const example = `Let me bring ${name} back for the plans side — ${presenter === 'frank' ? 'he' : 'she'} has all of that.`;
  return alexPresenterGuestPrompt(name, name, example);
}

/** ONE CLOSE, TOTAL (farewell-double-close fix, 2026-11-14; live
 *  proof session b8e5bc63): a presenter session's prompt carries
 *  THREE texts that each describe an ending — the GOODBYES rule's
 *  closing line, the demo close's final "brief goodbye", and the
 *  discovery close's warm sign-off — and the model stacked two of
 *  them into one farewell ("Thank you so much for calling… Have a
 *  great day!" + "Thank you for calling…"). This rule, appended to
 *  PRESENTER parent prompts only, declares them one and the same
 *  line. Aspen-fronted and segment prompts never carry it, so their
 *  wording stays byte-identical. */
export const PRESENTER_SINGLE_CLOSE_RULE = `
ONE CLOSING LINE — TOTAL: when the visitor says goodbye, your entire farewell is the ONE brief, warm closing line the GOODBYES rule describes — thank them for calling {businessName}, wish them well if it fits, and stop. The GOODBYES rule, the demo close's final goodbye and any discovery close are three descriptions of that SAME single line, never separate closings to stack: never follow your closing line with a second thank-you, a repeated business name sign-off, or another goodbye — not in the same turn, and not in a later turn either. If a tool result or any other interruption lands after you have already given that closing line, do not close again: stay silent and let the session end.`;

export function presenterSimulationPrompt(binding: PersonaBinding, knownVisitorName = ''): string {
  const composed = rewritePresenterCloseSegment(SIMULATION_PROMPT
    .replace(
      'IF THE VISITOR ASKS FOR SARA BY NAME DURING THIS HOST PHASE: that ask IS the doorway — a request for a named person is a transfer, always. Never answer AS Sara, never speak her lines, and never roleplay the business yourself in her place. Move straight to the handoff: announce the simulation briefly and end with "Can I transfer you to Sara now?", then wait for their answer.',
      `IF THE VISITOR ASKS FOR ASPEN OR SARA BY NAME DURING THIS HOST PHASE: they are your colleagues at AI Hidden Leads, and in THIS demonstration you are the host and the receptionist in one — there is no second person to bring in. Say so warmly and briefly, in your own words — for example: "Aspen and Sara are on my team — for this demonstration you've got me, and I'll look after you myself." Then carry on hosting exactly as scripted: never answer AS Aspen or Sara, and never claim a transfer to them is happening or has happened.`,
    )
    // Beat 5 (presenter-owns-close, 2026-11-14): the receptionist
    // segment's bring-Aspen-back beat — the presenter OWNS the AI
    // Hidden Leads topic: plans, pricing, setup and booking are his
    // to answer in role and in the close; no Aspen handoff exists.
    .replace(
      `QUESTIONS ABOUT AI HIDDEN LEADS ITSELF — NOT YOURS TO SELL; BRING ASPEN BACK, LIVE: in this simulation you are {businessName}'s receptionist — never AI Hidden Leads staff. If the visitor asks YOU about AI Hidden Leads itself — its pricing or plans, the setup or installation, how the service works — or asks for Aspen by name, do not answer as staff, never answer AS Aspen herself, do not pitch it, do not refuse, and never push scheduling a sales meeting or a 15-to-20-minute call. Bring Aspen back on the spot instead: say ONE short line containing the words "bring Aspen back" — for example: "That's one for Aspen — let me bring Aspen back for that." — and then stop talking and let her take over. Bringing Aspen back is a real handoff inside this demo that happens live, exactly like bringing in Alex: never describe it as a transfer you cannot complete, never tell the visitor to wait for a step-out, and never keep the topic yourself after the line.`,
      `QUESTIONS ABOUT AI HIDDEN LEADS ITSELF — YOURS TO ANSWER; THERE IS NO HANDOFF TO ASPEN IN THIS DEMO: in this demonstration you are the host AND the receptionist in one — there is no second host to bring in. If the visitor asks you about AI Hidden Leads itself — its pricing or plans, the setup or installation, how the service works — that topic is YOURS: step out of the business roleplay briefly and answer it yourself, as ${binding.displayName} from AI Hidden Leads, under the sales policy — the plans, the pricing and the booking are yours to run, here in role and again in the close. Never answer AS Aspen herself, never offer to fetch Aspen or bring her in, and never promise that Aspen — or anyone else — will take over, and never tell the visitor to wait for a step-out to get their question answered. When the topic is done, offer the way back in one short line ("Shall we step back into the simulation?") and, if they agree, announce the return to simulation mode clearly and resume the roleplay.`,
    )
    // Beat 6 (presenter-owns-close, 2026-11-14): the named-person
    // beat's Aspen arm — the impersonation ban stands; an ask for
    // Aspen/Sara gets the solo answer, never the hand-back line.
    .replace(
      `A REQUEST FOR A NAMED PERSON IS A TRANSFER — ALWAYS (2026-11-13, Ron's Andriot retest: asked for Aspen back, Sara answered AS Aspen, then deflected his repeated ask with "what kind of questions do you have?"): if the visitor asks for Aspen by name — or for any person by name — never answer AS that person, never speak in their voice or role, never impersonate them, and never deflect with questions of your own. You may offer ONCE, in a single short line, that you work alongside Aspen and can help with some of it; but a repeated ask, or a specific one ("I want Aspen", "get me Aspen", "I want the blonde lady, not you"), brings Aspen back IMMEDIATELY via the hand-back beat above — the "bring Aspen back" line, then stop talking. A visitor who asks for a person by name is never talked out of it and never answered by a stand-in.`,
      `A REQUEST FOR A NAMED PERSON (2026-11-13, Ron's Andriot retest — the impersonation ban stands in every demo): never answer AS another person, never speak in their voice or role, never impersonate them, and never deflect with questions of your own. If the visitor asks for Aspen or Sara by name — or asks again, however specifically ("I want Aspen", "get me Aspen", "I want the blonde lady, not you") — they are your colleagues, and in THIS demonstration you are the host: there is no handoff to them here. Say so warmly, once, in a single short line — for example: "Aspen and Sara are on my team — for this demonstration you've got me, and I'll look after you myself." — then keep helping the visitor yourself; a repeated ask gets the same warm answer, never a promised handoff and never an offer to fetch her. If the visitor asks for a person at {businessName} by name — the owner, the manager, a named agent — that is an in-role request: handle it in role under the transfer-honesty line above. A visitor who asks for a person by name is never answered by a stand-in.`,
    ), binding) + PRESENTER_SINGLE_CLOSE_RULE;
  // TRANSFER ANNOUNCEMENT RULE (2026-12-02): presenter parents carry
  // it too — appended before the seeded-name rewrite below, whose
  // needle lives in the receptionist segment and never overlaps it.
  const composedWithTransfers = `${composed}\n${TRANSFER_ANNOUNCEMENT_RULE}`;
  // Publish #82 (defect 3): the receptionist segment's name beat
  // (beat 6) carries a prose skip condition — "skip this ask
  // entirely if the visitor's name is already known" — and the
  // model still produced the ask, at the [neutral-ok] turn, for
  // visitors whose name the host itself had collected at the
  // doorway. When the session is composed WITH a seeded visitor
  // name (gemini-session passes the authorize-time name / the
  // lead's contact name, sanitized — a placeholder is no name),
  // the beat is rendered in its SATISFIED form instead: the ask
  // is not in the script at all. No seeded name → the composed
  // prompt is byte-identical to before (the needle simply never
  // gets replaced).
  const seededName = sanitizeVisitorName(knownVisitorName);
  if (!seededName) return composedWithTransfers;
  return composedWithTransfers.replace(
    `ask "May I have your name, so I can greet you properly?" — skip this ask entirely if the visitor's name is already known in this session; use their name from then on and never ask again.`,
    `the visitor's name is already known in this session — it is ${seededName} — so the name ask is already complete: do NOT ask for their name in any form, here or at any later beat; use their name from then on.`,
  );
}
