// @vitest-environment node
// AI at Work newsletter (2026-12-17): pins the pure helpers behind the
// public subscribe page and the admin Newsletter view, and the source
// wiring that connects them — the subscribe RPC name the page calls,
// the routes, the sidebar entry, and the migration that creates the
// tables + RPC. Copy guards: the page carries the compliance address
// and the two approved stats only (never the banned 85% / 67% / 62%).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  countNewThisWeek,
  formatRate,
  isValidNewsletterEmail,
  normalizeNewsletterEmail,
  planDifference,
  startOfWeek,
  summarizeNewsletter,
  type NewsletterIssue,
  type NewsletterSubscriber,
} from "@/lib/newsletter";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

const sub = (over: Partial<NewsletterSubscriber>): NewsletterSubscriber => ({
  id: "00000000-0000-0000-0000-000000000001",
  email: "owner@example.com",
  full_name: null,
  business_name: null,
  trade: null,
  source: "ai-at-work-page",
  status: "subscribed",
  subscribed_at: "2026-12-14T12:00:00.000Z", // a Monday
  unsubscribed_at: null,
  ...over,
});

const issue = (over: Partial<NewsletterIssue>): NewsletterIssue => ({
  id: "00000000-0000-0000-0000-000000000002",
  subject: "AI at Work — Monday",
  sent_at: "2026-12-14T12:00:00.000Z",
  planned_recipients: 100,
  sent_count: 98,
  opens: 27,
  clicks: 6,
  unsubscribes: 1,
  demo_starts: 2,
  customers: 1,
  revenue: 99,
  ...over,
});

describe("newsletter email helpers", () => {
  it("validates and normalizes addresses", () => {
    expect(isValidNewsletterEmail("Owner@Example.com")).toBe(true);
    expect(isValidNewsletterEmail("not-an-email")).toBe(false);
    expect(isValidNewsletterEmail("a@b")).toBe(false);
    expect(isValidNewsletterEmail("")).toBe(false);
    expect(normalizeNewsletterEmail("  Owner@Example.COM ")).toBe("owner@example.com");
  });
});

describe("newsletter week math", () => {
  it("starts the week on Monday", () => {
    // Wednesday 2026-12-16 -> Monday 2026-12-14
    const start = startOfWeek(new Date("2026-12-16T15:30:00"));
    expect(start.getDay()).toBe(1);
    expect(start.getDate()).toBe(14);
    expect(start.getHours()).toBe(0);
  });

  it("counts only this week's active subscribers as new", () => {
    const now = new Date("2026-12-16T15:30:00");
    const subs = [
      sub({ subscribed_at: "2026-12-15T09:00:00" }),
      sub({ subscribed_at: "2026-12-07T09:00:00" }), // last week
      sub({ subscribed_at: "2026-12-15T09:00:00", status: "unsubscribed" }),
    ];
    expect(countNewThisWeek(subs, now)).toBe(1);
  });
});

describe("newsletter rates and plan differences", () => {
  it("formats rates with a dash when there is no denominator", () => {
    expect(formatRate(27, 98)).toBe("27.6%");
    expect(formatRate(0, 0)).toBe("—");
  });

  it("formats plan-vs-actual in the tracker house style", () => {
    expect(planDifference(100, 175)).toBe("+75");
    expect(planDifference(100, 98)).toBe("-2");
    expect(planDifference(100, 100)).toBe("0");
    expect(planDifference(null, 100)).toBe("—");
  });

  it("summarizes totals without inventing numbers", () => {
    const totals = summarizeNewsletter(
      [sub({}), sub({ status: "unsubscribed", unsubscribed_at: "2026-12-15T00:00:00.000Z" })],
      [issue({}), issue({ sent_count: 50, opens: 10, clicks: 2, unsubscribes: 0, demo_starts: 0, customers: 0, revenue: 0 })],
      new Date("2026-12-16T15:30:00"),
    );
    expect(totals.subscribers).toBe(1);
    expect(totals.issuesSent).toBe(2);
    expect(totals.totalSent).toBe(148);
    expect(totals.demoStarts).toBe(2);
    expect(totals.customers).toBe(1);
    expect(totals.revenue).toBe(99);
    // 1 issue unsubscribe + 1 unsubscribed subscriber row
    expect(totals.totalUnsubscribes).toBe(2);
  });

  it("summarizes an empty database as all zeros", () => {
    const totals = summarizeNewsletter([], [], new Date());
    expect(totals.subscribers).toBe(0);
    expect(totals.issuesSent).toBe(0);
    expect(totals.revenue).toBe(0);
  });
});

describe("newsletter source wiring", () => {
  const page = read("../pages/Newsletter.tsx");
  const app = read("../App.tsx");
  const crm = read("../pages/CRM.tsx");
  const sidebar = read("../components/crm/CRMSidebar.tsx");
  const admin = read("../components/crm/NewsletterView.tsx");
  const migration = read("../../supabase/migrations/20261217120000_newsletter.sql");

  it("routes the public page at /ai-at-work and /newsletter", () => {
    expect(app).toContain('path="/ai-at-work"');
    expect(app).toContain('path="/newsletter"');
  });

  it("subscribes through the RPC, never a direct table write or an email send", () => {
    expect(page).toContain('rpc("subscribe_to_newsletter"');
    expect(page).not.toContain('from("newsletter_subscribers")');
    expect(page.toLowerCase()).not.toContain("resend");
  });

  it("carries the compliance address and only the approved stats", () => {
    expect(page).toContain("Maxdream Corporation");
    expect(page).toContain("1401 S Ocean Blvd Ste 1007, Pompano Beach, FL 33062");
    expect(page).toContain("78%");
    expect(page).toContain("82%");
    expect(page).not.toContain("85%");
    expect(page).not.toContain("67%");
    expect(page).not.toContain("62%");
  });

  it("has no fabricated testimonials or subscriber counts", () => {
    expect(page.toLowerCase()).not.toContain("testimonial");
    expect(page).not.toMatch(/join\s+\d+\s+(owners|subscribers|businesses)/i);
  });

  it("wires the admin view next to Campaigns", () => {
    expect(crm).toContain('path="newsletter"');
    expect(crm).toContain("NewsletterView");
    expect(sidebar).toContain('"/dashboard/newsletter"');
    expect(sidebar.indexOf('"/dashboard/newsletter"')).toBeGreaterThan(sidebar.indexOf('"/dashboard/campaigns"'));
    expect(admin).toContain('from("newsletter_subscribers" as any)');
    expect(admin).toContain('from("newsletter_issues" as any)');
  });

  it("migration creates both tables and the subscribe RPC", () => {
    expect(migration).toContain("create table if not exists public.newsletter_subscribers");
    expect(migration).toContain("create table if not exists public.newsletter_issues");
    expect(migration).toContain("create or replace function public.subscribe_to_newsletter");
    expect(migration).toContain("planned_recipients");
  });
});
