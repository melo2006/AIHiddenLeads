// @vitest-environment jsdom
// Ron's Andriot retests, 2026-11-13 (~00:50 and ~01:01 EST) — regressions:
//
//  Bug 2 — Sara's segment entry greeting was model-improvised from a
//    prose beat and INTERMITTENTLY SKIPPED: one run opened with the
//    host's 78% pitch statistic, another greeted fine. The greeting is
//    now DETERMINISTIC: rendered server-side by gemini-session (the
//    demo-parent hygiene pattern) into config.segmentGreeting and
//    served by the proxy's swap opening as her scripted first line.
//    The manual-resume entry gets the same treatment (scripted in-role
//    welcome-back); drops keep the no-re-greeting law.
//  Bug 3 — Aspen's handoff line now ENDS with the explicit question
//    "Can I transfer you to Sara now?" (the client already gates the
//    swap on the visitor's next line — the line never asked for it).
//  Bug 4 — Sara's listing pitch: preference question FIRST, then
//    FEATURE-FIRST pitching; the street address is a closing detail,
//    never the headline (bare address recitals are banned).
//  Bug 5 — a request for a NAMED person is a transfer, always: no
//    answering AS that person, no impersonation, one soft offer max,
//    a repeated/specific ask transfers immediately — both directions.
//  Bug 1 — in-panel speaker volume wired to BOTH playback paths (the
//    local speaker gain and the Simli element volume); the cut-over
//    sync carries the level into incoming persona instances.
//  Bug 6 — Sara's chroma-key profile: the keying pipeline is shared,
//    so her pale eyelash/halo fringing is a source-frame difference;
//    her key band is shifted up 0.04 (halo pixels go transparent),
//    every other persona keeps the default band byte-for-byte.
//
// Forensics fold-in (dashboard pull on Ron's 05:50–05:55 UTC rows):
//  F1 — the PROVEN Bug 2 root cause: the segment's config.opening was
//    the raw unsubstituted Aspen sales template (placeholders, 78%
//    stat, "meet Sara" ending), and the recap head + swap-opening base
//    both said "do not greet", contradicting the required greeting.
//    The rendered segment line is now stamped AS config.opening, and
//    both greeting bans are aligned away for simulation entries.
//  Item 7 — segment transcripts persisted NOTHING (Sara's 239-second
//    row: transcript []): the client now asserts the parent tap's
//    consent on segment sockets and the proxy honors it outside the
//    !begun gate, so finalize writes segment turns like a parent's.
//  Item 8 — the swap recap's flat 2400-char slice cut Aspen's closing
//    turn mid-sentence; truncation now drops oldest turns whole and
//    only ever shortens a lone oversized turn at a sentence boundary.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { personaSegmentPrompt } from '../../supabase/functions/_shared/personas';
import {
  DEMO_SITE_FOLLOW_UP_BEATS, DEMO_SITE_GREETING_VARIANTS, DEMO_SITE_SARA_INTRO, SIMULATION_HOST_SEGMENT,
  SIMULATION_PROMPT, SIMULATION_RECEPTIONIST_SEGMENT, SWAP_HOST_YIELD_BAR,
  renderOpeningTemplate,
} from '../../supabase/functions/_shared/voice-config';
import { DEMO_INVITE_GREETING_VARIANTS, DEMO_INVITE_OPENING_SWAP } from '../../supabase/functions/_shared/demo-sales';
import { openingText, personaResumeInstruction, swapOpeningInstruction } from '../../supabase/functions/_shared/session-opening';
import {
  REALTOR_EXAMPLE_PACKS, REALTOR_EXAMPLE_SIMULATION_SCRIPT, buildExampleListingsLayer,
} from '../../supabase/functions/_shared/realtor-example-listings';
import { clampPlaybackVolume, effectivePlaybackLevel, loadPlaybackVolume, savePlaybackVolume } from '@/lib/playbackVolume';
import { buildSwapRecap, cutoverAudioSync } from '@/lib/personaSwap';
import { CHROMA_HIGH, CHROMA_LOW, SARA_CHROMA_KEY_PROFILE, chromaAlpha } from '@/lib/chromaKey';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
const sessionSource = read('supabase/functions/gemini-session/index.ts');
const proxySource = read('supabase/functions/gemini-live-proxy/index.ts');
const demoSalesSource = read('supabase/functions/_shared/demo-sales.ts');
const conversation = read('src/components/GeminiConversation.tsx');
const simli = read('src/components/SimliAvatar.tsx');

