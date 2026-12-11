import { webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

// Salesforce connections (2026-12-11): the in-app credential store
// behind the admin Salesforce page. These tests pin: AES-GCM
// encryption + last-4 masking, instance-URL validation, the
// connection test's success/failure shapes, the active-connection
// read, and — last, because the tool layer caches its config — the
// voice tool layer running off a SAVED connection with no env
// credential present. All network is stubbed.

// jsdom does not guarantee WebCrypto subtle; Node's is the same API
// the Deno runtime exposes to the edge functions.
if (!globalThis.crypto?.subtle) {
  (globalThis as Record<string, unknown>).crypto = webcrypto;
}

// jsdom's AbortSignal lacks the static .timeout() the Deno runtime
// (and every modern browser) provides; the shared modules use it for
// fetch deadlines, so shim it for the test environment only.
const abortSignalStatics = AbortSignal as unknown as {
  timeout?: (ms: number) => AbortSignal;
};
if (typeof abortSignalStatics.timeout !== "function") {
  abortSignalStatics.timeout = (ms: number) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  };
}

const envMap: Record<string, string | undefined> = {};
(globalThis as Record<string, unknown>).Deno = {
  env: { get: (k: string) => envMap[k] },
};

import {
  connectionView,
  credentialLast4,
  decryptCredential,
  encryptCredential,
  fetchActiveSalesforceConnection,
  normalizeInstanceUrl,
  testSalesforceConnection,
  validateInstanceUrl,
  type SalesforceConnectionRow,
} from "../../supabase/functions/_shared/salesforce-connections";
import { lookupProduct } from "../../supabase/functions/_shared/salesforce";

const SERVICE_KEY = "test-service-role-key-material-0123456789";
const INSTANCE = "https://saved-org.example.my.salesforce.com";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("credential encryption and masking", () => {
  it("round-trips and never stores the plaintext", async () => {
    envMap.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
    const secret = "3MVG9_super_secret_consumer_secret_value";
    const enc = await encryptCredential(secret);
    expect(enc.ciphertext).not.toContain(secret);
    await expect(decryptCredential(enc.ciphertext, enc.iv)).resolves.toBe(secret);
    expect(credentialLast4(secret)).toBe("alue");
  });

  it("does not decrypt under a different stored key", async () => {
    envMap.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
    const enc = await encryptCredential("some-secret-value");
    envMap.SUPABASE_SERVICE_ROLE_KEY = "a-different-key";
    await expect(decryptCredential(enc.ciphertext, enc.iv)).rejects.toThrow();
    envMap.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
  });
});

describe("instance URL validation", () => {
  it("accepts Salesforce org URLs", () => {
    expect(validateInstanceUrl("https://orgfarm-abc.develop.my.salesforce.com")).toBeNull();
    expect(validateInstanceUrl("https://acme.my.salesforce.com/")).toBeNull();
    expect(validateInstanceUrl("https://acme.lightning.force.com")).toBeNull();
  });
  it("rejects http, foreign hosts and garbage", () => {
    expect(validateInstanceUrl("http://acme.my.salesforce.com")).not.toBeNull();
    expect(validateInstanceUrl("https://example.com")).not.toBeNull();
    expect(validateInstanceUrl("not a url")).not.toBeNull();
    expect(validateInstanceUrl("")).not.toBeNull();
  });
  it("normalizes whitespace and trailing slashes", () => {
    expect(normalizeInstanceUrl(" https://acme.my.salesforce.com// ")).toBe(
      "https://acme.my.salesforce.com",
    );
  });
});

describe("connection test", () => {
  it("reports the org name and API allowance on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("/services/oauth2/token")) {
          return jsonResponse({ access_token: "tok", instance_url: INSTANCE });
        }
        if (u.includes("/query?q=") && u.includes("Organization")) {
          return jsonResponse({
            records: [{ Name: "Acme Demo Org", OrganizationType: "Developer Edition" }],
          });
        }
        if (u.includes("/limits")) {
          return jsonResponse({ ApiRequests: { Max: 15000, Remaining: 14900 } });
        }
        throw new Error(`unexpected fetch ${u}`);
      }),
    );
    const result = await testSalesforceConnection({
      instanceUrl: INSTANCE,
      consumerKey: "key",
      consumerSecret: "secret",
    });
    expect(result.ok).toBe(true);
    expect(result.orgName).toBe("Acme Demo Org");
    expect(result.orgType).toBe("Developer Edition");
    expect(result.apiDailyMax).toBe(15000);
    expect(result.apiRemaining).toBe(14900);
  });

  it("turns a refused sign-in into plain words naming the key", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("/services/oauth2/token")) {
          return jsonResponse(
            { error: "invalid_client_id", error_description: "client identifier invalid" },
            400,
          );
        }
        throw new Error(`unexpected fetch ${u}`);
      }),
    );
    const result = await testSalesforceConnection({
      instanceUrl: INSTANCE,
      consumerKey: "bad-key",
      consumerSecret: "secret",
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Consumer Key");
  });
});

