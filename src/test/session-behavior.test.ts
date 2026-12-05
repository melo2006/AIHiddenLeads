// @vitest-environment node
// Session-behavior cluster (2026-11-21, homepage-test items 1, 4, 8):
//   item 1 — a visitor's explicit end request ends the session
//     promptly: the end_conversation tool (homepage + simulation,
//     dispatched before the platform gate), the prompt hook in the
//     sales layer ([[END_CONVERSATION]] on a genuine final goodbye),
//     and the deterministic detectEndIntent backstop on COMPLETED
//     caller transcriptions; the recorded reason is
//     visitor_requested, never the silence ladder.
//   item 4 — the silence/engagement clocks also key on RAW visitor
//     mic activity forwarded by the client speech gate, so a visitor
//     talking continuously (no completed turn yet) never receives a
//     check-in; TRUE silence keeps the approved ladder untouched.
//   item 8 — the authorized session length is a SOFT deadline: a
//     wrap-up path as it approaches, a visible client warning, and
//     an extension while either side is still talking; only the
//     absolute cap (or a deadline reached in silence) closes.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, test } from 'vitest';
import { detectEndIntent } from '../../supabase/functions/_shared/farewell';
import {
  freshSessionCeilingState, sessionCeilingAction,
  SESSION_ABSOLUTE_CAP_SECONDS, SESSION_EXTENSION_SECONDS,
  freshSessionClockState, noteHumanLegConnected, noteHumanLegEnded,
  aiElapsedSeconds, humanLegSeconds, humanLegCapDue,
  HUMAN_LEG_CAP_SECONDS,
} from '../../supabase/functions/_shared/homepage-pacing';
import { handoffCapReturnInstruction, handoffReturnInstruction } from '../../supabase/functions/_shared/handoff-return';
import { HOMEPAGE_SALES_LAYER } from '../../supabase/functions/_shared/homepage-knowledge';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
const proxy = read('supabase/functions/gemini-live-proxy/index.ts');
const client = read('src/components/GeminiConversation.tsx');

describe('detectEndIntent — embedded end requests (item 1c)', () => {
  it('matches clear end phrases buried in a longer sentence', () => {
    expect(detectEndIntent('Please hang up now')).toBe(true);
    expect(detectEndIntent("Okay, that's all I needed, thank you")).toBe(true);
    expect(detectEndIntent('End the call please, I have to run')).toBe(true);
    expect(detectEndIntent('Thanks so much, goodbye')).toBe(true);
    expect(detectEndIntent("That's it for me, I'm done")).toBe(true);
    expect(detectEndIntent('Disconnect me please')).toBe(true);
  });

  it('matches the equivalents in the other session languages', () => {
    expect(detectEndIntent('Por favor, cuelga ya')).toBe(true);
    expect(detectEndIntent('Eso es todo, gracias')).toBe(true);
    expect(detectEndIntent('Pode desligar, por favor')).toBe(true);
    expect(detectEndIntent('É só isso, obrigado')).toBe(true);
    expect(detectEndIntent("Raccrochez, s'il vous plaît")).toBe(true);
    expect(detectEndIntent("C'est tout, au revoir")).toBe(true);
  });

  it('rejects prohibitions, not-readies and new requests riding along', () => {
    expect(detectEndIntent("Don't hang up yet")).toBe(false);
    expect(detectEndIntent('Do not end the call')).toBe(false);
    expect(detectEndIntent("I'm not ready to hang up")).toBe(false);
    expect(detectEndIntent("I'm not done yet")).toBe(false);
    expect(detectEndIntent("Before you hang up, what's the price?")).toBe(false);
    expect(detectEndIntent('My client said goodbye to his old answering service')).toBe(false);
    expect(detectEndIntent("That's all very interesting, but tell me about pricing")).toBe(false);
    expect(detectEndIntent('How much does it cost to end the call early?')).toBe(false);
  });

  it('rejects ordinary conversation and empty input', () => {
    expect(detectEndIntent('')).toBe(false);
    expect(detectEndIntent('Tell me more about the video avatar')).toBe(false);
    expect(detectEndIntent('We lose a lot of calls after hours')).toBe(false);
  });
});

