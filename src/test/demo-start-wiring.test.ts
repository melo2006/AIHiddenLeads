import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { HOMEPAGE_SALES_PROMPT } from '../../supabase/functions/_shared/homepage-knowledge';

// Wiring pins for the voice demo start (2026-11-21, homepage-test
// items 9 + 10). The mechanical behavior lives in
// _shared/demo-start.ts (demo-start.test.ts); these pins lock the
// four surfaces that must agree for the feature to exist at all: the
// proxy declares and runs the tool, the client renders its card and
// the entry affordance, and the sales prompt drives the tool instead
// of narrating a build.

const proxy = readFileSync(resolve(__dirname, '../../supabase/functions/gemini-live-proxy/index.ts'), 'utf8');
const conversation = readFileSync(resolve(__dirname, '../components/GeminiConversation.tsx'), 'utf8');
const card = readFileSync(resolve(__dirname, '../components/DemoStartConfirmation.tsx'), 'utf8');

test('proxy declares the demo-start tool only on homepage sales sessions (plus Sara\'s demo-intake segment)', () => {
  expect(proxy).toContain("from '../_shared/demo-start.ts'");
  // Call shape widened 2026-11-23 (new-flow choreography): the gate now
  // also receives config.demoIntake so Sara's offer-chain intake
  // segment — which deliberately does NOT carry homepageSales — can
  // fire the same tool. demoStartApplies' matrix is pinned in
  // new-flow-choreography-2026-11-23.test.ts.
  expect(proxy).toContain('demoStartApplies({ homepageSales: config.homepageSales, demoIntake: config.demoIntake, simulation: config.simulation, preview })');
  expect(proxy).toContain('...(demoStartAvailable ? [DEMO_START_TOOL_DECLARATION] : [])');
});

test('proxy runs the tool through the session-bound pending-action registry', () => {
  expect(proxy).toContain("call.name === 'request_demo_start'");
  expect(proxy).toContain('demoStartCardFromArgs(call.args as Record<string, unknown> | undefined, capturedContact)');
  expect(proxy).toContain('pendingActions.set(call.id,{call:{id:call.id,name:call.name},demo:demoCard})');
  expect(proxy).toContain("action.call.name === 'request_demo_start'");
});

test('proxy confirm handler creates the lead through the existing demo pipeline', () => {
  expect(proxy).toContain("db.rpc('create_demo_lead', args)");
  expect(proxy).toContain('/functions/v1/demo-verification');
  expect(proxy).toContain('disclosureVersion: DEMO_CONSENT_DISCLOSURE_VERSION');
  expect(proxy).toContain('/functions/v1/scan-website');
  expect(proxy).toContain('session.lead_id = started.leadId');
  expect(proxy).toContain('demoStartToolSuccessResponse(started)');
  expect(proxy).toContain('DEMO_START_FALLBACK_TOOL_RESPONSE');
  // No parallel pipeline: the proxy never writes demo_leads directly.
  expect(proxy).not.toContain("from('demo_leads')");
});

test('client renders the demo confirmation card and the persistent entry card', () => {
  expect(conversation).toContain("import DemoStartConfirmation, { type DemoStartValues } from \"./DemoStartConfirmation\"");
  expect(conversation).toContain("pendingAction.action === 'request_demo_start'");
  // The answer now runs through answerDemoStart (Defect A fix,
  // 2026-12-21): the payload carries the client-created lead claim
  // when there is one.
  expect(conversation).toContain('onAnswer={answerDemoStart}');
  expect(conversation).toContain("JSON.stringify({type:'confirm_action',id:action.id,approved,demo:payloadDemo})");
  expect(conversation).toContain('setDemoCard({ demoPath: msg.demoPath');
  expect(conversation).toContain('href={demoCard.demoPath}');
  expect(conversation).toContain('{demoEntryCard}');
});