describe("masked view", () => {
  it("never carries ciphertext or full values", async () => {
    envMap.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
    const keyEnc = await encryptCredential("FULLKEY1234");
    const secretEnc = await encryptCredential("FULLSECRET9876");
    const row: SalesforceConnectionRow = {
      id: "row-1",
      label: "Demo",
      instance_url: INSTANCE,
      username: "run-as@example.com",
      key_ciphertext: keyEnc.ciphertext,
      key_iv: keyEnc.iv,
      key_last4: "1234",
      secret_ciphertext: secretEnc.ciphertext,
      secret_iv: secretEnc.iv,
      secret_last4: "9876",
      is_active: true,
      last_test_at: null,
      last_test_ok: null,
      last_test_detail: null,
      created_at: "2026-12-11T00:00:00Z",
      updated_at: "2026-12-11T00:00:00Z",
    };
    const view = connectionView(row);
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain("FULLKEY");
    expect(serialized).not.toContain("FULLSECRET");
    expect(serialized).not.toContain(keyEnc.ciphertext);
    expect(view.keyLast4).toBe("1234");
    expect(view.secretLast4).toBe("9876");
    expect(view.isActive).toBe(true);
  });
});

async function savedRow() {
  const keyEnc = await encryptCredential("saved-consumer-key");
  const secretEnc = await encryptCredential("saved-consumer-secret");
  return {
    instance_url: INSTANCE,
    key_ciphertext: keyEnc.ciphertext,
    key_iv: keyEnc.iv,
    secret_ciphertext: secretEnc.ciphertext,
    secret_iv: secretEnc.iv,
  };
}

describe("active saved connection", () => {
  it("is null when the app has no database env (env fallback territory)", async () => {
    delete envMap.SUPABASE_URL;
    delete envMap.SUPABASE_SERVICE_ROLE_KEY;
    await expect(fetchActiveSalesforceConnection()).resolves.toBeNull();
    envMap.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
  });

  it("resolves and decrypts the active row", async () => {
    envMap.SUPABASE_URL = "https://project.example.supabase.co";
    envMap.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
    const row = await savedRow();
    const fetchMock = vi.fn(async (url: string) => {
      const u = String(url);
      expect(u).toContain("/rest/v1/salesforce_connections");
      expect(u).toContain("is_active=eq.true");
      return jsonResponse([row]);
    });
    vi.stubGlobal("fetch", fetchMock);
    const resolved = await fetchActiveSalesforceConnection();
    expect(resolved?.consumerKey).toBe("saved-consumer-key");
    expect(resolved?.consumerSecret).toBe("saved-consumer-secret");
    expect(resolved?.instanceUrl).toBe(INSTANCE);
  });
});

// Kept last in the file: the tool layer caches the resolved config
// and token at module level, so this runs after every other suite.
describe("voice tool layer on the saved connection", () => {
  it("looks up a product with no env credential set", async () => {
    envMap.SUPABASE_URL = "https://project.example.supabase.co";
    envMap.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
    delete envMap.SF_CONSUMER_KEY;
    delete envMap.SF_CONSUMER_SECRET;
    const row = await savedRow();
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        seen.push(u);
        if (u.includes("/rest/v1/salesforce_connections")) return jsonResponse([row]);
        if (u.includes("/services/oauth2/token")) {
          expect(String(init?.body || "")).toContain("client_id=saved-consumer-key");
          return jsonResponse({ access_token: "tok", instance_url: INSTANCE });
        }
        if (u.includes("/query?q=")) {
          const q = decodeURIComponent(u.split("q=")[1]);
          if (q.includes("FROM Product2")) {
            return jsonResponse({
              records: [{ Id: "p1", Name: "Impeller Kit", ProductCode: "MM-1180", IsActive: true, Description: null }],
            });
          }
          if (q.includes("FROM PricebookEntry")) return jsonResponse({ records: [] });
          return jsonResponse({ records: [] });
        }
        throw new Error(`unexpected fetch ${u}`);
      }),
    );
    const result = await lookupProduct("MM-1180");
    expect(result.found).toBe(true);
    expect(result.name).toBe("Impeller Kit");
    expect(seen.some((u) => u.startsWith(INSTANCE))).toBe(true);
  });
});
