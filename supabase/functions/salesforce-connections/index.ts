import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  connectionView,
  credentialLast4,
  decryptCredential,
  encryptCredential,
  normalizeInstanceUrl,
  testSalesforceConnection,
  validateInstanceUrl,
  type SalesforceConnectionRow,
  type SalesforceTestResult,
} from '../_shared/salesforce-connections.ts';

// Salesforce connections — the admin API behind the Salesforce section
// of the admin pages (2026-12-11, Ron's order). Actions:
//   list     — every saved connection, masked (last 4 only). The full
//              key/secret are NEVER returned, on any action.
//   save     — create or update a connection. The effective credential
//              is proven against Salesforce BEFORE anything is stored
//              (the BYOK rule: validated before save); a failed proof
//              saves nothing and returns Salesforce's reason in plain
//              words. On update, a blank key/secret keeps the stored
//              one — changing either requires typing the new value.
//   test     — run the connection test against a saved connection and
//              remember the result on the row.
//   activate — make one connection the active one (the voice proxy's
//              Salesforce tools read the active row).
//   delete   — remove a connection that is not the active one.
//
// Auth: a signed-in platform admin. The RBAC has_permission() RPC is
// the authority (settings: view for list, settings: change for every
// mutation, mirroring voice-agents' rollout semantics); the legacy
// platform-admin row / admin-email allowlist is the fallback while
// RBAC data is absent. The table itself is service-role only.
//
// The function degrades gracefully until the migration runs: a
// missing table answers a clear "not set up yet" error.

const SETUP_MSG =
  'The Salesforce connections table is not applied on the server yet. Ask whoever deploys the site to run the Salesforce connections setup SQL, then reload this page.';
const TABLE = 'salesforce_connections';
const COLUMNS =
  'id,label,instance_url,username,key_ciphertext,key_iv,key_last4,secret_ciphertext,secret_iv,secret_last4,is_active,last_test_at,last_test_ok,last_test_detail,created_at,updated_at';

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === '42P01' ||
    (/salesforce_connections/.test(error.message || '') &&
      /does not exist|not exist|schema cache/.test(error.message || ''));
}

type Db = ReturnType<typeof createClient>;

/** has_permission() with rollout semantics (voice-agents pattern):
 * true/false when RBAC answers; null when the RPC is unavailable. */
async function rbacHas(db: Db, userId: string, action: string): Promise<boolean | null> {
  try {
    const { data, error } = await (db as Db).rpc('has_permission', {
      _user: userId,
      _area: 'settings',
      _action: action,
      _scope_type: 'platform',
      _scope_id: null,
    });
    if (error) return null;
    return data === true;
  } catch {
    return null;
  }
}

async function legacyAdmin(db: Db, userId: string, email: string | undefined): Promise<boolean> {
  try {
    const { data } = await db.from('voice_platform_roles').select('role').eq('user_id', userId).maybeSingle();
    if ((data as { role?: string } | null)?.role === 'admin') return true;
  } catch { /* table may not exist in older states */ }
  try {
    const { data } = await (db as Db).rpc('is_admin_email', { _email: email || '' });
    if (data === true) return true;
  } catch { /* rpc may not exist */ }
  return false;
}

async function canSettings(db: Db, userId: string, email: string | undefined, action: 'view' | 'change'): Promise<boolean> {
  const granted = await rbacHas(db, userId, action);
  if (granted === true) return true;
  if (granted === false) {
    // RBAC answered no — unless the person has no assignments at all
    // (pre-rollout state), in which case the legacy check decides.
    const { count } = await db
      .from('staff_assignments')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);
    if ((count || 0) > 0) return false;
  }
  return legacyAdmin(db, userId, email);
}

