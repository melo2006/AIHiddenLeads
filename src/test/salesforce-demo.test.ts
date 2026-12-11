import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The shared module reads its credential from Deno.env at call time
// (the edge-runtime global); stub it before any call, the same way
// the runtime would provide it.
const envMap: Record<string, string> = {};
(globalThis as Record<string, unknown>).Deno = {
  env: { get: (k: string) => envMap[k] },
};

import {
  createDemoCase,
  isSalesforceDemoLead,
  lookupCase,
  lookupProduct,
  meridianCompanyKnowledge,
  normalizeCaseNumber,
  quoteShipping,
  SalesforceNotConfiguredError,
  salesforceDemoInstruction,
  shippingOptionsFor,
  tierPrices,
  warehouseForState,
  type ShippingRateRow,
} from "../../supabase/functions/_shared/salesforce";

const MERIDIAN_LEAD = "7b1da97b-afb0-4ebe-b919-353cdac9280d";

describe("salesforce demo gate", () => {
  it("stamps only the Meridian lead", () => {
    expect(isSalesforceDemoLead(MERIDIAN_LEAD)).toBe(true);
    // EMD Serono and Pro Car leads are NOT Salesforce demos.
    expect(isSalesforceDemoLead("8e5c4aff-3c98-4a15-bbe8-b6e3fc445c48")).toBe(false);
    expect(isSalesforceDemoLead("488bae46-10ef-48db-85b0-60fa0dd80449")).toBe(false);
    expect(isSalesforceDemoLead(null)).toBe(false);
    expect(isSalesforceDemoLead(undefined)).toBe(false);
    expect(isSalesforceDemoLead("")).toBe(false);
  });

  it("the proxy instruction block exists only when enabled", () => {
    expect(salesforceDemoInstruction(false)).toBe("");
    const block = salesforceDemoInstruction(true);
    expect(block).toContain("lookup_product");
    expect(block).toContain("lookup_case");
    expect(block).toContain("create_case");
    expect(block).toContain("50 words or fewer");
    expect(block).toContain("never invent");
  });

  it("the instruction carries the inventory, pricing and shipping discipline (2026-12-11 inventory build)", () => {
    const block = salesforceDemoInstruction(true);
    // Stock IS tracked now (two warehouses): quote the real counts.
    expect(block).toContain("INVENTORY, PRICING AND SHIPPING");
    expect(block).toContain("stock IS tracked now");
    expect(block).toContain("stockAtlanta");
    expect(block).toContain("stockDallas");
    // Partner tiers: reseller 25% off, distributor 40% off, refurb a
    // further 30% off — always from the precomputed result fields.
    expect(block).toContain("resellerPrice (25% off retail)");
    expect(block).toContain("distributorPrice (40% off retail)");
    expect(block).toContain("additional 30% off");
    // Shipping: state first, then quote_shipping; free postal at $499+.
    expect(block).toContain("quote_shipping");
    expect(block).toContain("Standard Postal is free when the part's retail price is $499 or more");
    expect(block).toContain("restockDate");
    // The superseded PR #193 "no stock" framing must be GONE — it
    // would contradict the live inventory in the same prompt.
    expect(block).not.toContain("stock counts are not tracked in Salesforce");
    expect(block).not.toContain("aren't provided in the system lookup");
    expect(block).not.toContain("does NOT hold inventory");
  });

  it("the company knowledge block carries the rebuilt site's canonical facts (2026-12-11 evening)", () => {
    expect(meridianCompanyKnowledge(false)).toBe("");
    const kb = meridianCompanyKnowledge(true);
    // Story and footprint — must match the public page word for word
    // on the facts: founded 2006, HQ + retail in Fort Lauderdale,
    // warehouses Atlanta + Dallas, 1,000+ / 10 / 100 scale stats
    // (Ron's corrected figures, 2026-12-11 evening).
    expect(kb).toContain("founded in 2006");
    expect(kb).toContain("Fort Lauderdale, Florida");
    expect(kb).toContain("Atlanta, Georgia and Dallas, Texas");
    expect(kb).toContain("1,000 customers");
    expect(kb).toContain("10 regional distributors");
    expect(kb).toContain("100 retail partners");
    expect(kb).not.toContain("30 distributors");
    expect(kb).not.toContain("200 retail partners");
    // Warranty: 1-year new, 90-day refurbished with the exclusions.
    expect(kb).toContain("1-year limited warranty");
    expect(kb).toContain("90-day limited warranty");
    expect(kb).toContain("short circuits, incorrect wiring or installation, and misuse");
    // Returns: prepaid label on defects; 30-day unused, customer-paid
    // shipping on non-defect returns.
    expect(kb).toContain("prepaid return label");
    expect(kb).toContain("within 30 days");
    // Shipping policy: $14.95 postal, free at $499+, exact quotes only
    // from the tool — part prices/stock stay live, never memorized.
    expect(kb).toContain("$14.95");
    expect(kb).toContain("FREE on orders of $499 or more");
    expect(kb).toContain("quote_shipping, never from memory");
    expect(kb).toContain("lookup_product's precomputed fields");
    // No stale geography from the pre-rebuild page may leak back in.
    expect(kb).not.toContain("California");
  });

  it("the instruction carries the warranty and returns discipline (2026-12-11 warranty build)", () => {
    const block = salesforceDemoInstruction(true);
    expect(block).toContain("WARRANTY AND RETURNS");
    // Terms ride in the lookup result from the org's own fields.
    expect(block).toContain("warrantyNew");
    expect(block).toContain("warrantyRefurb");
    // Canonical policy: new = 1 year, refurb = 90 days with the exclusion.
    expect(block).toContain("1-year limited warranty from delivery");
    expect(block).toContain("defects in materials and workmanship");
    expect(block).toContain("90-day limited warranty");
    expect(block).toContain("EXCLUDING damage from short circuits, incorrect wiring or installation, and misuse");
    // Returns: prepaid label on warranty defects; 30-day customer-paid otherwise.
    expect(block).toContain("prepaid return shipping label");
    expect(block).toContain("Meridian pays the return shipping on warranty defects");
    expect(block).toContain("within 30 days, unused and in its original condition");
    expect(block).toContain("the customer pays the return shipping");
  });
});