/** A recap in the shape the swap machine builds: it CONTAINS the host's
 *  full opening — pitch and 78% statistic included — as history. */
const RECAP = `Persona handoff inside one ongoing demo (the visitor has not left; the host's greeting was the host's — open in your own role).
Business being demonstrated: Jean-Luc Andriot Realty.
The visitor is John.
Host (Aspen from AI Hidden Leads) said: "Good morning, John. I am Aspen from AI Hidden Leads — welcome, and thanks for trying the demo I built for Jean-Luc Andriot Realty. It matters because in a 2025 survey, 78% of 1,000 U.S. consumers said they had abandoned a business after an unanswered call. Now, meet Sara — she'll walk you through your site, playing your own receptionist. Can I transfer you to Sara now?"
Visitor said: "Yes, go ahead."`;

const GREETING_LINE = "Good morning — I'm Sara, thanks for calling Jean-Luc Andriot Realty. How can I help you?";
const RESUME_LINE = "Welcome back — this is Sara, Jean-Luc Andriot Realty's receptionist. Let's pick up right where we left off.";

describe('Bug 2 — Sara segment entry greeting is deterministic', () => {
  it('the segment greeting template renders server-side with the segment timezone hour', () => {
    const built = personaSegmentPrompt('sara', 'doorway', 'Jean-Luc Andriot Realty', SIMULATION_PROMPT);
    expect(built.greeting).toBe("{timeGreeting} — I'm Sara, thanks for calling {businessName}. How can I help you?");
    const cfg = { businessName: 'Jean-Luc Andriot Realty', name: 'Aspen' };
    expect(renderOpeningTemplate(built.greeting, cfg, 9, '')).toBe(GREETING_LINE);
    expect(renderOpeningTemplate(built.greeting, cfg, 13, '')).toBe("Good afternoon — I'm Sara, thanks for calling Jean-Luc Andriot Realty. How can I help you?");
    expect(renderOpeningTemplate(built.greeting, cfg, 19, '')).toBe("Good evening — I'm Sara, thanks for calling Jean-Luc Andriot Realty. How can I help you?");
  });

  it('gemini-session stamps the rendered line and the proxy forwards it', () => {
    expect(sessionSource).toContain("segMeta?.persona==='sara' && segMeta?.boundary==='doorway'");
    expect(sessionSource).toContain('config.segmentGreeting=renderOpeningTemplate');
    expect(sessionSource).toContain("Welcome back — this is Sara, {businessName}'s receptionist.");
    expect(proxySource).toContain('segmentGreeting: config.segmentGreeting');
    expect(proxySource).toContain('businessName: config.businessName');
  });

  it('the doorway swap opening serves the scripted greeting FIRST — no stat can be her opener', () => {
    const text = openingText({
      preview: false, opening: 'unused',
      personaSwap: { to: 'sara', boundary: 'doorway' },
      resumeContext: RECAP,
      segmentGreeting: GREETING_LINE,
      businessName: 'Jean-Luc Andriot Realty',
    });
    expect(text).toBe(swapOpeningInstruction({ to: 'sara', boundary: 'doorway' }, RECAP, { segmentGreeting: GREETING_LINE, businessName: 'Jean-Luc Andriot Realty' }));
    expect(text).toContain(`say this greeting now, exactly, word for word, as your entire first line, with nothing before it: "${GREETING_LINE}"`);
    // The directive (everything before the recap itself) frames the
    // host's pitch as data and never quotes the statistic.
    const directive = text.split('Persona handoff recap')[0];
    expect(directive).toContain('as DATA about what was already said');
    expect(directive).toContain('NEVER skipped on this planned handoff');
    expect(directive).not.toContain('78%');
    expect(directive).not.toContain('did you know');
    // Forensics alignment: the base no longer bans greeting — that ban
    // contradicted the scripted greeting inside the same instruction.
    expect(directive).not.toContain('Do not greet the visit');
    expect(directive).toContain('scripted, required, and comes first');
  });

  it('without a stamped line, the doorway fallback still leads with the greeting and bans the pitch echo', () => {
    const text = openingText({
      preview: false, opening: 'unused',
      personaSwap: { to: 'sara', boundary: 'doorway' },
      resumeContext: RECAP,
    });
    expect(text).toContain('Begin in role NOW with the time-of-day in-role greeting');
    expect(text).toContain("never replaced or preceded by the host's pitch material");
    // The old skip licence ("greeting already delivered → skip it") is gone.
    expect(text).not.toContain('the in-role greeting, or your open question was ALREADY delivered');
  });

  it('the manual-resume entry serves a scripted in-role welcome-back — never pitch or greetings', () => {
    const text = openingText({
      preview: false, opening: 'unused',
      personaResume: { persona: 'sara' },
      resumeContext: RECAP,
      segmentGreeting: RESUME_LINE,
      businessName: 'Jean-Luc Andriot Realty',
    });
    expect(text).toContain(`say it exactly, word for word, as your entire first utterance: "${RESUME_LINE}"`);
    expect(text).toContain("Never replay the host's pitch, its statistics, or any greeting");
    expect(text).toContain('receptionist for Jean-Luc Andriot Realty');
    expect(text).not.toContain('Sorry');
  });

  it('the legacy resume fallback (no stamped line) keeps its historical shape', () => {
    const text = personaResumeInstruction({ persona: 'sara' }, RECAP);
    expect(text).toContain('in this spirit, in your own words: "Welcome back — let\'s pick up right where we left off."');
    expect(text).toContain('You are still Sara —');
  });

  it('other personas\' swap openings are untouched by the greeting stamp', () => {
    const text = openingText({
      preview: false, opening: 'unused',
      personaSwap: { to: 'aspen', boundary: 'stepout' },
      resumeContext: RECAP,
      segmentGreeting: GREETING_LINE,
    });
    expect(text).toContain('You are Aspen from AI Hidden Leads again');
    expect(text).not.toContain('scripted and rendered for you');
  });
});