describe('session ceiling — soft deadline machine (item 8)', () => {
  it('starts at the authorized seconds with the absolute cap above it', () => {
    const s = freshSessionCeilingState(900);
    expect(s.deadlineSeconds).toBe(900);
    expect(s.capSeconds).toBe(SESSION_ABSOLUTE_CAP_SECONDS);
    expect(SESSION_ABSOLUTE_CAP_SECONDS).toBe(3600);
  });

  it('wrap-up fires once at the lead mark, then the warning once', () => {
    let s = freshSessionCeilingState(900);
    expect(sessionCeilingAction(s, 700, 5).action).toBeNull();
    const w = sessionCeilingAction(s, 781, 5); // 119s remaining
    expect(w.action).toBe('wrapup');
    s = w.state;
    expect(sessionCeilingAction(s, 800, 5).action).toBeNull(); // no repeat
    const warn = sessionCeilingAction(s, 841, 5); // 59s remaining
    expect(warn.action).toBe('warn');
    s = warn.state;
    expect(sessionCeilingAction(s, 850, 5).action).toBeNull();
  });

  it('an ACTIVE conversation extends at the deadline instead of dying', () => {
    const s = freshSessionCeilingState(900);
    const r = sessionCeilingAction({ ...s, wrapupInjected: true, warningSent: true }, 900, 12);
    expect(r.action).toBe('extend');
    expect(r.state.deadlineSeconds).toBe(900 + SESSION_EXTENSION_SECONDS);
    // The wrap-up/warning cycle re-arms for the new deadline.
    expect(r.state.wrapupInjected).toBe(false);
    expect(r.state.warningSent).toBe(false);
  });

  it('a quiet session closes at the deadline', () => {
    const s = freshSessionCeilingState(900);
    expect(sessionCeilingAction(s, 900, 300).action).toBe('close');
  });

  it('even an active conversation closes at the absolute cap', () => {
    const s = freshSessionCeilingState(900);
    const atCap = { ...s, deadlineSeconds: SESSION_ABSOLUTE_CAP_SECONDS };
    expect(sessionCeilingAction(atCap, SESSION_ABSOLUTE_CAP_SECONDS, 3).action).toBe('close');
    // An extension never pushes past the cap.
    const nearCap = { ...s, deadlineSeconds: SESSION_ABSOLUTE_CAP_SECONDS - 100 };
    const r = sessionCeilingAction(nearCap, SESSION_ABSOLUTE_CAP_SECONDS - 100, 3);
    expect(r.action).toBe('extend');
    expect(r.state.deadlineSeconds).toBe(SESSION_ABSOLUTE_CAP_SECONDS);
  });
});

describe('prompt hook — the sales layer teaches the end signal (item 1a)', () => {
  it('the sales layer carries the adopted hook verbatim in substance', () => {
    expect(HOMEPAGE_SALES_LAYER).toContain('[[END_CONVERSATION]]');
    expect(HOMEPAGE_SALES_LAYER).toContain('end_conversation tool');
    expect(HOMEPAGE_SALES_LAYER).toContain('never say the token');
    expect(HOMEPAGE_SALES_LAYER).toContain('never for a pause, a transfer or a persona hand-off');
  });
});