function testDetail(result: SalesforceTestResult): Record<string, unknown> {
  const detail: Record<string, unknown> = {};
  if (result.orgName) detail.orgName = result.orgName;
  if (result.orgType) detail.orgType = result.orgType;
  if (result.instanceUrl) detail.instanceUrl = result.instanceUrl;
  if (typeof result.apiDailyMax === 'number') detail.apiDailyMax = result.apiDailyMax;
  if (typeof result.apiRemaining === 'number') detail.apiRemaining = result.apiRemaining;
  if (result.error) detail.error = result.error;
  return detail;
}

Deno.serve(async (req) => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'POST required' }, 405);
  try {
    const db = createClient(
      Deno.env.get('SUPABASE_URL') || '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
    );
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Sign in required' }, 401);
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return json({ error: 'Sign in required' }, 401);

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const action = String(body?.action || '');
    if (!['list', 'save', 'test', 'activate', 'delete'].includes(action)) {
      return json({ error: 'That request was not valid.' }, 400);
    }
    const allowed = await canSettings(
      db,
      user.id,
      user.email,
      action === 'list' ? 'view' : 'change',
    );
    if (!allowed) {
      return json({ error: 'You do not have permission to manage Salesforce connections.' }, 403);
    }

    const loadRows = async (): Promise<SalesforceConnectionRow[]> => {
      const { data, error } = await db
        .from(TABLE)
        .select(COLUMNS)
        .order('created_at', { ascending: true });
      if (error) {
        if (isMissingTable(error)) throw new Error(SETUP_MSG);
        throw error;
      }
      return (data || []) as unknown as SalesforceConnectionRow[];
    };
    const loadRow = async (id: string): Promise<SalesforceConnectionRow | null> => {
      const { data, error } = await db
        .from(TABLE)
        .select(COLUMNS)
        .eq('id', id)
        .maybeSingle();
      if (error) {
        if (isMissingTable(error)) throw new Error(SETUP_MSG);
        throw error;
      }
      return (data as unknown as SalesforceConnectionRow) || null;
    };

    if (action === 'list') {
      const rows = await loadRows();
      return json({ connections: rows.map(connectionView) });
    }

    if (action === 'test') {
      const row = await loadRow(String(body?.id || ''));
      if (!row) return json({ error: 'That connection no longer exists.' }, 404);
      const [consumerKey, consumerSecret] = await Promise.all([
        decryptCredential(row.key_ciphertext, row.key_iv),
        decryptCredential(row.secret_ciphertext, row.secret_iv),
      ]);
      const result = await testSalesforceConnection({
        instanceUrl: row.instance_url,
        consumerKey,
        consumerSecret,
      });
      await db
        .from(TABLE)
        .update({
          last_test_at: result.testedAt,
          last_test_ok: result.ok,
          last_test_detail: testDetail(result),
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      return json({ result, connection: connectionView({ ...row, last_test_at: result.testedAt, last_test_ok: result.ok, last_test_detail: testDetail(result) }) });
    }

    if (action === 'activate') {
      const row = await loadRow(String(body?.id || ''));
      if (!row) return json({ error: 'That connection no longer exists.' }, 404);
      const now = new Date().toISOString();
      const { error: offError } = await db
        .from(TABLE)
        .update({ is_active: false, updated_at: now })
        .eq('is_active', true);
      if (offError) {
        if (isMissingTable(offError)) throw new Error(SETUP_MSG);
        throw offError;
      }
      const { error } = await db
        .from(TABLE)
        .update({ is_active: true, updated_at: now })
        .eq('id', row.id);
      if (error) throw error;
      const rows = await loadRows();
      return json({ connections: rows.map(connectionView) });
    }

    if (action === 'delete') {
      const row = await loadRow(String(body?.id || ''));
      if (!row) return json({ error: 'That connection no longer exists.' }, 404);
      if (row.is_active) {
        return json({
          error: 'That is the active connection. Make a different connection active first, then delete this one.',
        }, 400);
      }
      const { error } = await db.from(TABLE).delete().eq('id', row.id);
      if (error) throw error;
      const rows = await loadRows();
      return json({ connections: rows.map(connectionView) });
    }

    // action === 'save'
    const id = String(body?.id || '');
    const existing = id ? await loadRow(id) : null;
    if (id && !existing) return json({ error: 'That connection no longer exists.' }, 404);
    const label = String(body?.label || '').trim().slice(0, 120);
    if (!label) return json({ error: 'Give the connection a name — for example, whose org it is.' }, 400);
    const urlProblem = validateInstanceUrl(String(body?.instanceUrl || ''));
    if (urlProblem) return json({ error: urlProblem }, 400);
    const instanceUrl = normalizeInstanceUrl(String(body?.instanceUrl || ''));
    const username = String(body?.username || '').trim().slice(0, 200);
    const newKey = String(body?.consumerKey || '').trim();
    const newSecret = String(body?.consumerSecret || '').trim();
    if (!existing && (!newKey || !newSecret)) {
      return json({ error: 'Paste both the Consumer Key and the Consumer Secret from Salesforce.' }, 400);
    }
    let consumerKey = newKey;
    let consumerSecret = newSecret;
    if (existing && (!newKey || !newSecret)) {
      // Blank on edit means "keep what's saved" — for one or both.
      const [storedKey, storedSecret] = await Promise.all([
        decryptCredential(existing.key_ciphertext, existing.key_iv),
        decryptCredential(existing.secret_ciphertext, existing.secret_iv),
      ]);
      if (!newKey) consumerKey = storedKey;
      if (!newSecret) consumerSecret = storedSecret;
    }
    // Prove the effective credential against Salesforce BEFORE saving.
    const proof = await testSalesforceConnection({ instanceUrl, consumerKey, consumerSecret });
    if (!proof.ok) {
      return json({
        error: `Not saved — the test sign-in failed. ${proof.error || 'Salesforce refused the connection.'}`,
      }, 400);
    }
    const [keyEnc, secretEnc] = await Promise.all([
      encryptCredential(consumerKey),
      encryptCredential(consumerSecret),
    ]);
    const now = new Date().toISOString();
    const record = {
      label,
      instance_url: instanceUrl,
      username,
      key_ciphertext: keyEnc.ciphertext,
      key_iv: keyEnc.iv,
      key_last4: credentialLast4(consumerKey),
      secret_ciphertext: secretEnc.ciphertext,
      secret_iv: secretEnc.iv,
      secret_last4: credentialLast4(consumerSecret),
      last_test_at: proof.testedAt,
      last_test_ok: true,
      last_test_detail: testDetail(proof),
      updated_at: now,
    };
    if (existing) {
      const { error } = await db.from(TABLE).update(record).eq('id', existing.id);
      if (error) {
        if (isMissingTable(error)) throw new Error(SETUP_MSG);
        throw error;
      }
      const rows = await loadRows();
      return json({ connections: rows.map(connectionView), savedId: existing.id });
    }
    const rowsBefore = await loadRows();
    const makeActive = body?.activate === true || rowsBefore.length === 0;
    if (makeActive) {
      await db.from(TABLE).update({ is_active: false, updated_at: now }).eq('is_active', true);
    }
    const { data: inserted, error } = await db
      .from(TABLE)
      .insert({ ...record, is_active: makeActive, created_by: user.id })
      .select(COLUMNS)
      .single();
    if (error) {
      if (isMissingTable(error)) throw new Error(SETUP_MSG);
      throw error;
    }
    const rows = await loadRows();
    return json({
      connections: rows.map(connectionView),
      savedId: (inserted as unknown as SalesforceConnectionRow).id,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Something went wrong.';
    if (message === SETUP_MSG) return json({ error: message, setupPending: true }, 503);
    console.error('salesforce-connections failed', message);
    return json({ error: 'Something went wrong on our side. Try again in a moment.' }, 500);
  }
});
