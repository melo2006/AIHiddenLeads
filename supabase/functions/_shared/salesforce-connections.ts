/**
 * Salesforce connections — the in-app, admin-managed credential store
 * for the Salesforce integration (2026-12-11, Ron's order: the
 * connection must live inside our own admin pages — visible, testable,
 * and swappable — not only in server env vars).
 *
 * Storage: public.salesforce_connections (migration
 * 20261211160000_salesforce_connections.sql), service-role only — RLS
 * is on with no policies, so browsers never touch the table; all reads
 * and writes go through the salesforce-connections edge function
 * (admin UI) or server-side readers like the voice proxy (this module).
 *
 * Encryption: the Consumer Key and the Consumer Secret are each stored
 * AES-GCM encrypted (the BYOK lead-finder pattern from
 * _shared/lead-finder.ts), with only their last 4 characters readable
 * for display. The wrapping key is derived by SHA-256 from a
 * domain-separated string built on the project's service-role key —
 * the one high-entropy secret that is identically present in every
 * server runtime that needs it (hosted edge functions and the VPS
 * voice proxy alike) and never reaches a browser. If that key ever
 * rotates, saved connections must be re-entered on the admin page;
 * the tool layer logs the decrypt failure and falls back to the env
 * credential rather than failing silently.
 *
 * This module is import-free on purpose (plain fetch + WebCrypto), so
 * it runs unchanged in Deno, in the VPS proxy bundle, and in vitest.
 */

function envGet(name: string): string | undefined {
  const g = globalThis as {
    Deno?: { env: { get: (k: string) => string | undefined } };
  };
  try {
    return g.Deno?.env.get(name) ?? undefined;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// AES-GCM credential encryption (BYOK pattern)
// ---------------------------------------------------------------------------

const KEK_DOMAIN = 'aihl-salesforce-connections-v1:';

async function wrappingKey(): Promise<CryptoKey> {
  const material = envGet('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!material) {
    throw new Error(
      'Cannot protect Salesforce credentials: the server secret is not configured.',
    );
  }
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(KEK_DOMAIN + material),
  );
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function encryptCredential(
  plaintext: string,
): Promise<{ ciphertext: string; iv: string }> {
  const key = await wrappingKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(plaintext),
    ),
  );
  return { ciphertext: toB64(cipher), iv: toB64(iv) };
}

export async function decryptCredential(
  ciphertext: string,
  iv: string,
): Promise<string> {
  const key = await wrappingKey();
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(iv) },
    key,
    fromB64(ciphertext),
  );
  return new TextDecoder().decode(plain);
}

export function credentialLast4(value: string): string {
  return value.slice(-4);
}

// ---------------------------------------------------------------------------
// Saved-connection records
// ---------------------------------------------------------------------------