describe("partner pricing math (server-side, never the model's)", () => {
  it("computes reseller −25%, distributor −40%, refurb a further −30% off the tier", () => {
    const t = tierPrices(189);
    expect(t.retail).toBe(189);
    expect(t.reseller).toBe(141.75);
    expect(t.distributor).toBe(113.4);
    expect(t.refurbRetail).toBe(132.3);
    expect(t.refurbReseller).toBe(99.23);
    expect(t.refurbDistributor).toBe(79.38);
  });
  it("rounds to cents", () => {
    expect(tierPrices(95).distributor).toBe(57);
    expect(tierPrices(96).refurbReseller).toBe(50.4);
  });
});

describe("warehouse routing by destination state", () => {
  it("routes the East/Southeast/Northeast to Atlanta", () => {
    for (const s of ["Florida", "FL", "Georgia", "New York", "Pennsylvania", "Maine", "Kentucky", "Virginia"]) {
      expect(warehouseForState(s)).toBe("Atlanta");
    }
  });
  it("routes Central/West/Midwest to Dallas", () => {
    for (const s of ["California", "CA", "Texas", "Illinois", "Ohio", "Colorado", "Washington", "Missouri"]) {
      expect(warehouseForState(s)).toBe("Dallas");
    }
  });
  it("returns null for anything unrecognized instead of guessing", () => {
    expect(warehouseForState("")).toBeNull();
    expect(warehouseForState("Ontario")).toBeNull();
    expect(warehouseForState("XX")).toBeNull();
  });
});

