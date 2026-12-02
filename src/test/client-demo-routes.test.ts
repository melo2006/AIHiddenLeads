import { describe, expect, it } from "vitest";
import {
  CLIENT_DEMO_ROUTES,
  clientDemoForSlug,
} from "@/lib/clientDemoRoutes";

describe("client demo routes", () => {
  it("resolves the Pro Car slug to its stored lead", () => {
    const route = clientDemoForSlug("pro-car-auto-body-shop");
    expect(route).toBeDefined();
    expect(route?.leadId).toBe("488bae46-10ef-48db-85b0-60fa0dd80449");
    expect(route?.websiteUrl).toBe("https://procarautobodyshop.com/");
    expect(route?.businessName).toBe("Pro Car Auto Body Shop");
  });

  it("returns undefined for unknown, empty and missing slugs", () => {
    expect(clientDemoForSlug("no-such-client")).toBeUndefined();
    expect(clientDemoForSlug("")).toBeUndefined();
    expect(clientDemoForSlug(undefined)).toBeUndefined();
    expect(clientDemoForSlug(null)).toBeUndefined();
  });

  it("every route carries a lead id and an https website url", () => {
    for (const route of Object.values(CLIENT_DEMO_ROUTES)) {
      expect(route.leadId).toMatch(/^[0-9a-f-]{36}$/);
      expect(route.websiteUrl).toMatch(/^https:\/\//);
      expect(route.businessName.length).toBeGreaterThan(0);
    }
  });
});