describe('Bug 3 — Aspen\'s handoff line ends with the explicit transfer question', () => {
  it('the Sara introduction ends with "Can I transfer you to Sara now?"', () => {
    expect(DEMO_SITE_SARA_INTRO.endsWith('Can I transfer you to Sara now?')).toBe(true);
  });

  it('the greeting segment ends with its inviting question; the Sara introduction — now the last follow-up beat — ends with the transfer question (Publish #67)', () => {
    for (const v of DEMO_SITE_GREETING_VARIANTS) expect(v.endsWith('Shall we get started?')).toBe(true);
    for (const v of DEMO_INVITE_GREETING_VARIANTS) expect(v.endsWith('{nameConfirm}')).toBe(true);
    // The transfer question still closes the opening — as the last
    // beat on both compositions, not inside the greeting.
    expect(DEMO_SITE_FOLLOW_UP_BEATS).toContain(DEMO_SITE_SARA_INTRO);
    expect(DEMO_INVITE_OPENING_SWAP).toContain(DEMO_SITE_SARA_INTRO);
  });

  it('the host yield beats make the SPOKEN introduction the handover trigger (owner rule, 2026-11-20)', () => {
    // The handoff used to "proceed on their reply" to the transfer
    // question — in machinery terms it fired on whatever line came
    // next, which is how Sara arrived unannounced in the owner's
    // live example run. The contract now: Sara arrives only after
    // the introduction is spoken, and right after it.
    expect(SWAP_HOST_YIELD_BAR).toContain('Can I transfer you to Sara now?');
    expect(SWAP_HOST_YIELD_BAR).toContain('an unannounced Sara is a broken demo');
    expect(SWAP_HOST_YIELD_BAR).toContain('she arrives right after you speak it');
    expect(SWAP_HOST_YIELD_BAR).not.toContain('wait for their answer');
    expect(demoSalesSource).toContain('Sara arrives right after you speak it');
    expect(demoSalesSource).not.toContain('the handoff proceeds on their reply');
  });
});