describe('proxy wiring — item 1 (tool + backstop + reason)', () => {
  it('declares end_conversation for homepage + simulation sessions', () => {
    expect(proxy).toContain("name:'end_conversation'");
    expect(proxy).toContain("config.homepageSales === true || config.simulation === true");
    expect(proxy).toContain('[[END_CONVERSATION]]');
  });

  it('dispatches end_conversation BEFORE the platformFollowup gate', () => {
    const dispatchAt = proxy.indexOf("call.name === 'end_conversation'");
    const gateAt = proxy.indexOf("respond({error:'Action unavailable.'})");
    expect(dispatchAt).toBeGreaterThan(0);
    expect(gateAt).toBeGreaterThan(dispatchAt);
  });

  it('the end_conversation tool is corroborated by the visitor’s own last utterance (2026-11-22 Richard test)', () => {
    // The proxy keeps the last completed caller utterance past the
    // per-turn reset, and the tool only fires on corroboration: an
    // end demand, a farewell, or a farewell already handled.
    expect(proxy).toContain('let lastCompletedCallerUtterance = ');
    expect(proxy).toContain('lastCompletedCallerUtterance = completedUtterance');
    expect(proxy).toContain('const endCorroborated = farewellHandled || detectFarewell(lastCompletedCallerUtterance) || detectEndIntent(lastCompletedCallerUtterance);');
    expect(proxy).toContain("event: 'end_conversation_refused'");
    expect(proxy).toContain('The visitor has not asked to end this conversation');
    // The refusal sits between the availability gate and the trigger.
    const gateAt = proxy.indexOf('const endCorroborated');
    const triggerAt = proxy.indexOf("triggerRequestedEnd('tool', 12000)");
    expect(gateAt).toBeGreaterThan(0);
    expect(triggerAt).toBeGreaterThan(gateAt);
  });

  it('records visitor_requested on the requested-end path', () => {
    expect(proxy).toContain("endReason = 'visitor_requested'");
    expect(proxy).toContain('requested_end_path=');
    expect(proxy).toContain("triggerRequestedEnd('tool', 12000)");
  });

  it('the backstop keys on completed utterances and stands down behind a farewell', () => {
    expect(proxy).toContain('detectEndIntent(completedUtterance)');
    expect(proxy).toContain("triggerRequestedEnd('backstop', 12000, true)");
    expect(proxy).toContain("triggerRequestedEnd('backstop_model_closed', FAREWELL_END_DELAY_MS)");
  });

  it('a pending requested end stands the pacing tick and the gate injections down', () => {
    expect(proxy).toContain('if (visitorRequestedEnd) return');
    expect(proxy).toContain('if (gateDecision.inject && !visitorRequestedEnd)');
    expect(proxy).toContain('if (decision.inject && !visitorRequestedEnd)');
    expect(proxy).toContain("if (preArm.inject === 'end-ask-prearm' && !visitorRequestedEnd)");
    // The farewell timer must not overwrite the requested reason.
    expect(proxy).toContain('if (visitorRequestedEnd) return\n      endReason = \'visitor_goodbye\'');
  });
});

describe('proxy + client wiring — item 4 (raw mic activity)', () => {
  it('the proxy keys both clocks to mic_activity', () => {
    const at = proxy.indexOf("msg.type === 'mic_activity'");
    expect(at).toBeGreaterThan(0);
    const block = proxy.slice(at, at + 3000);
    expect(block).toContain('lastCallerSpeech = Date.now()');
    expect(block).toContain('lastRealCallerTurnAt = Date.now()');
    // The rung is NOT reset by activity — only completed turns reset
    // an episode (the ladder's approved semantics are untouched).
    expect(block).not.toContain('silenceRung = 0');
  });

  it('the client forwards gate-open activity from both capture loops, throttled', () => {
    expect(client.match(/type: "mic_activity"/g)?.length).toBe(2);
    expect(client).toContain('lastMicActivitySentRef');
    expect(client).toContain('>= 2000');
  });
});

describe('proxy + client wiring — item 8 (ceiling)', () => {
  it('the proxy runs the ceiling machine from the pacing tick', () => {
    expect(proxy).toContain('freshSessionCeilingState(session.max_seconds)');
    expect(proxy).toContain('sessionCeilingAction(ceiling, elapsed, activityAgo)');
    expect(proxy).toContain("type: 'session_warning'");
    expect(proxy).toContain("type: 'session_extended'");
    expect(proxy).toContain("event: 'session_extended'");
  });

  it('the plain timer is only the absolute-cap backstop on ceiling sessions', () => {
    // Re-pinned 2026-12-05: the one-shot timer became the
    // re-armable armSessionTimer (session clock), whose limit is
    // the same expression — the absolute cap on ceiling sessions,
    // the authorized seconds on every other session.
    expect(proxy).toContain('ceilingSession ? Math.max(session.max_seconds, SESSION_ABSOLUTE_CAP_SECONDS) : session.max_seconds');
    expect(proxy).toContain('armSessionTimer()');
  });

  it('the client shows a visible warning and adopts the server deadline', () => {
    expect(client).toContain('case "session_warning"');
    expect(client).toContain('case "session_extended"');
    expect(client).toContain('data-testid="session-limit-warning"');
    expect(client).toContain('setLimitWarning(true)');
    expect(client.match(/deadlineRef\.current = msg\.deadlineEpochMs/g)?.length).toBe(4);
  });
});