test('client creates the demo lead at confirm time and the proxy adopts it (Defect A fix, 2026-12-21)', () => {
  // Client side: the same create_demo_lead RPC the intake uses,
  // fired from the confirm handler; the claim rides the confirm
  // payload; the reserved tab is reserved WITH the baked lead.
  expect(conversation).toContain("rpc('create_demo_lead'");
  expect(conversation).toContain('createClientDemoLead');
  expect(conversation).toContain('leadId ? { ...demo, leadId } : demo');
  expect(conversation).toContain('reserveDemoTab(leadId ? { leadId, callerName: demo.name, callerEmail: demo.email } : undefined)');
  // The holding page polls its OWN lead through the public
  // get_demo_lead RPC — no opener relationship involved — and
  // navigates itself at a terminal scan status, with the
  // navigate-anyway fallback so it can never strand.
  expect(conversation).toContain('get_demo_lead');
  expect(conversation).toContain('scan_status==="enriched"');
  expect(conversation).toContain('240000');
  // Rig-proven hardening: the baked target is ABSOLUTE (origin
  // baked in) and retried every poll — a relative path no-ops on
  // an opaque about:blank base, which is the Android strand case.
  expect(conversation).toContain('B.origin');
  expect(conversation).toContain('var target=null');
  expect(conversation).toContain('if(target){go(target);return;}');
  expect(conversation).toContain('VITE_SUPABASE_PUBLISHABLE_KEY');
  // Proxy side: the claim is read from the confirm payload and
  // verified (id + website URL) inside startDemoForVisitor.
  expect(proxy).toContain('submitted.leadId');
  expect(proxy).toContain('verifyAdoptedLead');
  expect(proxy).toContain("select('id, website_url')");
  expect(proxy).toContain('}, card, adoptLeadId)');
});

test('the reserved holding tab can navigate itself to the published demo path (2026-12-21 stuck-tab fix)', () => {
  // The holding page is no longer passive: its inline script takes
  // the demo path from a postMessage or by polling the opener's
  // sessionStorage, so a single missed direct navigation can no
  // longer strand the visitor on the holding text.
  expect(conversation).toContain('ahlPendingDemoPath');
  expect(conversation).toContain('window.opener.sessionStorage');
  expect(conversation).toContain('ahl-demo-path');
  expect(conversation).toContain('DEMO_HOLDING_HTML');
  // Both socket handlers publish the path alongside the direct
  // navigation, and reserving a fresh tab clears any stale path.
  expect(conversation.split('publishDemoPath(msg.demoPath)').length - 1).toBe(2);
  expect(conversation).toContain('sessionStorage.removeItem(DEMO_PATH_HOLD_KEY)');
});

test('the demo card is disclosure-by-continuing: disclosure shown, no consent checkbox', () => {
  expect(card).toContain('DEMO_CONSENT_DISCLOSURE');
  expect(card).not.toContain('type="checkbox"');
  expect(card).not.toContain('confirmedVisitorContact');
  // Persistence: only the explicit buttons answer; dismissal
  // gestures are swallowed so an edit keystroke can never lose it.
  expect(card).toContain('onEscapeKeyDown={(e) => e.preventDefault()}');
  expect(card).toContain('onPointerDownOutside={(e) => e.preventDefault()}');
  // Keyboard-aware: the card tracks visualViewport so it stays
  // above the phone keyboard while the address is corrected.
  expect(card).toContain('window.visualViewport');
  expect(card).toContain('looksLikeDomain(websiteUrl)');
  expect(card).toContain('normalizeDemoUrl(websiteUrl)');
});

test('sales prompt bridge drives the tool and keeps the button as fallback', () => {
  const bridge = HOMEPAGE_SALES_PROMPT.slice(
    HOMEPAGE_SALES_PROMPT.indexOf('DEMO BRIDGE'),
    HOMEPAGE_SALES_PROMPT.indexOf('OPENING AND POSITIONING'),
  );
  expect(bridge).toContain('request_demo_start');
  expect(bridge).toContain('Narrate ONLY what the tool result says');
  expect(bridge).toContain("Try it on your website — free");
});