describe("shipping options from the org's rate rows", () => {
  const rows: ShippingRateRow[] = [
    { service: "Standard Postal", maxWeightLbs: 30, price: 14.95, transit: "5 business days" },
    { service: "FedEx Ground", maxWeightLbs: 2, price: 15, transit: "1-3 business days" },
    { service: "FedEx Ground", maxWeightLbs: 8, price: 20, transit: "1-3 business days" },
    { service: "FedEx Ground", maxWeightLbs: 30, price: 40, transit: "1-3 business days" },
    { service: "FedEx 2Day", maxWeightLbs: 2, price: 35, transit: "2 business days" },
    { service: "FedEx 2Day", maxWeightLbs: 30, price: 150, transit: "2 business days" },
    { service: "FedEx Standard Overnight", maxWeightLbs: 8, price: 130, transit: "Next business day" },
  ];
  it("picks the smallest band that fits the weight", () => {
    const opts = shippingOptionsFor(rows, 1.2, 189);
    expect(opts.find((o) => o.service === "FedEx Ground")?.price).toBe(15);
    expect(opts.find((o) => o.service === "FedEx 2Day")?.price).toBe(35);
  });
  it("a heavier part lands in the heavier band", () => {
    const opts = shippingOptionsFor(rows, 24, 1150);
    expect(opts.find((o) => o.service === "FedEx Ground")?.price).toBe(40);
  });
  it("drops a service with no band big enough", () => {
    const opts = shippingOptionsFor(rows, 24, 1150);
    expect(opts.find((o) => o.service === "FedEx Standard Overnight")).toBeUndefined();
  });
  it("Standard Postal is free at a $499+ retail price, and only then", () => {
    const free = shippingOptionsFor(rows, 7.5, 645).find((o) => o.service === "Standard Postal");
    expect(free?.price).toBe(0);
    expect(free?.free).toBe(true);
    const paid = shippingOptionsFor(rows, 1.2, 189).find((o) => o.service === "Standard Postal");
    expect(paid?.price).toBe(14.95);
    expect(paid?.free).toBeUndefined();
  });
});

describe("case number normalization", () => {
  it("zero-pads a short spoken case number to the org's 8 digits", () => {
    expect(normalizeCaseNumber("1026")).toBe("00001026");
    expect(normalizeCaseNumber("00001026")).toBe("00001026");
    expect(normalizeCaseNumber("case 1029")).toBe("00001029");
  });
  it("rejects garbage", () => {
    expect(normalizeCaseNumber("")).toBe("");
    expect(normalizeCaseNumber("abc")).toBe("");
  });
});