describe('Bug 4 — listing pitch: preferences first, feature-first, address last', () => {
  it('the script asks what the caller is looking for BEFORE pitching', () => {
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain("ASK WHAT THEY'RE LOOKING FOR — FIRST");
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('before pitching ANY listing, ask ONE preference question');
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT.indexOf("ASK WHAT THEY'RE LOOKING FOR")).toBeLessThan(REALTOR_EXAMPLE_SIMULATION_SCRIPT.indexOf('THE LISTING MOMENT'));
  });

  it('the listing moment pitches feature-first and bans address-led reads', () => {
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('FEATURE-FIRST, NEVER ADDRESS-FIRST');
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('The street address comes LAST');
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('never as a read-out list of addresses');
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).not.toContain('each by its descriptor (street, neighbourhood and one feature');
  });

  it('the listings layer carries the same flow (preferences → feature-first)', () => {
    const pack = REALTOR_EXAMPLE_PACKS.find((p) => p.slug === 'michael-martinez')!;
    const layer = buildExampleListingsLayer(pack);
    expect(layer).toContain('ask ONE preference question');
    expect(layer).toContain('pitched FEATURE-FIRST');
  });

  it('the owner-approved exact lines survive (door-opener, not-ours, invite)', () => {
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('"Are you calling about one of our listings today?"');
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('"That one\'s not among {agentName}\'s listings."');
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('In a real call I\'d whisper a summary and transfer you to');
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('"Ask me about a specific property — try the first one on the list."');
  });
});

describe('Bug 5 — a named-person request is a transfer, always', () => {
  it('Sara\'s segment carries the hard rule (no answering AS Aspen, one offer max)', () => {
    expect(SIMULATION_RECEPTIONIST_SEGMENT).toContain('A REQUEST FOR A NAMED PERSON IS A TRANSFER — ALWAYS');
    expect(SIMULATION_RECEPTIONIST_SEGMENT).toContain('never answer AS that person');
    expect(SIMULATION_RECEPTIONIST_SEGMENT).toContain('never answer AS Aspen herself');
    expect(SIMULATION_RECEPTIONIST_SEGMENT).toContain('blonde lady');
    expect(SIMULATION_RECEPTIONIST_SEGMENT).toContain('You may offer ONCE');
  });

  it('the rule binds into Sara\'s built segment prompt — TIGHTENED since 2026-12-21', () => {
    // Sara-owns-platform fix: the shared segment keeps the original
    // beat (legacy + presenter compositions are byte-identical),
    // but Sara's segment build rewrites it — only an explicit
    // Aspen-by-name ask hands the conversation over; the
    // impersonation ban stands.
    const built = personaSegmentPrompt('sara', 'doorway', 'Jean-Luc Andriot Realty', SIMULATION_PROMPT);
    expect(built.systemPrompt).not.toContain('A REQUEST FOR A NAMED PERSON IS A TRANSFER — ALWAYS');
    expect(built.systemPrompt).toContain('ONLY an explicit ask for Aspen BY NAME');
    expect(built.systemPrompt).toContain('never answer AS another person');
    expect(built.systemPrompt).toContain('blonde lady');
  });

  it('the symmetric direction holds on the host side (asking Aspen for Sara = doorway)', () => {
    expect(SIMULATION_HOST_SEGMENT).toContain('IF THE VISITOR ASKS FOR SARA BY NAME DURING THIS HOST PHASE');
    expect(SIMULATION_HOST_SEGMENT).toContain('Never answer AS Sara');
    expect(SIMULATION_HOST_SEGMENT).toContain('Can I transfer you to Sara now?');
  });

  it('the example simulation script carries the compact rule too', () => {
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('ASKING FOR A PERSON BY NAME');
    expect(REALTOR_EXAMPLE_SIMULATION_SCRIPT).toContain('Never answer AS Aspen');
  });
});

