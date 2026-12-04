// @vitest-environment jsdom
// WINDOWED CRM OVERVIEW (2026-12-03): the /dashboard overview follows
// a 7 / 14 / 30-day window — compact stat row with previous-period
// deltas, stacked daily-leads chart, pipeline strip, demos box.
// These tests drive the real CRMDashboard with a mocked Supabase
// client and stubbed chart primitives, asserting the numbers Ron
// sees for each window. The math itself is pinned in
// src/lib/dashboardOverview.test.ts.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

const DAY = 86_400_000;
const startOfToday = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
const daysAgo = (n: number, hour = 12) => new Date(startOfToday - n * DAY + hour * 3_600_000).toISOString();

const tables: Record<string, any[]> = {
  prospects: [
    { id: "p1", business_name: "Alpha Biz", city: "Miami", state: "FL", niche: "Dental", lead_score: 90, lead_temperature: "hot", ai_analyzed: true, pipeline_stage: "new", demo_link: null, email_sent_at: null, sms_sent_at: null, last_contacted_at: null, created_at: daysAgo(1) },
    { id: "p2", business_name: "Beta Biz", city: "Tampa", state: "FL", niche: "Legal", lead_score: 70, lead_temperature: "warm", ai_analyzed: false, pipeline_stage: "contacted", demo_link: null, email_sent_at: daysAgo(1), sms_sent_at: null, last_contacted_at: null, created_at: daysAgo(2) },
    { id: "p3", business_name: "Gamma Biz", city: "Orlando", state: "FL", niche: "HVAC", lead_score: 95, lead_temperature: "hot", ai_analyzed: false, pipeline_stage: "new", demo_link: null, email_sent_at: null, sms_sent_at: null, last_contacted_at: null, created_at: daysAgo(10) },
    { id: "p4", business_name: "Delta Biz", city: "Naples", state: "FL", niche: "Roofing", lead_score: 88, lead_temperature: "cold", ai_analyzed: false, pipeline_stage: "closed_won", demo_link: "https://aihiddenleads.com/demo/x", email_sent_at: null, sms_sent_at: null, last_contacted_at: null, created_at: daysAgo(3) },
    { id: "p5", business_name: "Ancient Biz", city: "Ocala", state: "FL", niche: "Auto", lead_score: 10, lead_temperature: "cold", ai_analyzed: false, pipeline_stage: "new", demo_link: null, email_sent_at: null, sms_sent_at: null, last_contacted_at: null, created_at: daysAgo(75) },
  ],
  campaigns: [],
  gemini_voice_sessions: [
    { id: "s1", created_at: daysAgo(1), config: {} },
    { id: "s2", created_at: daysAgo(1), config: { sample: true } }, // seeded sample — excluded
    { id: "s3", created_at: daysAgo(9), config: {} }, // previous 7d period
  ],
  call_history: [
    { id: "c1", created_at: daysAgo(2), transfer_status: "completed" },
    { id: "c2", created_at: daysAgo(1), transfer_status: "not_requested" },
  ],
  browser_voice_handoffs: [
    { id: "h1", created_at: daysAgo(1), status: "completed", call_history_id: "c2" },
    { id: "h2", created_at: daysAgo(1), status: "completed", call_history_id: "c1" }, // dup of c1's transfer
  ],
};

vi.mock("@/integrations/supabase/client", () => {
  const makeBuilder = (table: string) => {
    const builder: any = {
      select: () => builder,
      gte: () => builder,
      order: () => builder,
      limit: () => builder,
      eq: () => builder,
      then: (resolve: any) => resolve({ data: tables[table] ?? [], error: null }),
    };
    return builder;
  };
  return { supabase: { from: (t: string) => makeBuilder(t) } };
});

vi.mock("recharts", () => {
  const Null = () => null;
  return {
    ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
    BarChart: ({ children }: any) => <div>{children}</div>,
    Bar: Null, CartesianGrid: Null, XAxis: Null, YAxis: Null,
    Tooltip: Null, Legend: Null, AreaChart: Null, Area: Null,
  };
});

