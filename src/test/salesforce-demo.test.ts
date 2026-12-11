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
  normalizeCaseNumber,
  SalesforceNotConfiguredError,
  salesforceDemoInstruction,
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

  it("the instruction frames stock honestly (2026-12-11 live-test fix)", () => {
    const block = salesforceDemoInstruction(true);
    // Salesforce holds catalog + cases, never inventory: she must not
    // promise live stock checks, and a stock question is answered by
    // confirming the catalog find, not by sounding disconnected.
    expect(block).toContain("STOCK AND AVAILABILITY");
    expect(block).toContain("stock counts are not tracked in Salesforce");
    expect(block).toContain("Never claim, promise or imply that you check stock levels");
    expect(block).toContain("aren't provided in the system lookup");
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
            }],
          });
        }
        if (q.includes("FROM PricebookEntry")) return jsonResponse({ records: [] });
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

  it("returns the org's real product row for MM-1180", async () => {
    const result = await lookupProduct("mm-1180");
    expect(result.found).toBe(true);
    expect(result.name).toBe("Raw-Water Impeller Kit");
    expect(result.code).toBe("MM-1180");
    // No price book entry in the org response → no price is carried,
    // so none can be spoken.
    expect(result.unitPrice).toBeUndefined();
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

  it("the proxy declares and dispatches the three Salesforce tools behind the stamp", () => {
    expect(proxySrc).toContain("config.salesforceDemo === true");
    for (const name of ["lookup_product", "lookup_case", "create_case"]) {
      expect(proxySrc).toContain(`name:'${name}'`);
      expect(proxySrc).toContain(`call.name === '${name}'`);
    }
    expect(proxySrc).toContain("salesforceDemoInstruction(config.salesforceDemo === true)");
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
