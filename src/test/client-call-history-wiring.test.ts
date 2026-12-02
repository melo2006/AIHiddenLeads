import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Client phone-call history (2026-12-02) — authorization-layer pins
// for the voice-agents callHistory action. Scope isolation lives in
// the function: the handler must run ONLY behind the shared agent
// gate every other client action uses (agent load → organization
// membership → paid-workspace check), and its query must be pinned
// to the authorized agent's metadata stamp, so tenant A can never
// read tenant B's calls. These pins fail if the handler is ever
// moved ahead of the gate or the agent filter is dropped.

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const fnSrc = read('../../supabase/functions/voice-agents/index.ts');
const viewSrc = read('../components/crm/VoiceAgentsView.tsx');
const sectionSrc = read('../components/crm/ClientPhoneCalls.tsx');

const handlerStart = fnSrc.indexOf("body.action==='callHistory'");
const handlerBlock = (() => {
  const next = fnSrc.indexOf("if(body.action===", handlerStart + 10);
  return fnSrc.slice(handlerStart, next > handlerStart ? next : handlerStart + 4000);
})();

describe('voice-agents callHistory — authorization layer', () => {
  it('is a registered action', () => {
    expect(fnSrc).toContain("'callHistory'");
    expect(handlerStart).toBeGreaterThan(-1);
  });

  it('runs only after the shared agent gate (agent load, membership, paid workspace)', () => {
    const agentLoad = fnSrc.indexOf("if(!agent) return json({error:'Agent not found'},404)");
    const membershipGate = fnSrc.indexOf("if(!admin && !membership) return json({error:'Access denied'},403)");
    const workspaceGate = fnSrc.indexOf('Your paid subscription period has ended');
    expect(agentLoad).toBeGreaterThan(-1);
    expect(membershipGate).toBeGreaterThan(agentLoad);
    expect(workspaceGate).toBeGreaterThan(membershipGate);
    // The handler sits behind all three — it can only ever see the
    // already-authorized `agent` row.
    expect(handlerStart).toBeGreaterThan(workspaceGate);
  });

  it('queries call_history pinned to the authorized agent stamp, newest first', () => {
    expect(handlerBlock).toContain("from('call_history')");
    expect(handlerBlock).toContain(".eq('metadata->>agent_id',agent.id)");
    expect(handlerBlock).toContain(".order('created_at',{ascending:false})");
  });

  it('never returns raw session metadata to a tenant surface', () => {
    // Platform usage estimates live in call metadata; the handler
    // projects it down to end_reason only.
    expect(handlerBlock).toContain('metadata:{end_reason:');
    expect(handlerBlock).not.toContain('metadata:r.metadata');
    expect(handlerBlock).not.toMatch(/metadata:\s*meta\b/);
  });

  it('does not touch call_history RLS or add a parallel auth path', () => {
    expect(handlerBlock).not.toContain('customer_workspaces');
    expect(handlerBlock).not.toContain('voice_platform_roles');
  });
});

describe('client History tab wiring', () => {
  it('renders the Phone Calls section inside the History tab', () => {
    expect(viewSrc).toContain("import ClientPhoneCalls from './ClientPhoneCalls';");
    const historyTab = viewSrc.indexOf('value="history"');
    const section = viewSrc.indexOf('<ClientPhoneCalls');
    expect(historyTab).toBeGreaterThan(-1);
    expect(section).toBeGreaterThan(historyTab);
  });

  it('reads through the function action, never call_history directly', () => {
    expect(sectionSrc).toContain("action: 'callHistory'");
    expect(sectionSrc).not.toContain("from('call_history')");
    expect(sectionSrc).toContain('ConversationDetail');
    expect(sectionSrc).toContain('parseTranscriptString');
  });
});
