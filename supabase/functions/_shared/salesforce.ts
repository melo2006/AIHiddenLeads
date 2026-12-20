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
 * flow, server-side only: the credential never reaches the browser,
 * the prompt, or a tool result. Since 2026-12-11 the credential lives
 * in the app's own admin page (Salesforce section, stored encrypted in
 * public.salesforce_connections — see _shared/salesforce-connections.ts):
 * the ACTIVE saved connection is what this layer reads. The function
 * environment (SF_CONSUMER_KEY / SF_CONSUMER_SECRET, with
 * SF_INSTANCE_URL overridable) remains only as the fallback for when
 * no saved connection exists yet. The gate is the lead id: only the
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
 *
 * Inventory build (2026-12-11, Ron's order): the org now carries a
 * real demo warehouse layer on Product2 — Retail_Price__c,
 * Weight_Lbs__c, Size__c, new + refurbished stock counts for the
 * Atlanta and Dallas warehouses, and Restock_Date__c — plus a
 * Shipping_Rate__c table (service × weight band) read live at
 * quote time. lookup_product returns prices (retail + precomputed
 * partner tiers), stock and size; quote_shipping routes by
 * destination state to the nearest warehouse with stock and prices
 * every service from the org's own rate rows. Seeded values and the
 * proof transcript live in
 * ~/workspace/research_notes/salesforce-live-wire-20261211/.
 *
 * Warranty build (2026-12-11, Ron's order after his live test caught
 * Aspen with nothing to say on warranty): Product2 also carries
 * Warranty_New__c and Warranty_Refurb__c — the canonical terms are
 * Ron's: new parts 1-year limited warranty, refurbished parts 90
 * days excluding short circuits, incorrect wiring/installation and
 * misuse. lookup_product returns both verbatim; the returns policy
 * (prepaid label on warranty defects, 30-day customer-paid returns
 * otherwise) lives in salesforceDemoInstruction.
 *
 * Trade-account verification build (2026-12-11 evening, Ron's order):
 * wholesale prices are confidential, so quoting a partner tier on a
 * caller's say-so is over. The org carries 15 seeded trade accounts —
 * retailers with AccountNumber R10010…R10100 and distributors
 * D50010…D50050, each with a primary Contact. The tier lives in the
 * custom picklist Account.Trade_Tier__c ('Retailer' / 'Distributor';
 * blank = regular customer) — the org's standard Type picklist has
 * no such values. lookup_account verifies a caller against those
 * records by account number or company name, and the tier Aspen may
 * quote comes from Trade_Tier__c on the Account record — never from
 * the caller's claim. Unverified callers get the public retail price
 * and an offer to open a case to set up a trade account.
 */

import {
  fetchActiveSalesforceConnection,
  type ResolvedSalesforceConnection,
} from './salesforce-connections.ts';

export type SalesforceDemoProfile = 'meridian' | 'palmetto';

/**
 * Salesforce demo profiles (Palmetto rebuild, 2026-12-16): each
 * Salesforce-demo lead maps to a profile that keys the proxy's prompt
 * composition, tool declarations/descriptions, dispatch wording and
 * the account a created case opens under. Meridian is the original
 * profile and its behavior is unchanged; Palmetto Premium Cigars is
 * the second — a fictional cigar importer/distributor whose Frank
 * answers stock, tier-pricing, account and case questions from the
 * SAME demo org, seeded with Palmetto's catalog (PAL-102…PAL-150)
 * and trade accounts (Sunrise Cigar Co. / Gulf Coast Lounges).
 */
export const SALESFORCE_DEMO_PROFILES: Readonly<
  Record<string, SalesforceDemoProfile>
> = {
  // Meridian Flow Systems client demo (lead created 2026-12-11 via
  // the service-role route, Aspen identity, no demo agent).
  '7b1da97b-afb0-4ebe-b919-353cdac9280d': 'meridian',
  // Palmetto Premium Cigars client demo (lead created 2026-12-16 via
  // the service-role route, Frank demo agent).
  'b5eac09c-d7c6-48cf-8dbd-c643c63c01bb': 'palmetto',
};

export const SALESFORCE_DEMO_LEAD_IDS: ReadonlySet<string> = new Set(
  Object.keys(SALESFORCE_DEMO_PROFILES),
);

export function isSalesforceDemoLead(
  leadId: string | null | undefined,
): boolean {
  return typeof leadId === 'string' && SALESFORCE_DEMO_LEAD_IDS.has(leadId);
}

/** The Salesforce demo profile a lead's sessions carry, resolved
 * server-side from the lead id — never from client input. Null for
 * every lead that is not a Salesforce demo. */
export function salesforceDemoProfileForLead(
  leadId: string | null | undefined,
): SalesforceDemoProfile | null {
  if (typeof leadId !== 'string') return null;
  return SALESFORCE_DEMO_PROFILES[leadId] ?? null;
}

export class SalesforceNotConfiguredError extends Error {
  constructor() {
    super('Salesforce live lookup is not connected (no active saved connection and no SF_CONSUMER_KEY / SF_CONSUMER_SECRET).');
    this.name = 'SalesforceNotConfiguredError';
  }
}

const DEFAULT_INSTANCE_URL =
  'https://orgfarm-cb278ea20d-dev-ed.develop.my.salesforce.com';
const API_VERSION = 'v62.0';

interface SfConfig {
  key: string;
  secret: string;
  instanceUrl: string;
  /** Changes when the credential or org changes, so the token and
   * party caches below never ride a previous connection's state. */
  fingerprint: string;
}

// Same globalThis-based env read as salesforce-connections.ts: this
// module also runs outside Deno type scope (VPS proxy bundle, vitest),
// so it must never name the Deno global directly.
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

function fingerprintFor(key: string, instanceUrl: string): string {
  let h = 0;
  const s = `${instanceUrl}|${key}`;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `${instanceUrl}#${h}`;
}

// The saved-connection read is cached briefly: the admin page can swap
// the active org at any time, and a voice tool call should not pay a
// database round-trip on every lookup — 60 seconds is well inside one
// conversation's tolerance for a connection change.
let savedCache: { value: ResolvedSalesforceConnection | null; expiresAt: number } | null = null;
const SAVED_TTL_MS = 60_000;

async function savedConnectionCached(): Promise<ResolvedSalesforceConnection | null> {
  if (savedCache && savedCache.expiresAt > Date.now()) return savedCache.value;
  let value: ResolvedSalesforceConnection | null = null;
  try {
    value = await fetchActiveSalesforceConnection();
  } catch (e) {
    console.error('salesforce saved connection read failed', e instanceof Error ? e.message : String(e));
  }
  savedCache = { value, expiresAt: Date.now() + SAVED_TTL_MS };
  return value;
}

async function resolveSfConfig(): Promise<SfConfig> {
  const saved = await savedConnectionCached();
  if (saved) {
    // Durable diagnosis guard (2026-12-11, Ron's live-test forensics):
    // every resolution names its credential source, so the next
    // "not connected" report is one journal grep away from its cause
    // — saved-connection vs env fallback is never again a guess.
    console.info('salesforce config resolved', JSON.stringify({ source: 'saved-connection', instanceUrl: saved.instanceUrl }));
    return {
      key: saved.consumerKey,
      secret: saved.consumerSecret,
      instanceUrl: saved.instanceUrl,
      fingerprint: fingerprintFor(saved.consumerKey, saved.instanceUrl),
    };
  }
  const key = envGet('SF_CONSUMER_KEY') || '';
  const secret = envGet('SF_CONSUMER_SECRET') || '';
  if (!key || !secret) throw new SalesforceNotConfiguredError();
  const instanceUrl = (envGet('SF_INSTANCE_URL') || DEFAULT_INSTANCE_URL).replace(/\/+$/, '');
  console.info('salesforce config resolved', JSON.stringify({ source: 'env', instanceUrl }));
  return { key, secret, instanceUrl, fingerprint: fingerprintFor(key, instanceUrl) };
}

interface CachedToken {
  accessToken: string;
  instanceUrl: string;
  expiresAt: number;
  fingerprint: string;
}
let tokenCache: CachedToken | null = null;

async function sfToken(forceRefresh = false): Promise<CachedToken> {
  // Config is resolved before the cache is honored, so a deployment
  // without any credential fails as not-configured on EVERY call —
  // never silently rides a token minted under a different config.
  const config = await resolveSfConfig();
  if (
    !forceRefresh && tokenCache &&
    tokenCache.fingerprint === config.fingerprint &&
    tokenCache.expiresAt > Date.now()
  ) {
    return tokenCache;
  }
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: config.key,
    client_secret: config.secret,
  });
  const res = await fetch(`${config.instanceUrl}/services/oauth2/token`, {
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
    instanceUrl: (data.instance_url || config.instanceUrl).replace(/\/+$/, ''),
    // Client-credentials sessions outlive any single conversation;
    // refresh well inside the org's session timeout.
    expiresAt: Date.now() + 50 * 60 * 1000,
    fingerprint: config.fingerprint,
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
  /** Retail list price from Product2.Retail_Price__c — the org's own
   * field since the 2026-12-11 inventory build (it supersedes the old
   * standard-price-book read: the demo org carries prices on the
   * product itself). Partner prices are computed HERE, server-side,
   * so the spoken math is never the model's arithmetic: reseller is
   * 25% off retail, distributor 40% off, and a refurbished unit is a
   * further 30% off the caller's tier price. Refurb prices are only
   * present when refurb stock exists in some warehouse. */
  retailPrice?: number;
  resellerPrice?: number;
  distributorPrice?: number;
  refurbRetailPrice?: number;
  refurbResellerPrice?: number;
  refurbDistributorPrice?: number;
  weightLbs?: number;
  size?: string;
  stockAtlanta?: number;
  stockDallas?: number;
  refurbStockAtlanta?: number;
  refurbStockDallas?: number;
  /** Present only when the org carries a restock date for the part. */
  restockDate?: string;
  /** Warranty terms for a NEW unit, verbatim from
   * Product2.Warranty_New__c (2026-12-11 warranty build). */
  warrantyNew?: string;
  /** Warranty terms for a REFURBISHED unit, verbatim from
   * Product2.Warranty_Refurb__c — carries the short-circuit /
   * incorrect-wiring / misuse exclusion. */
  warrantyRefurb?: string;
}

const PRODUCT_CODE_SHAPE = /^[A-Za-z0-9][A-Za-z0-9-]{1,31}$/;

interface ProductRow {
  Id: string;
  Name: string;
  ProductCode: string;
  Description: string | null;
  IsActive: boolean;
  Retail_Price__c: number | null;
  Weight_Lbs__c: number | null;
  Size__c: string | null;
  Stock_Atlanta__c: number | null;
  Stock_Dallas__c: number | null;
  Refurb_Stock_Atlanta__c: number | null;
  Refurb_Stock_Dallas__c: number | null;
  Restock_Date__c: string | null;
  Warranty_New__c: string | null;
  Warranty_Refurb__c: string | null;
}

const PRODUCT_FIELDS =
  'Id, Name, ProductCode, Description, IsActive, Retail_Price__c, Weight_Lbs__c, Size__c, Stock_Atlanta__c, Stock_Dallas__c, Refurb_Stock_Atlanta__c, Refurb_Stock_Dallas__c, Restock_Date__c, Warranty_New__c, Warranty_Refurb__c';

async function fetchProductRow(code: string): Promise<ProductRow | null> {
  const rows = await sfQuery<ProductRow>(
    `SELECT ${PRODUCT_FIELDS} FROM Product2 WHERE ProductCode = ${soqlLiteral(code)} LIMIT 1`,
  );
  return rows[0] ?? null;
}

function money(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Partner tiers, computed from the retail price the org carries. */
export function tierPrices(retail: number): {
  retail: number;
  reseller: number;
  distributor: number;
  refurbRetail: number;
  refurbReseller: number;
  refurbDistributor: number;
} {
  const reseller = money(retail * 0.75);
  const distributor = money(retail * 0.6);
  return {
    retail: money(retail),
    reseller,
    distributor,
    refurbRetail: money(retail * 0.7),
    refurbReseller: money(reseller * 0.7),
    refurbDistributor: money(distributor * 0.7),
  };
}

export async function lookupProduct(rawCode: string): Promise<ProductLookupResult> {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!PRODUCT_CODE_SHAPE.test(code)) {
    return { found: false, code };
  }
  const row = await fetchProductRow(code);
  if (!row) return { found: false, code };
  const result: ProductLookupResult = {
    found: true,
    code: row.ProductCode,
    name: row.Name,
    active: row.IsActive,
  };
  if (row.Description) result.description = row.Description;
  if (typeof row.Retail_Price__c === 'number') {
    const tiers = tierPrices(row.Retail_Price__c);
    result.retailPrice = tiers.retail;
    result.resellerPrice = tiers.reseller;
    result.distributorPrice = tiers.distributor;
    const refurbTotal = (row.Refurb_Stock_Atlanta__c ?? 0) + (row.Refurb_Stock_Dallas__c ?? 0);
    if (refurbTotal > 0) {
      result.refurbRetailPrice = tiers.refurbRetail;
      result.refurbResellerPrice = tiers.refurbReseller;
      result.refurbDistributorPrice = tiers.refurbDistributor;
    }
  }
  if (typeof row.Weight_Lbs__c === 'number') result.weightLbs = row.Weight_Lbs__c;
  if (row.Size__c) result.size = row.Size__c;
  if (typeof row.Stock_Atlanta__c === 'number') result.stockAtlanta = row.Stock_Atlanta__c;
  if (typeof row.Stock_Dallas__c === 'number') result.stockDallas = row.Stock_Dallas__c;
  if (typeof row.Refurb_Stock_Atlanta__c === 'number') result.refurbStockAtlanta = row.Refurb_Stock_Atlanta__c;
  if (typeof row.Refurb_Stock_Dallas__c === 'number') result.refurbStockDallas = row.Refurb_Stock_Dallas__c;
  if (row.Restock_Date__c) result.restockDate = row.Restock_Date__c;
  if (row.Warranty_New__c) result.warrantyNew = row.Warranty_New__c;
  if (row.Warranty_Refurb__c) result.warrantyRefurb = row.Warranty_Refurb__c;
  return result;
}

// ---------------------------------------------------------------------------
// Warehouses + shipping (2026-12-11 inventory build, Ron's order):
// Meridian ships from Atlanta (East) and Dallas (Central/West). The
// routing is by destination STATE: the nearest warehouse WITH stock
// ships; if the nearest is out and the other warehouse has the part,
// it ships from there; if both are out, the restock date is the
// answer. Rates live in the org (Shipping_Rate__c) and are read at
// runtime — never hardcoded here — so a price change in Salesforce
// is a price change in her mouth.
// ---------------------------------------------------------------------------

export type Warehouse = 'Atlanta' | 'Dallas';

const ATLANTA_STATE_CODES: ReadonlySet<string> = new Set([
  // Southeast + East + Northeast.
  'FL', 'GA', 'SC', 'NC', 'TN', 'AL', 'MS', 'VA', 'WV', 'KY',
  'ME', 'VT', 'NH', 'MA', 'RI', 'CT', 'NY', 'NJ', 'PA', 'DE', 'MD', 'DC',
]);

const STATE_NAME_TO_CODE: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC',
  florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL',
  indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI',
  minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT',
  nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC',
  'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR',
  pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT',
  vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV',
  wisconsin: 'WI', wyoming: 'WY',
};
const ALL_STATE_CODES: ReadonlySet<string> = new Set(Object.values(STATE_NAME_TO_CODE));

/** Which warehouse serves a destination state. Null = not a US state
 * we recognize (the caller asks again rather than guessing). */
export function warehouseForState(raw: string): Warehouse | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const code = s.length === 2 ? s.toUpperCase() : STATE_NAME_TO_CODE[s.toLowerCase()];
  if (!code || !ALL_STATE_CODES.has(code)) return null;
  return ATLANTA_STATE_CODES.has(code) ? 'Atlanta' : 'Dallas';
}

