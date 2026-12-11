import { supabase } from "@/integrations/supabase/client";

// Client for the salesforce-connections edge function — the admin
// page's only route to the stored Salesforce connections. The full
// Consumer Key / Secret never come back over this wire: every view
// below carries only the masked last-4 form.

export interface SalesforceTestDetail {
  orgName?: string;
  orgType?: string;
  instanceUrl?: string;
  apiDailyMax?: number;
  apiRemaining?: number;
  error?: string;
}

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
  lastTestDetail: SalesforceTestDetail | null;
  createdAt: string;
  updatedAt: string;
}

export interface SalesforceTestResult {
  ok: boolean;
  testedAt: string;
  orgName?: string;
  orgType?: string;
  instanceUrl?: string;
  apiDailyMax?: number;
  apiRemaining?: number;
  error?: string;
}

export interface SalesforceSaveInput {
  id?: string;
  label: string;
  instanceUrl: string;
  username: string;
  consumerKey: string;
  consumerSecret: string;
  activate?: boolean;
}

async function invokeSalesforce<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("salesforce-connections", { body });
  const payload = (data ?? {}) as T & { error?: string };
  if (payload.error) throw new Error(payload.error);
  if (error) {
    // supabase-js parks the function's JSON body on error.context for
    // non-2xx responses — prefer its plain-words message when present.
    try {
      const ctx = (error as { context?: Response }).context;
      const bodyJson = ctx ? ((await ctx.clone().json()) as { error?: string }) : null;
      if (bodyJson?.error) throw new Error(bodyJson.error);
    } catch (e) {
      if (e instanceof Error && e.message && e.message !== error.message) throw e;
    }
    throw new Error(error.message || "Request failed");
  }
  return payload;
}

export const listSalesforceConnections = () =>
  invokeSalesforce<{ connections: SalesforceConnectionView[] }>({ action: "list" });

export const saveSalesforceConnection = (input: SalesforceSaveInput) =>
  invokeSalesforce<{ connections: SalesforceConnectionView[]; savedId: string }>({
    action: "save",
    ...input,
  });

export const testSalesforceConnection = (id: string) =>
  invokeSalesforce<{ result: SalesforceTestResult; connection: SalesforceConnectionView }>({
    action: "test",
    id,
  });

export const activateSalesforceConnection = (id: string) =>
  invokeSalesforce<{ connections: SalesforceConnectionView[] }>({ action: "activate", id });

export const deleteSalesforceConnection = (id: string) =>
  invokeSalesforce<{ connections: SalesforceConnectionView[] }>({ action: "delete", id });
