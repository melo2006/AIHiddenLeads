import { useEffect, useState } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { ChevronDown, ChevronUp, Clock, Mail, Phone, PhoneForwarded, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import ConversationDetail from './ConversationDetail';
import { parseTranscriptString } from '@/lib/conversationDetail';

// Client-facing phone-call history (2026-12-02): the History tab's
// "Phone Calls" section. Rows come from the voice-agents function's
// callHistory action, which authorizes the signed-in caller against
// this agent (organization membership + paid workspace) and returns
// only calls stamped with this agent's id — the browser never queries
// call_history directly, so no other tenant's calls can appear here.
// Presentation mirrors the admin Call History rows (same transfer
// badges, same shared ConversationDetail for playback, AI summary and
// transcript); admin-only extras (recap debug, report exports, the
// Private conversation-record audio join) stay admin-side.

export interface ClientCallRecord {
  id: string;
  retell_call_id: string;
  business_name: string;
  caller_name: string | null;
  caller_email: string | null;
  caller_phone: string | null;
  call_status: string;
  transfer_requested: boolean;
  transfer_status: string;
  transfer_target_phone: string | null;
  transfer_error: string | null;
  summary: string | null;
  next_step: string | null;
  transcript: string | null;
  recording_url: string | null;
  duration_seconds: number | null;
  started_at: string;
  ended_at: string | null;
  created_at: string;
  trigger_source?: string | null;
  metadata: { end_reason?: string | null } | null;
}

const statusColor = (status: string) => {
  switch (status) {
    case 'completed': return 'bg-green-500/20 text-green-400';
    case 'joined': return 'bg-green-500/20 text-green-400';
    case 'failed': return 'bg-destructive/20 text-destructive';
    case 'dialing_caller': case 'dialing_owner': case 'awaiting_owner': return 'bg-amber-500/20 text-amber-400';
    default: return 'bg-muted text-muted-foreground';
  }
};

const formatDuration = (s: number | null) => {
  if (!s) return '—';
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, '0')}`;
};

const formatDate = (d: string) => {
  const date = new Date(d);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

async function fetchCalls(agentId: string): Promise<ClientCallRecord[]> {
  const { data, error } = await supabase.functions.invoke('voice-agents', { body: { action: 'callHistory', agentId } });
  if (error) {
    const detail = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
    throw new Error(typeof detail?.error === 'string' ? detail.error : error.message);
  }
  return (data?.calls || []) as ClientCallRecord[];
}

const CallRow = ({ call }: { call: ClientCallRecord }) => {
  const [expanded, setExpanded] = useState(false);
  const isGemini = call.retell_call_id.startsWith('gemini_');
  return (
    <div className="border border-border rounded-lg bg-card overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/30 transition-colors"
      >
        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 shrink-0">
          {call.transfer_requested ? (
            <PhoneForwarded className="h-4 w-4 text-primary" />
          ) : (
            <Phone className="h-4 w-4 text-primary" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium truncate">{call.caller_name || 'Unknown caller'}</p>
            {isGemini && <Badge variant="outline" className="text-[10px]">Gemini</Badge>}
          </div>
          <p className="text-[11px] text-muted-foreground truncate">
            {call.caller_phone || 'No phone number captured'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {call.transfer_requested && (
            <Badge variant="outline" className={`text-[10px] ${statusColor(call.transfer_status)}`}>
              {call.transfer_status.replace(/_/g, ' ')}
            </Badge>
          )}
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {formatDuration(call.duration_seconds)}
          </div>
          <span className="text-[11px] text-muted-foreground">{formatDate(call.created_at)}</span>
          {expanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        </div>
      </button>
      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-border pt-3">
          <ConversationDetail
            transcript={parseTranscriptString(call.transcript)}
            audioSegments={call.recording_url ? [{ speaker: 'mixed', url: call.recording_url }] : []}
            summary={call.summary}
            durationSeconds={call.duration_seconds}
            endReason={isGemini && call.metadata?.end_reason ? String(call.metadata.end_reason) : undefined}
            expectRecording={!call.recording_url}
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Caller</p>
              <div className="space-y-0.5 text-xs">
                {call.caller_name && <p className="flex items-center gap-1"><User className="h-3 w-3" />{call.caller_name}</p>}
                {call.caller_phone && <p className="flex items-center gap-1"><Phone className="h-3 w-3" />{call.caller_phone}</p>}
                {call.caller_email && <p className="flex items-center gap-1"><Mail className="h-3 w-3" />{call.caller_email}</p>}
                {!call.caller_name && !call.caller_phone && !call.caller_email && <p className="text-muted-foreground">No contact details captured</p>}
              </div>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Call outcome</p>
              <div className="space-y-0.5 text-xs">
                <p>Status: <span className="font-medium">{call.call_status.replace(/_/g, ' ')}</span></p>
                {call.next_step && <p>Next step: {call.next_step}</p>}
              </div>
            </div>
          </div>
          {call.transfer_requested && (
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Transfer Details</p>
              <div className="text-xs space-y-0.5">
                <p>Status: <span className="font-medium">{call.transfer_status.replace(/_/g, ' ')}</span></p>
                {call.transfer_target_phone && <p>Target: {call.transfer_target_phone}</p>}
                {call.transfer_error && <p className="text-destructive">Error: {call.transfer_error}</p>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default function ClientPhoneCalls({ agentId }: { agentId: string }) {
  const [calls, setCalls] = useState<ClientCallRecord[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setCalls(null);
    setError('');
    fetchCalls(agentId)
      .then((rows) => { if (live) setCalls(rows); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : 'Could not load phone calls'); });
    return () => { live = false; };
  }, [agentId]);

  const transferCalls = calls?.filter((c) => c.transfer_requested).length || 0;

  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold">Phone Calls</h3>
        <p className="text-xs text-muted-foreground">
          {calls ? `${calls.length} call${calls.length !== 1 ? 's' : ''} · ${transferCalls} transfer${transferCalls !== 1 ? 's' : ''} attempted` : 'Calls your assistant answered on the phone'}
        </p>
      </div>
      {error ? (
        <p className="py-4 text-xs text-destructive">Phone calls could not be loaded: {error}</p>
      ) : calls === null ? (
        <p className="py-4 text-xs text-muted-foreground">Loading phone calls…</p>
      ) : !calls.length ? (
        <p className="py-4 text-xs text-muted-foreground">No phone calls for this agent yet. When your assistant answers a call on your phone number, it will appear here with its recording, summary and transcript.</p>
      ) : (
        <div className="space-y-2">
          {calls.map((call) => (
            <CallRow key={call.id} call={call} />
          ))}
        </div>
      )}
    </section>
  );
}