test('the silence ladder contents stay Ron\u2019s approved protocol', () => {
  const pacing = read('supabase/functions/_shared/homepage-pacing.ts');
  expect(pacing).toContain('SILENCE_RUNG_SECONDS = [15, 40, 75]');
  expect(pacing).toContain('Are you still there?');
});

describe('session clock — human-leg pause (2026-12-05, Ron\u2019s decision)', () => {
  const T0 = 1_700_000_000_000;

  it('the human leg cap is fifteen minutes', () => {
    expect(HUMAN_LEG_CAP_SECONDS).toBe(900);
  });

  it('with no leg, AI elapsed is wall elapsed', () => {
    const s = freshSessionClockState();
    expect(s.humanSecondsBanked).toBe(0);
    expect(s.legConnectedAtMs).toBe(0);
    expect(aiElapsedSeconds(s, 300, T0 + 300_000)).toBe(300);
    expect(humanLegSeconds(s, T0 + 300_000)).toBe(0);
  });

  it('AI elapsed freezes while a human leg is connected', () => {
    let s = freshSessionClockState();
    // 4 minutes of AI conversation, then the leg connects.
    s = noteHumanLegConnected(s, T0 + 240_000);
    // Ten wall minutes into the leg the AI clock still reads 4:00.
    expect(aiElapsedSeconds(s, 840, T0 + 840_000)).toBe(240);
    expect(humanLegSeconds(s, T0 + 840_000)).toBe(600);
  });

  it('ending the leg banks its seconds and the AI clock resumes where it paused', () => {
    let s = freshSessionClockState();
    s = noteHumanLegConnected(s, T0 + 240_000);
    s = noteHumanLegEnded(s, T0 + 840_000); // a 10-minute human call
    expect(s.humanSecondsBanked).toBe(600);
    expect(s.legConnectedAtMs).toBe(0);
    // Five more AI minutes after the return: 4 + 5 = 9 AI minutes
    // out of 19 wall minutes — the cap judges the 9.
    expect(aiElapsedSeconds(s, 1140, T0 + 1_140_000)).toBe(540);
  });

  it('a full-length leg plus surrounding AI time still respects the combined AI cap math', () => {
    let s = freshSessionClockState();
    s = noteHumanLegConnected(s, T0 + 600_000); // 10 AI minutes in
    s = noteHumanLegEnded(s, T0 + 1_500_000); // the full 15-minute leg
    // 14 AI minutes total (10 before + 4 after) inside 29 wall minutes.
    expect(aiElapsedSeconds(s, 1740, T0 + 1_740_000)).toBe(840);
  });

  it('the leg cap comes due at fifteen connected minutes, once', () => {
    let s = freshSessionClockState();
    s = noteHumanLegConnected(s, T0);
    expect(humanLegCapDue(s, T0 + 899_000)).toBe(false);
    expect(humanLegCapDue(s, T0 + 900_000)).toBe(true);
    // Latched enforcement suppresses a second firing.
    s = { ...s, legCapEnforced: true };
    expect(humanLegCapDue(s, T0 + 960_000)).toBe(false);
    // Ending the leg clears the latch and the leg.
    s = noteHumanLegEnded(s, T0 + 960_000);
    expect(s.legCapEnforced).toBe(false);
    expect(humanLegCapDue(s, T0 + 1_900_000)).toBe(false);
  });

  it('connect is idempotent and end without a leg is a no-op', () => {
    let s = freshSessionClockState();
    expect(noteHumanLegEnded(s, T0)).toBe(s);
    s = noteHumanLegConnected(s, T0 + 1000);
    // A second connect observation must not move the start.
    expect(noteHumanLegConnected(s, T0 + 5000)).toBe(s);
    expect(s.legConnectedAtMs).toBe(T0 + 1000);
  });

  it('clock skew never yields negative AI or human time', () => {
    let s = freshSessionClockState();
    s = noteHumanLegConnected(s, T0 + 5000);
    s = noteHumanLegEnded(s, T0); // ends "before" it began
    expect(s.humanSecondsBanked).toBe(0);
    expect(aiElapsedSeconds(s, 10, T0)).toBe(10);
  });
});