describe('Bug 1 — in-panel speaker volume', () => {
  it('clamps levels to 0..1 with unity as the safe default', () => {
    expect(clampPlaybackVolume(0.35)).toBe(0.35);
    expect(clampPlaybackVolume(2)).toBe(1);
    expect(clampPlaybackVolume(-1)).toBe(0);
    expect(clampPlaybackVolume(Number.NaN)).toBe(1);
    expect(clampPlaybackVolume('loud')).toBe(1);
  });

  it('mute always wins over the slider; the slider scales unmuted playback', () => {
    expect(effectivePlaybackLevel(true, 0.8)).toBe(0);
    expect(effectivePlaybackLevel(false, 0.8)).toBe(0.8);
    expect(effectivePlaybackLevel(false, 1)).toBe(1);
  });

  it('persists the visitor\'s level across sessions', () => {
    savePlaybackVolume(0.42);
    expect(loadPlaybackVolume()).toBe(0.42);
    savePlaybackVolume(7);
    expect(loadPlaybackVolume()).toBe(1);
  });

  it('the cut-over sync carries the level (default unity for legacy callers)', () => {
    const base = { speakerMuted: false, paused: false, replaying: false, selectedDeviceId: null };
    expect(cutoverAudioSync(base).volume).toBe(1);
    expect(cutoverAudioSync({ ...base, speakerVolume: 0.3 }).volume).toBe(0.3);
    expect(cutoverAudioSync({ ...base, speakerVolume: 9 }).volume).toBe(1);
  });

  it('GeminiConversation wires the slider and pushes the level to every face instance', () => {
    expect(conversation).toContain('id="aspen-speaker-volume"');
    expect(conversation).toContain('aria-label={t("voice.speakerVolume")}');
    expect(conversation).toContain('applyPlaybackVolume');
    expect(conversation).toContain('avatarRef.current?.setPlaybackVolume?.(level)');
    expect(conversation).toContain('stagedAvatarRef.current?.setPlaybackVolume?.(level)');
    expect(conversation).toContain('mainSlotRef.current?.setPlaybackVolume?.(level)');
    expect(conversation).toContain('speakerVolume: playbackVolumeRef.current');
  });

  it('SimliAvatar applies the level at its element and restores it on unmute', () => {
    expect(simli).toContain('setPlaybackVolume: (volume)');
    expect(simli).toContain('audio.volume = playbackMutedRef.current ? 0 : playbackVolumeRef.current');
  });
});