describe("salesforce lookups (mocked org)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    envMap.SF_CONSUMER_KEY = "test-key";
    envMap.SF_CONSUMER_SECRET = "test-secret";
    delete envMap.SF_INSTANCE_URL;
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/services/oauth2/token")) {
        return jsonResponse({
          access_token: "tok",
          instance_url: "https://orgfarm-cb278ea20d-dev-ed.develop.my.salesforce.com",
        });
      }
      if (u.includes("/query?q=")) {
        const q = decodeURIComponent(u.split("q=")[1]);
        if (q.includes("FROM Product2") && q.includes("'MM-1180'")) {
          return jsonResponse({
            records: [{
              Id: "01tXX0000001",
              Name: "Raw-Water Impeller Kit",
              ProductCode: "MM-1180",
              Description: null,
              IsActive: true,
              Retail_Price__c: 189,
              Weight_Lbs__c: 1.2,
              Size__c: "Kit — fits 3.5 in raw-water pumps",
              Stock_Atlanta__c: 8,
              Stock_Dallas__c: 6,
              Refurb_Stock_Atlanta__c: 1,
              Refurb_Stock_Dallas__c: 0,
              Restock_Date__c: null,
              Warranty_New__c: "1-year limited warranty — defects in materials and workmanship; repair or replacement.",
              Warranty_Refurb__c: "90-day limited warranty — defects in materials and workmanship; excludes short circuits, incorrect wiring/installation and misuse.",
            }],
          });
        }
        if (q.includes("FROM Product2") && q.includes("'MM-5090'")) {
          return jsonResponse({
            records: [{
              Id: "01tXX0000002",
              Name: "Seacock Valve 1.5in",
              ProductCode: "MM-5090",
              Description: "Bronze seacock valve, 1.5 inch through-hull fitting.",
              IsActive: true,
              Retail_Price__c: 95,
              Weight_Lbs__c: 2,
              Size__c: "1.5 in NPT",
              Stock_Atlanta__c: 0,
              Stock_Dallas__c: 7,
              Refurb_Stock_Atlanta__c: 0,
              Refurb_Stock_Dallas__c: 1,
              Restock_Date__c: null,
              Warranty_New__c: "1-year limited warranty — defects in materials and workmanship; repair or replacement.",
              Warranty_Refurb__c: "90-day limited warranty — defects in materials and workmanship; excludes short circuits, incorrect wiring/installation and misuse.",
            }],
          });
        }
        if (q.includes("FROM Product2") && q.includes("'MFS-6100'")) {
          return jsonResponse({
            records: [{
              Id: "01tXX0000003",
              Name: "Industrial Transfer Pump 5HP",
              ProductCode: "MFS-6100",
              Description: null,
              IsActive: true,
              Retail_Price__c: 1450,
              Weight_Lbs__c: 28,
              Size__c: "3 in ports",
              Stock_Atlanta__c: 0,
              Stock_Dallas__c: 0,
              Refurb_Stock_Atlanta__c: 0,
              Refurb_Stock_Dallas__c: 0,
              Restock_Date__c: "2026-12-26",
              Warranty_New__c: "1-year limited warranty — defects in materials and workmanship; repair or replacement.",
              Warranty_Refurb__c: "90-day limited warranty — defects in materials and workmanship; excludes short circuits, incorrect wiring/installation and misuse.",
            }],
          });
        }
        if (q.includes("FROM Shipping_Rate__c")) {
          const row = (service: string, max: number, price: number, transit: string) => ({
            Service__c: service, Max_Weight_Lbs__c: max, Price__c: price, Transit__c: transit,
          });
          return jsonResponse({
            records: [
              row("Standard Postal", 30, 14.95, "5 business days"),
              row("FedEx Ground", 2, 15, "1-3 business days"),
              row("FedEx Ground", 8, 20, "1-3 business days"),
              row("FedEx Ground", 30, 40, "1-3 business days"),
              row("FedEx 2Day", 2, 35, "2 business days"),
              row("FedEx 2Day", 8, 60, "2 business days"),
              row("FedEx 2Day", 30, 150, "2 business days"),
              row("FedEx Standard Overnight", 2, 75, "Next business day"),
              row("FedEx Standard Overnight", 8, 130, "Next business day"),
              row("FedEx Standard Overnight", 30, 275, "Next business day"),
            ],
          });
        }
        if (q.includes("FROM Case") && q.includes("'00001026'")) {
          return jsonResponse({
            records: [{
              CaseNumber: "00001026",
              Status: "Working",
              Priority: "High",
              Subject: "Charter boat raw-water pump failure",
              Account: { Name: "SunCoast Marine" },
              Contact: { Name: "Dave SunCoast" },
            }],
          });
        }
        if (q.includes("FROM Account")) return jsonResponse({ records: [{ Id: "001XX0000001" }] });
        if (q.includes("FROM Contact")) return jsonResponse({ records: [{ Id: "003XX0000001" }] });
        return jsonResponse({ records: [] });
      }
      if (u.includes("/sobjects/Case") && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { Subject: string; AccountId: string };
        expect(body.Subject.startsWith("TEST — ")).toBe(true);
        expect(body.AccountId).toBe("001XX0000001");
        return jsonResponse({ id: "500XX0000001", success: true });
      }
      if (u.includes("/sobjects/Case/500XX0000001")) {
        return jsonResponse({ CaseNumber: "00001031" });
      }
      throw new Error(`unexpected fetch ${u}`);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function jsonResponse(body: unknown) {
    return {
      ok: true,
      status: 200,
      json: async () => body,
    } as Response;
  }

  it("returns the org's real product row for MM-1180, with inventory and tier prices", async () => {
    const result = await lookupProduct("mm-1180");
    expect(result.found).toBe(true);
    expect(result.name).toBe("Raw-Water Impeller Kit");
    expect(result.code).toBe("MM-1180");
    // Prices come from the org's Retail_Price__c; the partner tiers
    // are computed server-side from it.
    expect(result.retailPrice).toBe(189);
    expect(result.resellerPrice).toBe(141.75);
    expect(result.distributorPrice).toBe(113.4);
    // Real stock, both warehouses, new and refurbished.
    expect(result.stockAtlanta).toBe(8);
    expect(result.stockDallas).toBe(6);
    expect(result.refurbStockAtlanta).toBe(1);
    expect(result.weightLbs).toBe(1.2);
    // Refurb stock exists (1 in Atlanta) → refurb tier prices ride along.
    expect(result.refurbRetailPrice).toBe(132.3);
    expect(result.refurbDistributorPrice).toBe(79.38);
    expect(result.restockDate).toBeUndefined();
    // Warranty terms ride verbatim from the org's fields (2026-12-11).
    expect(result.warrantyNew).toBe(
      "1-year limited warranty — defects in materials and workmanship; repair or replacement.",
    );
    expect(result.warrantyRefurb).toBe(
      "90-day limited warranty — defects in materials and workmanship; excludes short circuits, incorrect wiring/installation and misuse.",
    );
  });

  it("carries no refurb prices when no refurb stock exists anywhere", async () => {
    const result = await lookupProduct("MFS-6100");
    expect(result.found).toBe(true);
    expect(result.refurbRetailPrice).toBeUndefined();
    expect(result.stockAtlanta).toBe(0);
    expect(result.stockDallas).toBe(0);
    expect(result.restockDate).toBe("2026-12-26");
  });

  it("quotes shipping from the nearest warehouse with stock (California → Dallas)", async () => {
    const quote = await quoteShipping("MM-1180", "California");
    expect(quote.found).toBe(true);
    expect(quote.stateRecognized).toBe(true);
    expect(quote.nearestWarehouse).toBe("Dallas");
    expect(quote.shipFrom).toBe("Dallas");
    expect(quote.routing).toBe("nearest_in_stock");
    // 1.2 lb part → the ≤2 lb band of every FedEx service, postal at list.
    expect(quote.options?.find((o) => o.service === "FedEx Ground")?.price).toBe(15);
    expect(quote.options?.find((o) => o.service === "FedEx 2Day")?.price).toBe(35);
    expect(quote.options?.find((o) => o.service === "FedEx Standard Overnight")?.price).toBe(75);
    expect(quote.options?.find((o) => o.service === "Standard Postal")?.price).toBe(14.95);
  });

  it("ships from the other warehouse when the nearest is out (Florida caller, MM-5090)", async () => {
    const quote = await quoteShipping("MM-5090", "Florida");
    expect(quote.nearestWarehouse).toBe("Atlanta");
    expect(quote.shipFrom).toBe("Dallas");
    expect(quote.routing).toBe("nearest_out_ships_other");
    expect(quote.stockAtlanta).toBe(0);
    expect(quote.stockDallas).toBe(7);
    expect(quote.options?.length).toBeGreaterThan(0);
  });

  it("answers a both-warehouses-out part with the restock date and no rates", async () => {
    const quote = await quoteShipping("MFS-6100", "Texas");
    expect(quote.routing).toBe("both_out");
    expect(quote.shipFrom).toBeNull();
    expect(quote.restockDate).toBe("2026-12-26");
    expect(quote.options).toBeUndefined();
  });

  it("refuses to quote for an unrecognized state instead of guessing", async () => {
    const quote = await quoteShipping("MM-1180", "Ontario");
    expect(quote.found).toBe(true);
    expect(quote.stateRecognized).toBe(false);
    expect(quote.options).toBeUndefined();
  });

  it("reports a nonexistent part as not found", async () => {
    const result = await lookupProduct("ZZ-9999");
    expect(result.found).toBe(false);
    expect(result.code).toBe("ZZ-9999");
  });

  it("rejects a malformed part code without querying", async () => {
    const before = fetchMock.mock.calls.length;
    const result = await lookupProduct("x' OR Name != '");
    expect(result.found).toBe(false);
    expect(fetchMock.mock.calls.length).toBe(before);
  });

  it("returns case 00001026 as Working / High for SunCoast", async () => {
    const result = await lookupCase("1026");
    expect(result.found).toBe(true);
    expect(result.status).toBe("Working");
    expect(result.priority).toBe("High");
    expect(result.accountName).toBe("SunCoast Marine");
  });

  it("creates a real TEST case on the SunCoast account and reads its number back", async () => {
    const result = await createDemoCase({ subject: "Part ZZ-9999 not found" });
    expect(result.created).toBe(true);
    expect(result.caseNumber).toBe("00001031");
    expect(result.accountName).toBe("SunCoast Marine");
  });

  it("fails cleanly (not fabricated) when the credential is absent", async () => {
    delete envMap.SF_CONSUMER_KEY;
    delete envMap.SF_CONSUMER_SECRET;
    await expect(lookupProduct("MM-1180")).rejects.toBeInstanceOf(
      SalesforceNotConfiguredError,
    );
  });
});

