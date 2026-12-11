/**
 * Salesforce live lookup for the Meridian Flow Systems demo
 * (2026-12-11, Ron's order ahead of the EMD Serono interview):
 * Aspen, fronting the fictional manufacturer's client demo, answers
 * part and case questions from Ron's REAL Salesforce Developer
 * Edition org — the one seeded with Meridian's accounts, products
 * and cases — instead of from stored knowledge, and can open a real
 * Case in that org when a part is not found.
 *
 * Access is the org's External Client App, OAuth client-credentials
 * flow, server-side only: the consumer key/secret live in the
 * function environment (SF_CONSUMER_KEY / SF_CONSUMER_SECRET, with
 * SF_INSTANCE_URL overridable) and never reach the browser, the
 * prompt, or a tool result. The gate is the lead id: only the
 * Meridian client-demo lead's sessions carry config.salesforceDemo,
 * stamped by gemini-session from the id on the lead row it read —
 * never from anything the client sent (the LEAD_TRANSFER_TARGETS
 * pattern in language-offer.ts).
 *
 * Spoken-answer discipline lives in salesforceDemoInstruction below
 * and in the tool-result shaping here: results carry only the fields
 * the org actually returned, so there is nothing extra for the model
 * to embellish, and the instruction caps her spoken answer at 50
 * words of plain facts.
 */

export const SALESFORCE_DEMO_LEAD_IDS: ReadonlySet<string> = new Set([
  // Meridian Flow Systems client demo (lead created 2026-12-11 via
  // the service-role route, Aspen identity, no demo agent).
  '7b1da97b-afb0-4ebe-b919-353cdac9280d',
]);

export function isSalesforceDemoLead(
  leadId: string | null | undefined,
): boolean {
  return typeof leadId === 'string' && SALESFORCE_DEMO_LEAD_IDS.has(leadId);
}

export class SalesforceNotConfiguredError extends Error {
  constructor() {
    super('Salesforce live lookup is not connected (missing SF_CONSUMER_KEY / SF_CONSUMER_SECRET).');
    this.name = 'SalesforceNotConfiguredError';
  }
}

const DEFAULT_INSTANCE_URL =
  'https://orgfarm-cb278ea20d-36e3-dev-ed.develop.my.salesforce.com';
const API_VERSION = 'v62.0';

interface SfEnv {
  key: string;
  secret: string;
  instanceUrl: string;
}

function sfEnv(): SfEnv {
  const key = Deno.env.get('SF_CONSUMER_KEY') || '';
  const secret = Deno.env.get('SF_CONSUMER_SECRET') || '';
  if (!key || !secret) throw new SalesforceNotConfiguredError();
  const instanceUrl = (Deno.env.get('SF_INSTANCE_URL') || DEFAULT_INSTANCE_URL).replace(/\/+$/, '');
  return { key, secret, instanceUrl };
}

interface CachedToken {
  accessToken: string;
  instanceUrl: string;
  expiresAt: number;
}
let tokenCache: CachedToken | null = null;

async function sfToken(forceRefresh = false): Promise<CachedToken> {
  // Config is validated before the cache is honored, so a deployment
  // without the credential fails as not-configured on EVERY call —
  // never silently rides a token minted under a different config.
  const env = sfEnv();
  if (!forceRefresh && tokenCache && tokenCache.expiresAt > Date.now()) {
    return tokenCache;
  }
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: env.key,
    client_secret: env.secret,
  });
  const res = await fetch(`${env.instanceUrl}/services/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) {
    throw new Error(`Salesforce token request failed (${res.status}).`);
  }
  const data = await res.json() as { access_token?: string; instance_url?: string };
  if (!data.access_token) throw new Error('Salesforce token response carried no access token.');
  tokenCache = {
    accessToken: data.access_token,
    instanceUrl: (data.instance_url || env.instanceUrl).replace(/\/+$/, ''),
    // Client-credentials sessions outlive any single conversation;
    // refresh well inside the org's session timeout.
    expiresAt: Date.now() + 50 * 60 * 1000,
  };
  return tokenCache;
}

async function sfFetch(path: string, init: RequestInit = {}): Promise<Response> {
  let token = await sfToken();
  const call = (t: CachedToken) =>
    fetch(`${t.instanceUrl}${path}`, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${t.accessToken}`,
        'Content-Type': 'application/json',
      },
    });
  let res = await call(token);
  if (res.status === 401) {
    token = await sfToken(true);
    res = await call(token);
  }
  return res;
}