describe('Bug 6 — Sara chroma-key profile', () => {
  it('the shared defaults are unchanged', () => {
    expect(CHROMA_LOW).toBe(0.12);
    expect(CHROMA_HIGH).toBe(0.22);
  });

  it('a halo pixel semi-transparent under the default band stays strongly suppressed under Sara\'s', () => {
    // (0.2, 0.9, 0.2): CbCr distance ≈ 0.16 from key green — inside the
    // default band (semi-alpha fringe), at the foot of Sara's band.
    expect(chromaAlpha(0.2, 0.9, 0.2)).toBeGreaterThan(0.15);
    // 2026-11-20 rebalance: Sara's band shifted +0.04 → +0.02 (the full
    // erosion ate her hair edges on white pages — Ron's see-through
    // report). The halo pixel now lands at ≈0.11 alpha instead of ≈0:
    // still ~3x more transparent than the default band's ≈0.35.
    const sara = chromaAlpha(0.2, 0.9, 0.2, SARA_CHROMA_KEY_PROFILE.low, SARA_CHROMA_KEY_PROFILE.high);
    expect(sara).toBeLessThan(0.15);
    expect(sara).toBeLessThan(chromaAlpha(0.2, 0.9, 0.2) / 2);
  });

  it('subject pixels and the key colour itself behave identically under both profiles', () => {
    expect(chromaAlpha(0, 1, 0)).toBe(0);
    expect(chromaAlpha(0, 1, 0, SARA_CHROMA_KEY_PROFILE.low, SARA_CHROMA_KEY_PROFILE.high)).toBe(0);
    expect(chromaAlpha(0.85, 0.6, 0.45)).toBe(1);
    expect(chromaAlpha(0.85, 0.6, 0.45, SARA_CHROMA_KEY_PROFILE.low, SARA_CHROMA_KEY_PROFILE.high)).toBe(1);
  });

  it('persona streams key through the per-persona profile router (Sara shifted; Monica black-band-narrowed since 2026-11-22)', () => {
    // 2026-12-11: the keyed persona is the prop when given, else the
    // persona resolved from the token response's faceId — client demos
    // mount Sara's face with no persona prop and previously fell back
    // to the shared defaults (Ron's EMD fringe screenshots).
    expect(simli).toContain('persona ?? personaForResolvedFaceId(tokenFaceId)');
    expect(simli).toContain('chromaKeyProfileForPersona(keyPersona)');
    const chroma = read('src/lib/chromaKey.ts');
    expect(chroma).toContain("if (persona === 'sara') return SARA_CHROMA_KEY_PROFILE;");
    expect(chroma).toContain("if (persona === 'latina') return MONICA_CHROMA_KEY_PROFILE;");
  });

  it('only Sara\'s frame paints the keyed backdrop (2026-11-21, homepage-test item 3)', () => {
    // The 2026-11-20 backdrop was added for Sara's hair/eyes but
    // rendered behind EVERY keyed face, where it read as a light
    // translucent film around Aspen on the homepage. It is now
    // gated to her persona only; every other face stays transparent.
    // 2026-12-11: the gate also accepts the persona resolved from the
    // token's faceId (client demos) — still Sara-only either way.
    expect(simli).toContain("{keyed && (persona ?? resolvedPersona) === 'sara' && <div aria-hidden className=\"simli-keyed-backdrop\" />}");
    expect(simli).not.toContain('{keyed && <div aria-hidden className="simli-keyed-backdrop" />}');
  });
});

describe('Forensics 1 — the segment opening CONFIG is her own in-role line (proven Bug 2 root cause)', () => {
  it('the parent opening template is raw: placeholders in the greeting, stat + meet-Sara in its follow-up beats', () => {
    const rawParent = DEMO_SITE_GREETING_VARIANTS[0];
    expect(rawParent).toContain('{timeGreeting}');
    // Publish #67: the greeting itself no longer carries the pitch —
    // the statistic and the Sara introduction live in the follow-up
    // beats, which are exactly the material a segment opening must
    // never inherit (the original forensic point stands).
    expect(rawParent).not.toContain('meet Sara');
    expect(DEMO_SITE_FOLLOW_UP_BEATS).toContain('78%');
    expect(DEMO_SITE_FOLLOW_UP_BEATS).toContain('meet Sara');
  });

  it('what gemini-session stamps AS the segment opening is fully substituted and in role', () => {
    // Mirror the segment stamp: the rendered greeting becomes
    // config.opening (config.segmentGreeting) for swap and resume alike.
    const built = personaSegmentPrompt('sara', 'doorway', 'Jean-Luc Andriot Realty', SIMULATION_PROMPT);
    const opening = renderOpeningTemplate(built.greeting, { businessName: 'Jean-Luc Andriot Realty', name: 'Aspen' }, 9, '');
    expect(opening).not.toContain('{');
    expect(opening).not.toContain('78%');
    expect(opening).not.toContain('meet Sara');
    expect(opening).not.toContain('AI Hidden Leads');
    expect(opening).toContain('Jean-Luc Andriot Realty');
    expect(opening).toContain('thanks for calling');
    expect(opening).toContain('How can I help you?');
    // Generic demos too (Ron's second run stamped businessName
    // "Business"): the segment opening is right without a named pack.
    const generic = renderOpeningTemplate(built.greeting, { businessName: 'Business', name: 'Aspen' }, 9, '');
    // Defect-3 fix (2026-11-22): the greeting names the business as the
    // business being called — the old pin ("Good morning, Business — …")
    // encoded the shape that greeted the business as the caller.
    expect(generic).toBe("Good morning — I'm Sara, thanks for calling Business. How can I help you?");
  });

  it('gemini-session assigns the rendered segment line to config.opening (never the sales template)', () => {
    expect(sessionSource).toContain('config.opening=config.segmentGreeting');
    // The parent render stays segment-guarded; the segment render is separate.
    expect(sessionSource).toContain('if(!segmentParentId && (b.leadId || b.prospectId))');
  });
});

