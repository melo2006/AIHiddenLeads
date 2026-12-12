// TEMPORARY probe (2026-12-11, Ron-approved): does Simli Compose accept the
// undocumented introAnimation field, and does Aspen wave when the session starts?
// Gated by a throwaway passphrase; DELETE this function right after the probe.
const SIMLI = 'https://api.simli.ai';
const FACE = 'ed8fedd9-6c86-4dc5-bb3a-017c06146efc';
const PASS = 'probe-7f3ka9-wave';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST required' }, 405);
  const apiKey = Deno.env.get('SIMLI_API_KEY');
  if (!apiKey) return json({ error: 'not configured' }, 503);
  const b = await req.json().catch(() => ({})) as Record<string, unknown>;
  if (b.passphrase !== PASS) return json({ error: 'Access denied' }, 403);
  const base = { faceId: FACE, handleSilence: true, maxSessionLength: 300, maxIdleTime: 60 };
  const call = async (cfg: Record<string, unknown>) => {
    const res = await fetch(`${SIMLI}/compose/token`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-simli-api-key': apiKey }, body: JSON.stringify(cfg) });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    return { status: res.status, ok: res.ok, token: typeof data.session_token === 'string' ? data.session_token : null, detail: String(data.detail || '').slice(0, 300), warnings: Array.isArray(data.warnings) ? data.warnings.map(String) : [] };
  };
  const withField = await call({ ...base, introAnimation: 'wave' });
  if (withField.ok && withField.token) return json({ acceptedWithField: true, statusWith: withField.status, warnings: withField.warnings, sessionToken: withField.token });
  const without = await call(base);
  return json({ acceptedWithField: false, statusWith: withField.status, detailWith: withField.detail, statusWithout: without.status, sessionToken: without.token });
});