async function sfQuery<T>(soql: string): Promise<T[]> {
  const res = await sfFetch(
    `/services/data/${API_VERSION}/query?q=${encodeURIComponent(soql)}`,
  );
  if (!res.ok) throw new Error(`Salesforce query failed (${res.status}).`);
  const data = await res.json() as { records?: T[] };
  return data.records ?? [];
}

/** SOQL string-literal escaping (defense in depth — every caller
 * also validates its input against a strict shape first). */
function soqlLiteral(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

export interface ProductLookupResult {
  found: boolean;
  code: string;
  name?: string;
  description?: string;
  active?: boolean;
  unitPrice?: number;
}

const PRODUCT_CODE_SHAPE = /^[A-Za-z0-9][A-Za-z0-9-]{1,31}$/;

export async function lookupProduct(rawCode: string): Promise<ProductLookupResult> {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!PRODUCT_CODE_SHAPE.test(code)) {
    return { found: false, code };
  }
  const rows = await sfQuery<{
    Id: string;
    Name: string;
    ProductCode: string;
    Description: string | null;
    IsActive: boolean;
  }>(
    `SELECT Id, Name, ProductCode, Description, IsActive FROM Product2 WHERE ProductCode = ${soqlLiteral(code)} LIMIT 1`,
  );
  const row = rows[0];
  if (!row) return { found: false, code };
  const result: ProductLookupResult = {
    found: true,
    code: row.ProductCode,
    name: row.Name,
    active: row.IsActive,
  };
  if (row.Description) result.description = row.Description;
  // Prices live on the standard price book, not on Product2 — include
  // one only when the org actually carries it; never synthesize one.
  const prices = await sfQuery<{ UnitPrice: number }>(
    `SELECT UnitPrice FROM PricebookEntry WHERE Product2Id = ${soqlLiteral(row.Id)} AND Pricebook2.IsStandard = true LIMIT 1`,
  );
  if (prices[0] && typeof prices[0].UnitPrice === 'number') {
    result.unitPrice = prices[0].UnitPrice;
  }
  return result;
}

export interface CaseLookupResult {
  found: boolean;
  caseNumber: string;
  status?: string;
  priority?: string;
  subject?: string;
  accountName?: string;
  contactName?: string;
}

export function normalizeCaseNumber(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits || digits.length > 10) return '';
  // This org's case numbers are 8 digits, zero-padded (00001026);
  // a visitor who says "case 1026" means that same case.
  return digits.length < 8 ? digits.padStart(8, '0') : digits;
}

export async function lookupCase(rawNumber: string): Promise<CaseLookupResult> {
  const caseNumber = normalizeCaseNumber(rawNumber);
  if (!caseNumber) return { found: false, caseNumber: '' };
  const rows = await sfQuery<{
    CaseNumber: string;
    Status: string;
    Priority: string;
    Subject: string | null;
    Account: { Name?: string } | null;
    Contact: { Name?: string } | null;
  }>(
    `SELECT CaseNumber, Status, Priority, Subject, Account.Name, Contact.Name FROM Case WHERE CaseNumber = ${soqlLiteral(caseNumber)} LIMIT 1`,
  );
  const row = rows[0];
  if (!row) return { found: false, caseNumber };
  const result: CaseLookupResult = {
    found: true,
    caseNumber: row.CaseNumber,
    status: row.Status,
    priority: row.Priority,
  };
  if (row.Subject) result.subject = row.Subject;
  if (row.Account?.Name) result.accountName = row.Account.Name;
  if (row.Contact?.Name) result.contactName = row.Contact.Name;
  return result;
}