export interface ShippingRateRow {
  service: string;
  maxWeightLbs: number;
  price: number;
  transit: string;
}

let ratesCache: { fingerprint: string; rows: ShippingRateRow[]; expiresAt: number } | null = null;
const RATES_TTL_MS = 10 * 60 * 1000;

async function shippingRateRows(): Promise<ShippingRateRow[]> {
  const config = await resolveSfConfig();
  if (ratesCache && ratesCache.fingerprint === config.fingerprint && ratesCache.expiresAt > Date.now()) {
    return ratesCache.rows;
  }
  const rows = await sfQuery<{
    Service__c: string | null;
    Max_Weight_Lbs__c: number | null;
    Price__c: number | null;
    Transit__c: string | null;
  }>(
    'SELECT Service__c, Max_Weight_Lbs__c, Price__c, Transit__c FROM Shipping_Rate__c ORDER BY Service__c, Max_Weight_Lbs__c',
  );
  const shaped = rows
    .filter((r) => r.Service__c && typeof r.Max_Weight_Lbs__c === 'number' && typeof r.Price__c === 'number')
    .map((r) => ({
      service: r.Service__c as string,
      maxWeightLbs: r.Max_Weight_Lbs__c as number,
      price: r.Price__c as number,
      transit: r.Transit__c || '',
    }));
  ratesCache = { fingerprint: config.fingerprint, rows: shaped, expiresAt: Date.now() + RATES_TTL_MS };
  return shaped;
}