export interface SalesforceConnectionRow {
  id: string;
  label: string;
  instance_url: string;
  username: string;
  key_ciphertext: string;
  key_iv: string;
  key_last4: string;
  secret_ciphertext: string;
  secret_iv: string;
  secret_last4: string;
  is_active: boolean;
  last_test_at: string | null;
  last_test_ok: boolean | null;
  last_test_detail: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

/** What the admin page may see: everything except the ciphertext. */
export interface SalesforceConnectionView {
  id: string;
  label: string;
  instanceUrl: string;
  username: string;
  keyLast4: string;
  secretLast4: string;
  isActive: boolean;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  lastTestDetail: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export function connectionView(
  row: SalesforceConnectionRow,
): SalesforceConnectionView {
  return {
    id: row.id,
    label: row.label,
    instanceUrl: row.instance_url,
    username: row.username,
    keyLast4: row.key_last4,
    secretLast4: row.secret_last4,
    isActive: row.is_active,
    lastTestAt: row.last_test_at,
    lastTestOk: row.last_test_ok,
    lastTestDetail: row.last_test_detail,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface ResolvedSalesforceConnection {
  id: string;
  label: string;
  instanceUrl: string;
  username: string;
  consumerKey: string;
  consumerSecret: string;
}

const ROW_COLUMNS =
  'id,label,instance_url,username,key_ciphertext,key_iv,key_last4,secret_ciphertext,secret_iv,secret_last4,is_active,last_test_at,last_test_ok,last_test_detail,created_at,updated_at';

function serviceRestBase(): { url: string; serviceKey: string } | null {
  const url = (envGet('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = envGet('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

/**
 * Reads the ACTIVE saved connection straight from PostgREST and
 * decrypts it. Returns null when there is no saved connection, when
 * the table is not applied yet, or when the server DB env is absent —
 * callers fall back to the env credential. A row that exists but will
 * not decrypt is logged loudly (id + label only, never values) and
 * also returns null, so a key-rotation event degrades to the env
 * fallback instead of breaking the demo mid-conversation.
 */
export async function fetchActiveSalesforceConnection(): Promise<
  ResolvedSalesforceConnection | null
> {
  // TEMP-DIAG (Palmetto fix verification, 2026-12-16): record the
  // exact null-return reason in a global slot the chat function can
  // echo to a server-side test; remove with the diag.
  const diag = (reason: string) => {
    (globalThis as Record<string, unknown>).__sfConnDiag = reason;
  };
  const base = serviceRestBase();
  if (!base) { diag('no-service-env'); return null; }
  let rows: SalesforceConnectionRow[];
  try {
    const res = await fetch(
      `${base.url}/rest/v1/salesforce_connections?select=${ROW_COLUMNS}&is_active=eq.true&limit=1`,
      {
        headers: {
          apikey: base.serviceKey,
          Authorization: 'Bearer ' + base.serviceKey,
        },
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!res.ok) { diag(`rest-status-${res.status}`); return null; }
    rows = (await res.json()) as SalesforceConnectionRow[];
  } catch (e) {
    diag(`rest-threw-${e instanceof Error ? e.name : 'unknown'}`);
    return null;
  }
  const row = rows[0];
  if (!row) { diag('no-active-row'); return null; }
  try {
    const [consumerKey, consumerSecret] = await Promise.all([
      decryptCredential(row.key_ciphertext, row.key_iv),
      decryptCredential(row.secret_ciphertext, row.secret_iv),
    ]);
    return {
      id: row.id,
      label: row.label,
      instanceUrl: row.instance_url.replace(/\/+$/, ''),
      username: row.username,
      consumerKey,
      consumerSecret,
    };
  } catch (e) {
    console.error(
      'salesforce saved connection would not decrypt',
      JSON.stringify({
        id: row.id,
        label: row.label,
        error: e instanceof Error ? e.message : String(e),
      }),
    );
    (globalThis as Record<string, unknown>).__sfConnDiag =
      `decrypt-failed-${e instanceof Error ? e.name : 'unknown'}`;
    return null;
  }
}

// ---------------------------------------------------------------------------
// Connection test — the same handshake the tool layer performs, plus a
// harmless read (the Organization record and the API limits), shaped
// for the admin page's Test button.
// ---------------------------------------------------------------------------

export interface SalesforceTestResult {
  ok: boolean;
  /** Plain-words failure reason when ok is false. */
  error?: string;
  orgName?: string;
  orgType?: string;
  instanceUrl?: string;
  /** Total API calls the org allows per rolling 24 hours. */
  apiDailyMax?: number;
  /** Calls remaining in the current 24-hour window. */
  apiRemaining?: number;
  testedAt: string;
}

const API_VERSION = 'v62.0';

function plainTokenError(error: string, description: string): string {
  if (error === 'invalid_client_id') {
    return 'Salesforce did not recognize that Consumer Key. Copy it again in full from the app\u2019s Consumer Key and Secret page in Salesforce Setup.';
  }
  if (error === 'invalid_client') {
    return 'Salesforce rejected that Consumer Secret for this key. In Salesforce, open the app\u2019s Consumer Key and Secret page, reveal the secret again, and paste it exactly.';
  }
  if (
    /client credentials/i.test(description) ||
    error === 'invalid_grant' ||
    /unsupported/i.test(description)
  ) {
    return 'Salesforce refused the sign-in. In the app\u2019s Policies, make sure \u201cEnable Client Credentials Flow\u201d is on and a Run-As user is set, then try again.';
  }
  if (description) return `Salesforce said: ${description}`;
  return `Salesforce refused the sign-in (${error || 'unknown error'}).`;
}

export async function testSalesforceConnection(input: {
  instanceUrl: string;
  consumerKey: string;
  consumerSecret: string;
}): Promise<SalesforceTestResult> {
  const testedAt = new Date().toISOString();
  const instanceUrl = String(input.instanceUrl || '').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(instanceUrl)) {
    return {
      ok: false,
      testedAt,
      error: 'The org URL must start with https:// — copy it from the address bar while you are signed in to the org.',
    };
  }
  let tokenRes: Response;
  try {
    tokenRes = await fetch(`${instanceUrl}/services/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: input.consumerKey,
        client_secret: input.consumerSecret,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return {
      ok: false,
      testedAt,
      error: 'We could not reach that org URL at all. Check the address is the org\u2019s own URL (it ends in .my.salesforce.com) and try again.',
    };
  }
  const tokenData = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    instance_url?: string;
    error?: string;
    error_description?: string;
  };
  if (!tokenRes.ok || !tokenData.access_token) {
    return {
      ok: false,
      testedAt,
      error: plainTokenError(
        tokenData.error || '',
        tokenData.error_description || '',
      ),
    };
  }
  const base = (tokenData.instance_url || instanceUrl).replace(/\/+$/, '');
  const headers = {
    Authorization: 'Bearer ' + tokenData.access_token,
    'Content-Type': 'application/json',
  };
  const result: SalesforceTestResult = { ok: true, testedAt, instanceUrl: base };
  try {
    const orgRes = await fetch(
      `${base}/services/data/${API_VERSION}/query?q=${encodeURIComponent('SELECT Name, OrganizationType FROM Organization LIMIT 1')}`,
      { headers, signal: AbortSignal.timeout(10000) },
    );
    if (orgRes.ok) {
      const orgData = (await orgRes.json()) as {
        records?: { Name?: string; OrganizationType?: string }[];
      };
      const org = orgData.records?.[0];
      if (org?.Name) result.orgName = org.Name;
      if (org?.OrganizationType) result.orgType = org.OrganizationType;
    }
    const limitsRes = await fetch(
      `${base}/services/data/${API_VERSION}/limits`,
      { headers, signal: AbortSignal.timeout(10000) },
    );
    if (limitsRes.ok) {
      const limits = (await limitsRes.json()) as {
        ApiRequests?: { Max?: number; Remaining?: number };
      };
      if (typeof limits.ApiRequests?.Max === 'number') {
        result.apiDailyMax = limits.ApiRequests.Max;
      }
      if (typeof limits.ApiRequests?.Remaining === 'number') {
        result.apiRemaining = limits.ApiRequests.Remaining;
      }
    }
  } catch {
    // The handshake already proved the credential; a failed read-back
    // only means the org facts could not be fetched this time.
  }
  return result;
}

/** Validates a would-be connection's shape before any network call. */
export function validateInstanceUrl(raw: string): string | null {
  const value = String(raw || '').trim();
  if (!value) return 'Paste the org URL — the address you see in the browser while signed in to Salesforce.';
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return 'That does not look like a web address. Paste the full org URL, starting with https://.';
  }
  if (parsed.protocol !== 'https:') return 'The org URL must start with https://.';
  if (
    !/(^|\.)salesforce\.com$/i.test(parsed.hostname) &&
    !/(^|\.)force\.com$/i.test(parsed.hostname)
  ) {
    return 'That address is not a Salesforce address. The org URL ends in .my.salesforce.com.';
  }
  return null;
}

export function normalizeInstanceUrl(raw: string): string {
  return String(raw || '').trim().replace(/\/+$/, '');
}