interface DemoCaseParties {
  accountId: string;
  contactId: string;
}
let partiesCache: DemoCaseParties | null = null;

async function demoCaseParties(): Promise<DemoCaseParties> {
  if (partiesCache) return partiesCache;
  const accounts = await sfQuery<{ Id: string }>(
    `SELECT Id FROM Account WHERE Name = ${soqlLiteral('SunCoast Marine')} LIMIT 1`,
  );
  if (!accounts[0]) throw new Error('Demo account (SunCoast Marine) not found in the org.');
  const contacts = await sfQuery<{ Id: string }>(
    `SELECT Id FROM Contact WHERE AccountId = ${soqlLiteral(accounts[0].Id)} AND LastName = ${soqlLiteral('SunCoast')} LIMIT 1`,
  );
  partiesCache = {
    accountId: accounts[0].Id,
    contactId: contacts[0]?.Id ?? '',
  };
  return partiesCache;
}

export interface CreateCaseResult {
  created: boolean;
  caseNumber: string;
  accountName: string;
}

/**
 * Opens a REAL case in the demo org for the demo's default customer
 * (SunCoast Marine / Dave SunCoast), exactly as the demo script
 * promises: a part that is not found, or a failure the visitor
 * reports, becomes a case the service team can follow up. The
 * subject is prefixed "TEST — " so every proof/demo case is plainly
 * labeled in the org.
 */
export async function createDemoCase(input: {
  subject: string;
  description?: string;
}): Promise<CreateCaseResult> {
  const subject = String(input.subject || '').trim().slice(0, 200) ||
    'Part lookup follow-up';
  const parties = await demoCaseParties();
  const res = await sfFetch(`/services/data/${API_VERSION}/sobjects/Case`, {
    method: 'POST',
    body: JSON.stringify({
      Subject: `TEST — ${subject}`,
      Description: String(input.description || '').trim().slice(0, 1000) ||
        'Opened by Aspen, the Meridian Flow Systems website assistant, during a live demo conversation.',
      AccountId: parties.accountId,
      ...(parties.contactId ? { ContactId: parties.contactId } : {}),
      Origin: 'Web',
      Status: 'New',
      Priority: 'Medium',
    }),
  });
  if (!res.ok) throw new Error(`Salesforce case create failed (${res.status}).`);
  const data = await res.json() as { id?: string };
  if (!data.id) throw new Error('Salesforce case create returned no record id.');
  const read = await sfFetch(
    `/services/data/${API_VERSION}/sobjects/Case/${data.id}?fields=CaseNumber`,
  );
  if (!read.ok) throw new Error(`Salesforce case read-back failed (${read.status}).`);
  const record = await read.json() as { CaseNumber?: string };
  return {
    created: true,
    caseNumber: record.CaseNumber || '',
    accountName: 'SunCoast Marine',
  };
}

/**
 * The proxy prompt block for a Salesforce-demo session. Empty for
 * every other session, so no other composition changes by a byte.
 */
export function salesforceDemoInstruction(enabled: boolean): string {
  if (!enabled) return '';
  return `\nSALESFORCE LIVE LOOKUP — THIS DEMO ONLY: you are connected LIVE to Meridian Flow Systems' Salesforce system, and it — not your brief — is the source of truth for parts and cases. When the visitor asks about a specific part, call lookup_product with its part code (for example MM-1180) BEFORE answering, and answer only from what it returns. When the visitor asks about a service case, call lookup_case with the case number and report the status, priority and subject it returns. Keep every lookup answer to 50 words or fewer, plain facts only: never invent a part, a price, a stock level, a case status or any other detail the tool did not return. If lookup_product finds nothing, say that part was not found and offer to open a service case so the parts team can follow up; only when the visitor agrees, call create_case with a short subject naming what they need, then give them the new case number from its result. If a tool says the live connection is unavailable, say the live lookup is not connected right now, offer to take their name and callback number for the team instead, and do not guess an answer.`;
}