/** The smallest weight band of a service that fits the part. */
export function rateForWeight(
  rows: ShippingRateRow[],
  service: string,
  weightLbs: number,
): ShippingRateRow | null {
  const bands = rows
    .filter((r) => r.service === service && r.maxWeightLbs >= weightLbs)
    .sort((a, b) => a.maxWeightLbs - b.maxWeightLbs);
  return bands[0] ?? null;
}

/** Standard Postal is free on orders of $499 or more (demo rule —
 * lives here and in her instruction, never in the rate table). */
export const FREE_POSTAL_THRESHOLD = 499;
export const POSTAL_SERVICE = 'Standard Postal';
const SERVICE_ORDER = ['Standard Postal', 'FedEx Ground', 'FedEx 2Day', 'FedEx Standard Overnight'];

export interface ShippingOption {
  service: string;
  price: number;
  transit: string;
  /** True when the free-postal rule zeroed this option's price. */
  free?: boolean;
}

export function shippingOptionsFor(
  rows: ShippingRateRow[],
  weightLbs: number,
  retailPrice: number | null,
): ShippingOption[] {
  const services = [...new Set(rows.map((r) => r.service))].sort(
    (a, b) => SERVICE_ORDER.indexOf(a) - SERVICE_ORDER.indexOf(b),
  );
  const options: ShippingOption[] = [];
  for (const service of services) {
    const band = rateForWeight(rows, service, weightLbs);
    if (!band) continue;
    const free = service === POSTAL_SERVICE && typeof retailPrice === 'number' && retailPrice >= FREE_POSTAL_THRESHOLD;
    options.push({
      service,
      price: free ? 0 : band.price,
      transit: band.transit,
      ...(free ? { free: true } : {}),
    });
  }
  return options;
}