describe('proxy + client wiring — session clock (2026-12-05)', () => {
  const handoffComponent = read('src/components/BrowserVoiceHandoff.tsx');

  it('the proxy runs the handoff clock tick off the persisted handoff row', () => {
    expect(proxy).toContain('freshSessionClockState()');
    expect(proxy).toContain('const handoffClockTick = async () => {');
    expect(proxy).toContain("from('browser_voice_handoffs').select('status,updated_at')");
    expect(proxy).toContain('noteHumanLegConnected(sessionClock, connectedAt)');
    expect(proxy).toContain('noteHumanLegEnded(sessionClock, now)');
    expect(proxy).toContain("event: 'session_clock_paused'");
    expect(proxy).toContain("event: 'session_clock_resumed'");
    expect(proxy).toContain('if (managerTransferAvailable) handoffClockTimer = setInterval(');
  });

  it('the pacing machine stands down while a leg is connected and judges AI elapsed', () => {
    expect(proxy).toContain('if (sessionClock.legConnectedAtMs > 0) return');
    expect(proxy).toContain('const elapsed = aiElapsedNow()');
    expect(proxy).toContain('homepagePacingAction(aiElapsedNow(),');
    expect(proxy).toContain('demoPacingAction(aiElapsedNow(), wrapupSent)');
    // The ceiling resumes after a completed come-back instead of
    // standing down for the rest of the session.
    expect(proxy).toContain('(!managerTransferRequested || handoffReturnHandled)');
    // The leg's end re-anchors the engagement clocks: the visitor
    // was talking to the human, not sitting in silence.
    expect(proxy).toContain('lastRealCallerTurnAt = now');
  });

  it('the session timer is re-armable and pause-aware', () => {
    expect(proxy).toContain('const armSessionTimer = () => {');
    expect(proxy).toContain('sessionClock.legConnectedAtMs + HUMAN_LEG_CAP_SECONDS * 1000 + 5000 - now');
    expect(proxy).toContain('(sessionLimitSeconds() - aiElapsedNow()) * 1000');
  });

  it('the leg cap ends the leg: client first, server force-end behind it', () => {
    expect(proxy).toContain('const startLegCapEnforcement = () => {');
    expect(proxy).toContain("type: 'handoff_time_limit'");
    expect(proxy).toContain("event: 'handoff_leg_cap'");
    expect(proxy).toContain('const endHandoffLegsServerSide = async () => {');
    expect(proxy).toContain("_next: 'completed', _error: 'Call time limit reached'");
    expect(proxy).toContain('now - legCapClientNotifiedAt >= 15000');
  });

  it('a cap-ended leg returns briefly and the session closes behind the return line', () => {
    expect(proxy).toContain('handoffCapReturnInstruction()');
    expect(proxy).toContain('returnCloseArmed = true');
    expect(proxy).toContain('if (returnCloseArmed) {');
    const instruction = handoffCapReturnInstruction();
    expect(instruction).toContain('fifteen-minute limit');
    expect(instruction).toContain('[[END_CONVERSATION]]');
    // The ordinary come-back is untouched by the cap path.
    expect(handoffReturnInstruction('completed', { sales: false })).toContain('Welcome them back warmly');
  });

  it('the client ends the leg on the cap signal through the normal return path', () => {
    expect(client.match(/case "handoff_time_limit"/g)?.length).toBe(2);
    expect(client).toContain('const [handoffEndSignal, setHandoffEndSignal] = useState(0);');
    expect(client.match(/endSignal=\{handoffEndSignal\}/g)?.length).toBe(2);
    expect(handoffComponent).toContain('endSignal?:number');
    expect(handoffComponent).toContain('const lastEndSignal=useRef(endSignal);');
    expect(handoffComponent).toContain("if(endSignal>0&&active){void request('cancel',token)");
    expect(handoffComponent).toContain("joined.current?'completed':'unavailable'");
  });
});