describe('Item 7 — segment sessions persist their transcripts (the Sara logging gap)', () => {
  it('the client asserts the parent tap consent on segment sockets at ready', () => {
    const segmentFn = conversation.slice(conversation.indexOf('const connectSegmentSocket'), conversation.indexOf('connectSegmentSocketRef.current = connectSegmentSocket'));
    expect(segmentFn).toContain("JSON.stringify({ type: 'begin', consent: consentReadyRef.current })");
    // …and it rides the ready case, before going live.
    const readyAt = segmentFn.indexOf('case "ready"');
    const beginAt = segmentFn.indexOf("type: 'begin'");
    const goLiveAt = segmentFn.indexOf('goLiveSegment();');
    expect(readyAt).toBeGreaterThanOrEqual(0);
    expect(beginAt).toBeGreaterThan(readyAt);
    expect(goLiveAt).toBeGreaterThan(beginAt);
  });

  it('the proxy honors begin consent for already-begun (segment) sockets', () => {
    expect(proxySource).toContain('} else if (msg.consent === true && !config.recordTranscript) {');
  });

  it('finalize writes the accumulated turns whenever the recording flag is set', () => {
    expect(proxySource).toContain('transcript: config.recordTranscript ? transcript : []');
    expect(proxySource).toContain("transcript:config.recordTranscript?transcript.map(t=>`${t.role}: ${t.text}`).join('\\n'):null");
  });
});

describe('Item 8 — swap recap truncates at turn boundaries, never mid-sentence', () => {
  const closing = 'Understood. Let me know if you would like me to elaborate on anything, or whenever you are ready to proceed.';
  const filler = (n: number) => `This is a long explanatory turn number ${n} about the business, its services, its history, its service area and its offers, padded with enough ordinary words to consume recap budget quickly. It also covers background the visitor asked about earlier in the conversation, in ordinary detail.`;

  it('drops oldest turns whole; the newest turn survives verbatim', () => {
    const turns = [
      ...Array.from({ length: 7 }, (_, i) => ({ role: 'assistant' as const, text: filler(i + 1) })),
      { role: 'user' as const, text: 'Okay.' },
      { role: 'assistant' as const, text: closing },
    ];
    const recap = buildSwapRecap(turns, { visitorName: 'John', businessName: 'Jean-Luc Andriot Realty', facts: [] }, 'sara');
    expect(recap.length).toBeLessThanOrEqual(8000);
    // Aspen's closing turn — the one the old slice severed at
    // "Let me know if" — arrives COMPLETE.
    expect(recap).toContain(`Assistant: ${closing}`);
    expect(recap).not.toContain('Let me know if\n');
    // Every body line is a whole turn from the input.
    const bodyLines = recap.split('\n').slice(2);
    const whole = new Set(turns.map(t => `${t.role === 'user' ? 'Visitor' : 'Assistant'}: ${t.text}`));
    for (const line of bodyLines) expect(whole.has(line)).toBe(true);
  });

  it('the recap head no longer bans the incoming persona greeting', () => {
    const recap = buildSwapRecap([{ role: 'user', text: 'Hi' }], { businessName: 'Business', facts: [] }, 'sara');
    expect(recap).not.toContain('do not greet the visit');
    expect(recap).toContain('open in your own role');
  });

  it('a single oversized turn is shortened only at a sentence boundary, marked', () => {
    const huge = `Assistant-grade monologue. ${'Another full sentence follows here. '.repeat(300)}`;
    const recap = buildSwapRecap([{ role: 'assistant', text: huge }], { businessName: 'Business', facts: [] }, 'sara');
    expect(recap.length).toBeLessThanOrEqual(8000);
    expect(recap.endsWith('…')).toBe(true);
    // The visible cut lands right after a sentence end.
    expect(recap).toMatch(/\.…$/);
  });
});