describe("session + proxy wiring (source pins)", () => {
  const sessionSrc = readFileSync(
    resolve(process.cwd(), "supabase/functions/gemini-session/index.ts"),
    "utf8",
  );
  const proxySrc = readFileSync(
    resolve(process.cwd(), "supabase/functions/gemini-live-proxy/index.ts"),
    "utf8",
  );

  it("gemini-session stamps salesforceDemo from the server-side lead gate", () => {
    expect(sessionSrc).toContain("isSalesforceDemoLead(b.leadId)");
    expect(sessionSrc).toContain("config.salesforceDemo=true");
  });

  it("the proxy declares and dispatches the four Salesforce tools behind the stamp", () => {
    expect(proxySrc).toContain("config.salesforceDemo === true");
    for (const name of ["lookup_product", "lookup_case", "create_case", "quote_shipping"]) {
      expect(proxySrc).toContain(`name:'${name}'`);
      expect(proxySrc).toContain(`call.name === '${name}'`);
    }
    expect(proxySrc).toContain("salesforceDemoInstruction(config.salesforceDemo === true)");
    expect(proxySrc).toContain("await quoteShipping(code, state)");
    // The lookup_product declaration tells the model warranty terms
    // ride in the result (2026-12-11 warranty build).
    expect(proxySrc).toContain("plus the warranty terms for new and refurbished units");
  });

  it("the diagnosis guards are logged (session stamp + credential source)", () => {
    expect(proxySrc).toContain("salesforce demo session");
    expect(proxySrc).toContain("stamped: config.salesforceDemo === true");
    const sfSrc = readFileSync(
      resolve(process.cwd(), "supabase/functions/_shared/salesforce.ts"),
      "utf8",
    );
    expect(sfSrc).toContain("salesforce config resolved");
    expect(sfSrc).toContain("source: 'saved-connection'");
    expect(sfSrc).toContain("source: 'env'");
  });
});