vi.mock("@/components/ui/chart", () => ({
  ChartContainer: ({ children }: any) => <div>{children}</div>,
  ChartTooltip: () => null,
  ChartTooltipContent: () => null,
  ChartLegend: () => null,
  ChartLegendContent: () => null,
  ChartStyle: () => null,
}));

import CRMDashboard from "@/components/crm/CRMDashboard";

afterEach(() => cleanup());

const renderDashboard = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CRMDashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const statCard = (label: string) => {
  const el = screen.getAllByText(label).find((e) => e.closest("button"));
  if (!el) throw new Error(`no stat card labelled ${label}`);
  return el.closest("button")!;
};

describe("CRMDashboard — windowed overview", () => {
  it("defaults to 7 days: windowed stats with previous-period deltas", async () => {
    renderDashboard();
    await waitFor(() => expect(statCard("New Leads").textContent).toContain("3"));
    // 3 created in window vs 1 in the previous 7 days (p3, 10 days ago)
    expect(statCard("New Leads").textContent).toContain("+200% vs previous 7 days");
    // hot: p1 now, p3 before → flat
    expect(statCard("Hot Leads").textContent).toContain("1");
    expect(statCard("Hot Leads").textContent).toContain("0% vs previous 7 days");
    // demos: 1 session (sample excluded) + 2 calls = 3, vs 1 session before
    expect(statCard("Demos").textContent).toContain("3");
    expect(statCard("Demos").textContent).toContain("+200% vs previous 7 days");
    // contacted: p2's email 1 day ago; none in previous period
    expect(statCard("Contacted").textContent).toContain("1");
    expect(statCard("Contacted").textContent).toContain("New this period");
    // the old all-time cards are gone
    expect(screen.queryByText("Total Prospects")).toBeNull();
    expect(screen.queryByText("Warm Leads")).toBeNull();
  });

  it("demos box breaks out sessions, calls and deduped completed transfers", async () => {
    renderDashboard();
    const sessionsRow = await screen.findByText("Website demo sessions");
    await waitFor(() => expect(sessionsRow.closest("button")!.textContent).toContain("1"));
    expect(screen.getByText("Phone calls").closest("button")!.textContent).toContain("2");
    // c1 completed + h1 (for c2) = 2; h2 duplicates c1 and is not double-counted
    expect(screen.getByText("Completed transfers").closest("button")!.textContent).toContain("2");
  });

  it("pipeline strip counts the 7-day cohort by milestone reached", async () => {
    renderDashboard();
    await screen.findByText("Pipeline");
    await waitFor(() => expect(screen.getByTestId("pipeline-stage-new").textContent).toContain("3"));
    const counts: Record<string, string> = {
      new: "3", analyzed: "1", demo_ready: "1", contacted: "2", qualified: "1", customer: "1",
    };
    for (const [key, value] of Object.entries(counts)) {
      const cell = screen.getByTestId(`pipeline-stage-${key}`);
      expect(cell.textContent, key).toContain(value);
    }
  });

  it("switching to 30 days re-windows every number", async () => {
    renderDashboard();
    await waitFor(() => expect(statCard("New Leads").textContent).toContain("3"));
    fireEvent.click(screen.getByRole("button", { name: "30 days" }));
    // p3 (10 days ago) joins the window; the 75-day-old prospect never does
    await waitFor(() => expect(statCard("New Leads").textContent).toContain("4"));
    expect(screen.getByText(/Showing the last 30 days/)).toBeTruthy();
    expect(screen.getByTestId("pipeline-stage-new").textContent).toContain("4");
    expect(screen.getByTestId("pipeline-stage-customer").textContent).toContain("1");
  });

  it("keeps the Campaigns section and Recent Prospects below", async () => {
    renderDashboard();
    expect(await screen.findByText("Campaigns")).toBeTruthy();
    expect(await screen.findByText("No campaigns yet")).toBeTruthy();
    expect(screen.getByText("Recent Prospects")).toBeTruthy();
    expect(await screen.findByText("Alpha Biz")).toBeTruthy();
  });
});
