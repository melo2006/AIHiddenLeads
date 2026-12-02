import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ClientPhoneCalls from '@/components/crm/ClientPhoneCalls';

// Client phone-call history (2026-12-02): the History tab's Phone
// Calls section reads through the voice-agents function's callHistory
// action — never call_history directly — and renders the admin row's
// presentation (transfer badge, shared ConversationDetail playback /
// summary / transcript) for the client's own agent only.

const minutesAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();

const baseCall = {
  business_name: 'Pro Car Auto Body Shop',
  caller_email: null,
  call_status: 'completed',
  transfer_requested: false,
  transfer_status: 'not_requested',
  transfer_target_phone: null,
  transfer_error: null,
  next_step: null,
  trigger_source: null,
  ended_at: null,
  metadata: null,
};

const CALLS = [
  {
    ...baseCall,
    id: 'call-retell',
    retell_call_id: 'call_retell123',
    caller_name: 'Maria',
    caller_phone: '+13055550142',
    summary: 'Maria asked about repairing a dented bumper.',
    transcript: 'user: My bumper is dented.\nagent: We can take a look today.',
    recording_url: 'https://example.test/retell-call.mp3',
    duration_seconds: 95,
    started_at: minutesAgo(121),
    created_at: minutesAgo(120),
    transfer_requested: true,
    transfer_status: 'completed',
    transfer_target_phone: '+19545550100',
  },
  {
    ...baseCall,
    id: 'call-gemini',
    retell_call_id: 'gemini_44444444-4444-4444-8444-444444444444',
    caller_name: 'James',
    caller_phone: '+13055550199',
    summary: 'James booked an estimate for Friday.',
    transcript: 'assistant: Thanks for calling.\ncaller: I need an estimate.',
    recording_url: null,
    duration_seconds: 140,
    started_at: minutesAgo(61),
    created_at: minutesAgo(60),
    metadata: { end_reason: 'user_ended' },
  },
];

const state = vi.hoisted(() => ({ calls: [] as unknown[], fail: false }));

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(async (name: string, opts?: { body?: Record<string, unknown> }) => {
    if (name === 'voice-agents' && opts?.body?.action === 'callHistory') {
      if (state.fail) return { data: null, error: new Error('Access denied') };
      return { data: { calls: state.calls }, error: null };
    }
    return { data: null, error: null };
  }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: mocks.invoke } },
}));

const callHistoryInvocations = () => mocks.invoke.mock.calls.filter(
  ([name, opts]) => name === 'voice-agents' && (opts?.body as Record<string, unknown>)?.action === 'callHistory',
);

beforeEach(() => {
  mocks.invoke.mockClear();
  state.calls = CALLS;
  state.fail = false;
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('unexpected fetch'); }));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ClientPhoneCalls — client phone-call history section', () => {
  it('loads through the callHistory action for the given agent and renders the rows', async () => {
    render(<ClientPhoneCalls agentId="agent-1" />);
    expect(await screen.findByText('Maria')).toBeTruthy();
    expect(screen.getByText('James')).toBeTruthy();
    expect(screen.getByText('2 calls · 1 transfer attempted')).toBeTruthy();
    // Transfer status presented the admin way: a badge on the row.
    expect(screen.getByText('completed')).toBeTruthy();
    const invocations = callHistoryInvocations();
    expect(invocations).toHaveLength(1);
    expect((invocations[0][1]?.body as Record<string, unknown>)?.agentId).toBe('agent-1');
  });

  it('expands a recorded call into playback, AI summary and transcript', async () => {
    render(<ClientPhoneCalls agentId="agent-1" />);
    const callerLine = await screen.findByText('Maria');
    fireEvent.click(callerLine.closest('button')!);
    expect(await screen.findByRole('button', { name: /Play conversation/ }, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(/Maria asked about repairing a dented bumper/)).toBeTruthy();
    // The dialogue renders in the bubbles and again in the collapsed
    // Technical details fragment view — either copy proves presence.
    expect(screen.getAllByText(/My bumper is dented/).length).toBeGreaterThan(0);
    // Transfer details ride along, as in the admin row.
    expect(screen.getByText(/Target: \+19545550100/)).toBeTruthy();
  });

  it('shows the plain no-recording line for a Gemini call without a recording URL', async () => {
    render(<ClientPhoneCalls agentId="agent-1" />);
    const callerLine = await screen.findByText('James');
    fireEvent.click(callerLine.closest('button')!);
    expect(await screen.findByText('No recording for this session', undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Play conversation/ })).toBeNull();
    expect(screen.getByText(/James booked an estimate for Friday/)).toBeTruthy();
  });

  it('renders a clean empty state when the agent has no phone calls', async () => {
    state.calls = [];
    render(<ClientPhoneCalls agentId="agent-1" />);
    expect(await screen.findByText(/No phone calls for this agent yet/)).toBeTruthy();
    expect(screen.getByText('0 calls · 0 transfers attempted')).toBeTruthy();
  });

  it('surfaces a load failure instead of an empty list', async () => {
    state.fail = true;
    render(<ClientPhoneCalls agentId="agent-1" />);
    expect(await screen.findByText(/Phone calls could not be loaded/)).toBeTruthy();
    expect(screen.queryByText(/No phone calls for this agent yet/)).toBeNull();
  });
});