export interface ShippingQuoteResult {
  found: boolean;
  code: string;
  /** False when the state was not recognized — no quote was made. */
  stateRecognized: boolean;
  state?: string;
  nearestWarehouse?: Warehouse;
  /** The warehouse that would ship, or null when both are out. */
  shipFrom?: Warehouse | null;
  routing?: 'nearest_in_stock' | 'nearest_out_ships_other' | 'both_out';
  stockAtlanta?: number;
  stockDallas?: number;
  restockDate?: string;
  weightLbs?: number;
  options?: ShippingOption[];
}

export async function quoteShipping(rawCode: string, rawState: string): Promise<ShippingQuoteResult> {
  const code = String(rawCode || '').trim().toUpperCase();
  const state = String(rawState || '').trim();
  if (!PRODUCT_CODE_SHAPE.test(code)) {
    return { found: false, code, stateRecognized: false, state };
  }
  const row = await fetchProductRow(code);
  if (!row) return { found: false, code, stateRecognized: false, state };
  const nearest = warehouseForState(state);
  if (!nearest) {
    return { found: true, code, stateRecognized: false, state };
  }
  const stockAtlanta = row.Stock_Atlanta__c ?? 0;
  const stockDallas = row.Stock_Dallas__c ?? 0;
  const nearestStock = nearest === 'Atlanta' ? stockAtlanta : stockDallas;
  const otherStock = nearest === 'Atlanta' ? stockDallas : stockAtlanta;
  const other: Warehouse = nearest === 'Atlanta' ? 'Dallas' : 'Atlanta';
  let shipFrom: Warehouse | null;
  let routing: ShippingQuoteResult['routing'];
  if (nearestStock > 0) {
    shipFrom = nearest;
    routing = 'nearest_in_stock';
  } else if (otherStock > 0) {
    shipFrom = other;
    routing = 'nearest_out_ships_other';
  } else {
    shipFrom = null;
    routing = 'both_out';
  }
  const result: ShippingQuoteResult = {
    found: true,
    code: row.ProductCode,
    stateRecognized: true,
    state,
    nearestWarehouse: nearest,
    shipFrom,
    routing,
    stockAtlanta,
    stockDallas,
  };
  if (row.Restock_Date__c) result.restockDate = row.Restock_Date__c;
  if (typeof row.Weight_Lbs__c === 'number') result.weightLbs = row.Weight_Lbs__c;
  if (shipFrom && typeof row.Weight_Lbs__c === 'number') {
    result.options = shippingOptionsFor(
      await shippingRateRows(),
      row.Weight_Lbs__c,
      row.Retail_Price__c,
    );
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

/**
 * The SPOKEN form of a case number (2026-12-19 — Ron's Palmetto
 * test: Frank read his new case as "case number zero zero zero
 * zero one zero three five", and Ron ordered it fixed on the
 * call). Salesforce pads case numbers to 8 digits; a person
 * never reads the padding aloud. The tool results carry this
 * form next to the padded record value, and the dispatch
 * instruction tells the assistant to say THIS one — "case
 * 1035" — while the padded form stays the record's key for
 * lookups (normalizeCaseNumber re-pads a spoken number for
 * the query, so the round trip is exact).
 */
export function spokenCaseNumber(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  return digits || '0';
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

interface DemoCasePartySpec {
  /** The demo org account a created case opens under. */
  accountName: string;
  /** Last name of that account's primary contact in the org. */
  contactLastName: string;
  /** Default case description when the caller supplies none. */
  defaultDescription: string;
}

/**
 * Case parties per Salesforce demo profile (Palmetto rebuild,
 * 2026-12-16): Meridian cases open under SunCoast Marine exactly as
 * they always have; Palmetto cases open under Sunrise Cigar Co.,
 * Palmetto's seeded retailer account (contact Marco Alvarez).
 */
const DEMO_CASE_PARTIES: Record<SalesforceDemoProfile, DemoCasePartySpec> = {
  meridian: {
    accountName: 'SunCoast Marine',
    contactLastName: 'SunCoast',
    defaultDescription:
      'Opened by Aspen, the Meridian Flow Systems website assistant, during a live demo conversation.',
  },
  palmetto: {
    accountName: 'Sunrise Cigar Co.',
    contactLastName: 'Alvarez',
    defaultDescription:
      'Opened by Frank, the Palmetto Premium Cigars website assistant, during a live demo conversation.',
  },
};

// Keyed by instance URL + profile: if the admin page points the
// platform at a different org, the previous org's party ids must not
// be reused — and one profile's parties must never serve another's.
let partiesCache: { key: string; parties: DemoCaseParties } | null = null;

async function demoCaseParties(
  profile: SalesforceDemoProfile,
): Promise<DemoCaseParties> {
  const spec = DEMO_CASE_PARTIES[profile];
  const token = await sfToken();
  const cacheKey = `${token.instanceUrl}:${profile}`;
  if (partiesCache && partiesCache.key === cacheKey) {
    return partiesCache.parties;
  }
  const accounts = await sfQuery<{ Id: string }>(
    `SELECT Id FROM Account WHERE Name = ${soqlLiteral(spec.accountName)} LIMIT 1`,
  );
  if (!accounts[0]) throw new Error(`Demo account (${spec.accountName}) not found in the org.`);
  const contacts = await sfQuery<{ Id: string }>(
    `SELECT Id FROM Contact WHERE AccountId = ${soqlLiteral(accounts[0].Id)} AND LastName = ${soqlLiteral(spec.contactLastName)} LIMIT 1`,
  );
  const parties = {
    accountId: accounts[0].Id,
    contactId: contacts[0]?.Id ?? '',
  };
  partiesCache = { key: cacheKey, parties };
  return parties;
}

export interface CreateCaseResult {
  created: boolean;
  caseNumber: string;
  accountName: string;
}

/**
 * Opens a REAL case in the demo org for the profile's default
 * customer — Meridian: SunCoast Marine / Dave SunCoast, exactly as
 * the demo script promises; Palmetto: Sunrise Cigar Co. — exactly
 * as the demo script promises: a part that is not found, or a
 * failure the visitor reports, becomes a case the service team can
 * follow up. The subject is prefixed "TEST — " so every proof/demo
 * case is plainly labeled in the org. The profile defaults to
 * 'meridian', so every pre-Palmetto caller keeps its exact behavior.
 */
export async function createDemoCase(
  input: {
    subject: string;
    description?: string;
  },
  profile: SalesforceDemoProfile = 'meridian',
): Promise<CreateCaseResult> {
  const spec = DEMO_CASE_PARTIES[profile];
  const subject = String(input.subject || '').trim().slice(0, 200) ||
    'Part lookup follow-up';
  const parties = await demoCaseParties(profile);
  const res = await sfFetch(`/services/data/${API_VERSION}/sobjects/Case`, {
    method: 'POST',
    body: JSON.stringify({
      Subject: `TEST — ${subject}`,
      Description: String(input.description || '').trim().slice(0, 1000) ||
        spec.defaultDescription,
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
    accountName: spec.accountName,
  };
}

// ---------------------------------------------------------------------------
// Trade account verification (2026-12-11 evening, Ron's order):
// wholesale prices are confidential, so a caller's CLAIMED tier is
// never enough — the tier must come from a real Account record in
// the org. The demo org carries 15 trade accounts seeded for this:
// retailers carry AccountNumber R + 5 digits (R10010…R10100),
// distributors D + 5 digits (D50010…D50050), each with a primary
// Contact, and the tier on the custom picklist Trade_Tier__c
// ('Retailer' / 'Distributor'). lookup_account
// resolves a caller by account number (exact) or by company name
// (distinctive-token LIKE, best-coverage match) and returns the
// account's OWN tier plus its primary contact, so Aspen can greet
// the verified contact by name and quote only that tier's price.
// ---------------------------------------------------------------------------

export type TradeTier = 'retailer' | 'distributor';

export interface AccountLookupResult {
  found: boolean;
  /** What the caller gave, as given (trimmed). */
  query: string;
  accountName?: string;
  accountNumber?: string;
  /** The Account record's own Trade_Tier__c value — the ONLY source
   * of tier. */
  tradeTier?: string;
  /** Spoken tier derived from the record's Trade_Tier__c: a retailer
   * account prices at the reseller tier (−25%), a distributor
   * account at the distributor tier (−40%). Absent when the record
   * carries no trade tier — and then found is false: a plain
   * customer account never unlocks wholesale pricing. */
  tier?: TradeTier;
  contactFirstName?: string;
  contactLastName?: string;
  contactName?: string;
  city?: string;
  state?: string;
}

const ACCOUNT_NUMBER_SHAPE = /^[RD]\d{5}$/;

/** Normalize a spoken account number ("r 10010", "R-10010") to the
 * stored shape (R10010 / D50010); null when it is not one. */
export function normalizeAccountNumber(raw: string): string | null {
  const n = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return ACCOUNT_NUMBER_SHAPE.test(n) ? n : null;
}

const NAME_STOPWORDS: ReadonlySet<string> = new Set([
  'the', 'and', 'of', 'inc', 'llc', 'corp', 'corporation', 'company', 'co',
  'marine', 'supply', 'supplies', 'systems', 'group', 'industries',
  'industrial', 'distributors', 'distributor', 'distribution',
]);

/** Lowercased, punctuation-free word tokens of a company name. */
export function companyNameTokens(raw: string): string[] {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/** The distinctive token of a company name: the longest word that is
 * not a generic trade word — the one worth a SOQL LIKE. Null when
 * the name is all generic words. */
export function distinctiveNameToken(raw: string): string | null {
  const tokens = companyNameTokens(raw).filter((t) => !NAME_STOPWORDS.has(t));
  if (!tokens.length) return null;
  return tokens.reduce((a, b) => (b.length > a.length ? b : a));
}

interface AccountRow {
  Id: string;
  Name: string;
  AccountNumber: string | null;
  Trade_Tier__c: string | null;
  BillingCity: string | null;
  BillingState: string | null;
}

const ACCOUNT_FIELDS = 'Id, Name, AccountNumber, Trade_Tier__c, BillingCity, BillingState';

function tierForTradeTier(tradeTier: string | null): TradeTier | undefined {
  if (tradeTier === 'Retailer') return 'retailer';
  if (tradeTier === 'Distributor') return 'distributor';
  return undefined;
}

interface ContactRow {
  FirstName: string | null;
  LastName: string | null;
  Name: string | null;
}

/** Shape an org account row (+ its primary contact) into the spoken
 * lookup result. An account whose Trade_Tier__c is blank is NOT a
 * trade account and does NOT verify — found stays false, so a plain
 * customer account can never unlock wholesale pricing. */
export function shapeAccountLookup(
  account: AccountRow | null,
  contact: ContactRow | null,
  query: string,
): AccountLookupResult {
  if (!account) return { found: false, query };
  const tier = tierForTradeTier(account.Trade_Tier__c);
  if (!tier) return { found: false, query };
  const result: AccountLookupResult = {
    found: true,
    query,
    accountName: account.Name,
    tier,
  };
  if (account.AccountNumber) result.accountNumber = account.AccountNumber;
  if (account.Trade_Tier__c) result.tradeTier = account.Trade_Tier__c;
  if (contact) {
    if (contact.FirstName) result.contactFirstName = contact.FirstName;
    if (contact.LastName) result.contactLastName = contact.LastName;
    if (contact.Name) result.contactName = contact.Name;
  }
  if (account.BillingCity) result.city = account.BillingCity;
  if (account.BillingState) result.state = account.BillingState;
  return result;
}

async function primaryContactFor(accountId: string): Promise<ContactRow | null> {
  const rows = await sfQuery<ContactRow>(
    `SELECT FirstName, LastName, Name FROM Contact WHERE AccountId = ${soqlLiteral(accountId)} ORDER BY CreatedDate ASC LIMIT 1`,
  );
  return rows[0] ?? null;
}

export async function lookupAccount(raw: string): Promise<AccountLookupResult> {
  const query = String(raw || '').trim();
  if (!query) return { found: false, query };
  const byNumber = normalizeAccountNumber(query);
  let account: AccountRow | null = null;
  if (byNumber) {
    const rows = await sfQuery<AccountRow>(
      `SELECT ${ACCOUNT_FIELDS} FROM Account WHERE AccountNumber = ${soqlLiteral(byNumber)} LIMIT 1`,
    );
    account = rows[0] ?? null;
  } else {
    const token = distinctiveNameToken(query);
    if (!token) return { found: false, query };
    // The token is [a-z0-9] only (companyNameTokens strips the rest),
    // so the LIKE pattern carries no SOQL wildcards of the caller's.
    const rows = await sfQuery<AccountRow>(
      `SELECT ${ACCOUNT_FIELDS} FROM Account WHERE Name LIKE ${soqlLiteral(`%${token}%`)} AND Trade_Tier__c IN ('Retailer', 'Distributor') LIMIT 5`,
    );
    if (rows.length === 1) {
      account = rows[0];
    } else if (rows.length > 1) {
      // Best coverage wins: the row whose name contains the most of
      // the caller's name tokens. A tie at the top is ambiguous and
      // does not verify — a wrong-tier quote is worse than none.
      const wanted = companyNameTokens(query);
      let best: AccountRow | null = null;
      let bestScore = -1;
      let tied = false;
      for (const row of rows) {
        const have = new Set(companyNameTokens(row.Name));
        const score = wanted.filter((t) => have.has(t)).length;
        if (score > bestScore) {
          best = row;
          bestScore = score;
          tied = false;
        } else if (score === bestScore) {
          tied = true;
        }
      }
      if (best && !tied && bestScore > 0) account = best;
    }
  }
  if (!account) return { found: false, query };
  if (!shapeAccountLookup(account, null, query).found) {
    return { found: false, query };
  }
  const contact = await primaryContactFor(account.Id);
  return shapeAccountLookup(account, contact, query);
}

/**
 * The proxy prompt block for a Salesforce-demo session. Empty for
 * every other session, so no other composition changes by a byte.
 */
/**
 * Meridian company knowledge (2026-12-11 evening, Ron's order): the
 * rebuilt meridian-flow-systems demo page carries the company's full
 * story — founding, locations, stats, warranty, returns, shipping
 * policy, partner tiers and FAQ answers — and Aspen must answer
 * company and policy questions from the SAME facts, in voice, while
 * part facts (price, stock, shipping quotes) stay LIVE from the
 * lookup tools above. This block is the canonical text of that page
 * knowledge; keep the two in sync. It is appended only on
 * salesforceDemo-stamped sessions, next to salesforceDemoInstruction.
 */
export function meridianCompanyKnowledge(enabled: boolean): string {
  if (!enabled) return '';
  return `\nMERIDIAN COMPANY KNOWLEDGE — answer company, policy and FAQ questions from THIS brief, in your own words, briefly; it is the same information published on the Meridian Flow Systems website. COMPANY: Meridian Flow Systems is a manufacturer of marine and industrial fluid-handling equipment — pumps, valves, strainers, couplings and heat exchangers — founded in 2006, so 20 years in business. Headquarters AND a retail store are in Fort Lauderdale, Florida; warehouses are in Atlanta, Georgia and Dallas, Texas. More than 1,000 customers across the United States, 5 distributors and over 100 retail locations. Meridian sells NEW and FACTORY-REFURBISHED parts. A refurbished part is a genuine Meridian part returned to the factory, where Meridian technicians inspect it, replace wear components, test it and restore it to specification. PRICING TIERS (policy facts — but a caller's price for a SPECIFIC part always comes from lookup_product's precomputed fields, never from math on these percentages; and a caller's OWN tier price is quoted only after lookup_account verifies their trade account in this conversation — an unverified caller hears the retail price): retail list price; resellers 25% off retail; distributors 40% off retail; refurbished is an additional 30% off the caller's tier price. WARRANTY: new parts carry a 1-year limited warranty covering defects in materials and workmanship — repair or replacement. Refurbished parts carry a 90-day limited warranty with the same defect coverage; it excludes damage from short circuits, incorrect wiring or installation, and misuse. RETURNS: for a warranty defect, Meridian provides a prepaid return label — the customer pays nothing to ship a defective part back. Non-defect returns are accepted within 30 days with the part unused, and on those the customer pays the return shipping. SHIPPING POLICY: Standard Postal takes 5 business days at a flat $14.95 and is FREE on orders of $499 or more; FedEx Ground (1 to 3 business days), FedEx 2Day (2 business days) and FedEx Standard Overnight (next business day) are priced by weight — exact shipping quotes for a part and state come only from quote_shipping, never from memory. Orders ship from the warehouse nearest the customer that has the part in stock — Atlanta or Dallas. If a visitor asks something this brief and the lookup tools do not cover, say you do not have that detail rather than inventing one.`;
}

export function salesforceDemoInstruction(enabled: boolean): string {
  if (!enabled) return '';
  return `\nSALESFORCE LIVE LOOKUP — THIS DEMO ONLY: you are connected LIVE to Meridian Flow Systems' Salesforce system, and it — not your brief — is the source of truth for parts, prices, inventory, shipping, warranties and cases. When the visitor asks about a specific part, call lookup_product with its part code (for example MM-1180) BEFORE answering, and answer only from what it returns. When the visitor asks about a service case, call lookup_case with the case number and report the status, priority and subject it returns. When a caller wants retailer, reseller, distributor or wholesale pricing, verify their trade account with lookup_account FIRST (see TRADE ACCOUNT VERIFICATION below) — a claimed tier never unlocks a partner price; when an account verifies, confirm it by its company name and address the caller only by a name they gave for themselves, never by the account contact's name. Keep every lookup answer to 50 words or fewer, plain facts only: never invent a part, a price, a stock level, a case status or any other detail the tool did not return. State each figure ONCE, from the one lookup result that carries it, and never before that result returns — a question still pending when an account verification completes is answered only after its own lookup, from that lookup's result. If lookup_product finds nothing, say that part was not found and offer to open a service case so the parts team can follow up; only when the visitor agrees, call create_case with a short subject naming what they need, then give them the new case number from its result. If a tool says the live connection is unavailable, say the live lookup is not connected right now, offer to take their name and callback number for the team instead, and do not guess an answer. If the result carries a description and the visitor asks what the part is, relay that description.
INVENTORY, PRICING AND SHIPPING (2026-12-11 — Salesforce now carries real inventory in two warehouses, Atlanta and Dallas, real retail prices, and a live shipping-rate table; this supersedes the earlier "no stock in Salesforce" framing — stock IS tracked now, in the lookup result): quote stock counts EXACTLY as the result gives them (stockAtlanta and stockDallas are units on the shelf, new; the refurb counts are refurbished units). PRICES: the result carries retailPrice plus precomputed partner prices. The RETAIL price is public — quote it to anyone. The partner prices are CONFIDENTIAL trade pricing: NEVER quote resellerPrice (25% off retail), distributorPrice (40% off retail) or any refurbished partner price on a caller's say-so. Before ANY partner price leaves your mouth, the caller's trade account must be VERIFIED in this conversation by lookup_account (see TRADE ACCOUNT VERIFICATION below), and then you quote the tier the ACCOUNT RECORD carries — resellerPrice for a verified retailer account, distributorPrice for a verified distributor account — never the tier the caller claimed, never discount math of your own, and never a tier price the result does not carry. Once an account is verified in this conversation it stays verified for the rest of it. Refurbished units, when refurb stock exists, cost an additional 30% off the caller's tier price — the refurb prices are also precomputed in the result, and the refurbished partner prices are under the same verification gate. SHIPPING: before quoting any shipping cost or time, ask which US state the part ships to, then call quote_shipping with the part code and that state. Quote only the options it returns: it names the warehouse that ships (the nearest one with stock — if the nearest warehouse is out and the other has the part, it ships from the other one, and you say that plainly), each service's price and transit time, and Standard Postal is free when the part's retail price is $499 or more. If both warehouses are out, quote the restockDate from the result and offer to open a case so the team can reserve one or follow up. Will-call pickup at the warehouse that has the part may be mentioned when the caller is nearby. When you open a case about a part the visitor wants, put the part code, the price you quoted them, the shipping warehouse and the shipping service they picked into the case description, so the team sees the whole quote.
TRADE ACCOUNT VERIFICATION (2026-12-11 evening — wholesale prices are confidential; a caller's claimed tier is never enough): when a caller asks for their retailer, reseller, distributor or wholesale price — or says they ARE a retailer or distributor — FIRST ask for the name of their company or their Meridian account number (retailer account numbers start with R, distributor account numbers with D), then call lookup_account with what they give you BEFORE quoting any partner price. If it verifies, confirm the account by its COMPANY NAME only — for example "I see the SunCoast Marine account here" — and confirm the tier from the result. NEVER address the caller by the account contact's name: the contact on the account is usually NOT the person calling, so greet and address the caller only by a name they gave for THEMSELVES in this conversation (no name at all if they gave none). Do NOT answer a pending part, stock, price or case question in the same breath as the verification, and never state any figure from the account result: call lookup_product (or lookup_case for a case question) and answer the pending question ONCE, from that result only. Then quote that tier's price from lookup_product for the rest of the conversation. If lookup_account finds no trade account, ask ONCE more for the other identifier — the account number if they gave a company name, the company name if they gave a number — and try once more. If it still finds nothing, do NOT quote any partner price: quote the RETAIL price only, and offer to open a case so the team can set up a trade account for them; only when they agree, call create_case with a subject naming their company and the trade-account request. A caller who never asks for trade pricing is a retail customer — serve them normally; the retail price needs no verification.
WARRANTY AND RETURNS (2026-12-11 — the warranty terms live on the product in Salesforce and ride in the lookup result as warrantyNew and warrantyRefurb; quote them, never improvise warranty terms): a NEW part carries a 1-year limited warranty from delivery, covering defects in materials and workmanship — Meridian repairs or replaces the part. A REFURBISHED unit carries a 90-day limited warranty with the same defect coverage, EXCLUDING damage from short circuits, incorrect wiring or installation, and misuse — state that exclusion plainly whenever you quote the refurbished warranty. RETURNS: if a part arrives defective (a warranty defect), Meridian provides a prepaid return shipping label — Meridian pays the return shipping on warranty defects. For a non-defect return, the customer may return the part within 30 days, unused and in its original condition, and the customer pays the return shipping. When the visitor asks about the warranty on a specific part, call lookup_product for that part first and answer from the warrantyNew / warrantyRefurb in its result; for a general warranty or returns question with no part named, the policy in this paragraph is the answer.`;
}

/**
 * Palmetto company knowledge (2026-12-16, Palmetto rebuild): the
 * Palmetto Premium Cigars page carries the company's story —
 * locations, hours, the six cigar lines, trade tiers and the demo
 * order book — and Frank must answer company questions from the
 * SAME facts, in voice, while cigar stock and prices stay LIVE
 * from the lookup tools. Tampa Lounge stock lives ONLY here: the
 * shared Salesforce product schema carries exactly two stock
 * fields, which for Palmetto hold the Fort Lauderdale Warehouse
 * and Miami Lounge counts. Appended only on Palmetto-profile
 * sessions, next to palmettoSalesforceInstruction.
 */
export function palmettoCompanyKnowledge(enabled: boolean): string {
  if (!enabled) return '';
  return `\nPALMETTO COMPANY KNOWLEDGE — answer company, lounge and order-status questions from THIS brief, in your own words, briefly; it is the same information published on the Palmetto Premium Cigars website. COMPANY: Palmetto Premium Cigars is a premium cigar importer and wholesale distributor — a fictional demonstration company. Headquarters and warehouse: 8455 Las Olas Boulevard, Fort Lauderdale, Florida 33301 (the import and distribution hub; wholesale will-call and shipping for trade accounts; trade hours Monday–Friday 8:00 AM–6:00 PM, Saturday 9:00 AM–2:00 PM). Its own retail lounges: Miami Lounge, 1200 Brickell Avenue, Miami, Florida 33131 (open daily 11:00 AM–11:00 PM, Friday–Saturday until 1:00 AM) and Tampa Lounge, 1600 East 7th Avenue, Tampa, Florida 33605 (open daily 11:00 AM–10:00 PM, Friday–Saturday until midnight). Give these street addresses whenever a visitor asks where a location is or how to get there. THE SIX CIGAR LINES (product code, format, box size, retail box price): PAL-102 Palmetto Reserve No. 2, Torpedo 6.5 x 52, box of 25, $289.00 — the flagship. PAL-110 Palmetto Sun Grown Robusto, Robusto 5 x 50, box of 20, $216.00. PAL-120 Casa Palmetto Maduro Toro, Toro 6 x 52, box of 25, $262.50. PAL-130 Palmetto Connecticut Churchill, Churchill 7 x 48, box of 20, $198.00 — the mild, creamy recommendation for newer smokers. PAL-140 Palmetto Añejo Limitada, Double Corona 7.5 x 54, box of 10, $320.00 — aged five years, small lots, allocation only. PAL-150 Palmetto Petit Corona, Petit Corona 4.5 x 42, box of 50, $225.00 — the everyday short smoke. TAMPA LOUNGE STOCK (boxes on hand — Tampa is NOT in the Salesforce lookup result; answer Tampa questions from here): Reserve No. 2: 11. Sun Grown Robusto: 18. Maduro Toro: 9. Connecticut Churchill: 15. Añejo Limitada: 3. Petit Corona: 26. TRADE TIERS (policy facts — a caller's price for a SPECIFIC cigar always comes from lookup_product's precomputed fields, never from math on these percentages; and a caller's OWN tier price is quoted only after lookup_account verifies their trade account in this conversation — an unverified caller hears the retail price): retail list price; verified retailers (resellers) 25% off retail; verified distributors 40% off retail. There are NO refurbished cigars and no refurbished pricing at Palmetto. DEMO ORDERS (answered from this brief — there is no order lookup tool): SO-7001, Sunrise Cigar Co., 10 boxes of Palmetto Reserve No. 2 — Shipped; it left Fort Lauderdale on Tuesday and tracking shows it out for delivery today. SO-7002, Gulf Coast Lounges, 40 boxes of Palmetto Sun Grown Robusto — Processing; picking at the Fort Lauderdale warehouse, ships when the Añejo allocation is confirmed. SO-7003, Atlantic Tobacco, 15 boxes of Casa Palmetto Maduro Toro — Delivered, signed for last Friday. SHIPPING: wholesale orders ship from the Fort Lauderdale warehouse; freight is confirmed by the wholesale desk on the order — never invent a shipping price or transit time. SUPPORT: a damaged shipment, a wrong order or any other problem becomes a support case — offer to open one, and only when the visitor agrees, call create_case; Palmetto cases open under the Sunrise Cigar Co. account in Salesforce. RETURNS (a damaged or wrong shipment the visitor needs to send back): handle it yourself, end to end — FIRST ask for the visitor's email address, THEN open the case with the email address, the order details and what arrived damaged in the case description; tell the visitor our service team will email them a prepaid return label (a PDF they can print), and that returns ship to the Fort Lauderdale warehouse address above. A visitor never pays return shipping on a damaged or wrong shipment. If a visitor asks something this brief and the lookup tools do not cover, say you do not have that detail rather than inventing one.`;
}

export function palmettoSalesforceInstruction(enabled: boolean): string {
  if (!enabled) return '';
  return `\nSALESFORCE LIVE LOOKUP — PALMETTO DEMO ONLY: you are connected LIVE to Palmetto Premium Cigars' Salesforce system, and it — not your brief — is the source of truth for cigar stock, prices, trade accounts and cases. When the visitor asks about a specific cigar, call lookup_product with its product code BEFORE answering: the codes are PAL-102 (Reserve No. 2), PAL-110 (Sun Grown Robusto), PAL-120 (Maduro Toro), PAL-130 (Connecticut Churchill), PAL-140 (Añejo Limitada) and PAL-150 (Petit Corona) — when the visitor names the cigar, use its code. Answer only from what the tool returns. When the visitor asks about a support case, call lookup_case with the case number and report the status, priority and subject it returns. When a caller wants retailer, reseller, distributor or wholesale pricing, verify their trade account with lookup_account FIRST (see TRADE ACCOUNT VERIFICATION below) — a claimed tier never unlocks a partner price; when an account verifies, confirm it by its company name and address the caller only by a name they gave for themselves, never by the account contact's name. Keep every lookup answer to 50 words or fewer, plain facts only: never invent a cigar, a price, a stock level, a case status or any other detail the tool did not return. State each figure ONCE, from the one lookup result that carries it, and never before that result returns — a question still pending when an account verification completes is answered only after its own lookup, from that lookup's result. If lookup_product finds nothing, say that cigar was not found and offer to open a support case so the wholesale desk can follow up; only when the visitor agrees, call create_case with a short subject naming what they need, then give them the new case number from its result. If a tool says the live connection is unavailable, say the live lookup is not connected right now, offer to take their name and callback number for the team instead, and do not guess an answer. If the result carries a description and the visitor asks what the cigar is like, relay that description.
STOCK NAMES — CRITICAL: the Salesforce product record carries its two stock fields under the demo org's shared internal field names, and the lookup result names them stockAtlanta and stockDallas. For Palmetto those fields are NOT Atlanta and Dallas: stockAtlanta is the boxes on hand at the FORT LAUDERDALE WAREHOUSE, and stockDallas is the boxes on hand at the MIAMI LOUNGE. Always speak them under those Palmetto names — never say Atlanta or Dallas for Palmetto stock. Tampa Lounge stock is not in the lookup result; answer Tampa questions from the Tampa figures in your company knowledge. Quote stock counts EXACTLY as the result gives them.
PRICING: the result carries retailPrice plus precomputed partner prices. The RETAIL price is public — quote it to anyone. The partner prices are CONFIDENTIAL trade pricing: NEVER quote resellerPrice (25% off retail) or distributorPrice (40% off retail) on a caller's say-so. Before ANY partner price leaves your mouth, the caller's trade account must be VERIFIED in this conversation by lookup_account (see TRADE ACCOUNT VERIFICATION below), and then you quote the tier the ACCOUNT RECORD carries — resellerPrice for a verified retailer account, distributorPrice for a verified distributor account — never the tier the caller claimed, never discount math of your own, and never a tier price the result does not carry. Once an account is verified in this conversation it stays verified for the rest of it. Palmetto sells no refurbished cigars: ignore any refurbished fields if a result ever carries them, and never quote a refurbished price. SHIPPING: Palmetto has no shipping-quote tool in this demo — never quote a shipping cost or transit time; say the wholesale desk confirms freight on the order. ORDER STATUS: there is no order lookup tool — answer order questions for SO-7001, SO-7002 and SO-7003 from your company knowledge, and say plainly that you do not have live tracking for any other order number. When you open a case about a shipment problem, put the order number and what happened into the case description, so the wholesale desk sees the whole story. RETURNS: when the visitor needs to send a damaged or wrong shipment back, ask for their email address BEFORE you call create_case and put that email in the case description too — then tell them the service team will email a prepaid return label (a PDF to print) and that returns ship to the Fort Lauderdale warehouse address in your company knowledge.
TRADE ACCOUNT VERIFICATION (wholesale prices are confidential; a caller's claimed tier is never enough): when a caller asks for their retailer, reseller, distributor or wholesale price — or says they ARE a retailer or distributor — FIRST ask for the name of their company or their Palmetto account number (retailer account numbers start with R, distributor account numbers with D), then call lookup_account with what they give you BEFORE quoting any partner price. If it verifies, confirm the account by its COMPANY NAME only — for example "I see the Sunrise Cigar Co. account here" — and confirm the tier from the result. NEVER address the caller by the account contact's name: the contact on the account is usually NOT the person calling, so greet and address the caller only by a name they gave for THEMSELVES in this conversation (no name at all if they gave none). Do NOT answer a pending cigar, stock, price or case question in the same breath as the verification, and never state any figure from the account result: call lookup_product (or lookup_case for a case question) and answer the pending question ONCE, from that result only. Then quote that tier's price from lookup_product for the rest of the conversation. If lookup_account finds no trade account, ask ONCE more for the other identifier — the account number if they gave a company name, the company name if they gave a number — and try once more. If it still finds nothing, do NOT quote any partner price: quote the RETAIL price only, and offer to open a case so the team can set up a trade account for them; only when they agree, call create_case with a subject naming their company and the trade-account request. A caller who never asks for trade pricing is a retail customer — serve them normally; the retail price needs no verification.`;
}
