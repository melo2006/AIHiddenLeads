import { describe, it, expect } from "vitest";
import {
  windowRange,
  lookbackStart,
  dailyLeadBuckets,
  pipelineFunnel,
  summarizeDemos,
  statDelta,
  overviewStats,
  earliestContactAt,
  type ProspectLite,
} from "./dashboardOverview";

// Fixed "now": Wednesday Dec 3, 2026, 3:00 PM local.
const now = new Date(2026, 11, 3, 15, 0, 0);
const DAY = 86_400_000;
const startOfToday = new Date(2026, 11, 3).getTime();
const isoDaysAgo = (n: number, hour = 12) =>
  new Date(startOfToday - n * DAY + hour * 3_600_000).toISOString();

const prospect = (over: Partial<ProspectLite>): ProspectLite => ({
  created_at: isoDaysAgo(1),
  ...over,
});

describe("windowRange", () => {
  it("7d window is today plus the previous 6 calendar days", () => {
    const r = windowRange(7, now);
    expect(r.start).toBe(startOfToday - 6 * DAY);
    expect(r.end).toBe(startOfToday + DAY);
  });
  it("previous period is the equal-length block right before", () => {
    const r = windowRange(7, now);
    expect(r.prevEnd).toBe(r.start);
    expect(r.prevStart).toBe(r.start - 7 * DAY);
  });
  it("30d lookback covers window + previous period (60 days)", () => {
    expect(lookbackStart(now)).toBe(startOfToday - 59 * DAY);
    expect(windowRange(30, now).prevStart).toBe(lookbackStart(now));
  });
});

describe("dailyLeadBuckets", () => {
  it("buckets new prospects by local day, stacked by temperature", () => {
    const r = windowRange(7, now);
    const rows = [
      prospect({ created_at: isoDaysAgo(0), lead_temperature: "hot" }),
      prospect({ created_at: isoDaysAgo(0), lead_temperature: "warm" }),
      prospect({ created_at: isoDaysAgo(1), lead_temperature: "cold" }),
      prospect({ created_at: isoDaysAgo(1), lead_temperature: null }),
      prospect({ created_at: isoDaysAgo(6), lead_temperature: "HOT" }),
      prospect({ created_at: isoDaysAgo(7), lead_temperature: "hot" }), // previous period — excluded
      prospect({ created_at: isoDaysAgo(30), lead_temperature: "hot" }), // far past — excluded
    ];
    const buckets = dailyLeadBuckets(rows, r);
    expect(buckets).toHaveLength(7);
    expect(buckets[6]).toMatchObject({ hot: 1, warm: 1, cold: 0, other: 0, total: 2 }); // today
    expect(buckets[5]).toMatchObject({ hot: 0, warm: 0, cold: 1, other: 1, total: 2 }); // yesterday
    expect(buckets[0]).toMatchObject({ hot: 1, total: 1 }); // 6 days ago, case-insensitive temp
    expect(buckets.reduce((a, b) => a + b.total, 0)).toBe(5);
    expect(buckets[6].label).toBe("Dec 3");
  });
});

describe("pipelineFunnel", () => {
  it("counts the window cohort at each reached milestone", () => {
    const r = windowRange(7, now);
    const rows: ProspectLite[] = [
      prospect({ created_at: isoDaysAgo(1), pipeline_stage: "new" }),
      prospect({ created_at: isoDaysAgo(2), ai_analyzed: true, pipeline_stage: "new" }),
      prospect({ created_at: isoDaysAgo(2), pipeline_stage: "contacted", email_sent_at: isoDaysAgo(1) }),
      prospect({ created_at: isoDaysAgo(3), demo_link: "https://x/demo", pipeline_stage: "demo_sent" }),
      prospect({ created_at: isoDaysAgo(3), pipeline_stage: "qualified" }),
      prospect({ created_at: isoDaysAgo(4), pipeline_stage: "closed_won", demo_link: "https://x/d" }),
      prospect({ created_at: isoDaysAgo(10), pipeline_stage: "closed_won" }), // outside window
    ];
    const funnel = pipelineFunnel(rows, r);
    const byKey = Object.fromEntries(funnel.map((s) => [s.key, s.count]));
    expect(byKey.new).toBe(6);
    expect(byKey.analyzed).toBe(1);
    // demo_link set (demo_sent) + closed_won with link = 2
    expect(byKey.demo_ready).toBe(2);
    // email_sent (contacted) + demo_sent stage + closed_won stage = 3
    expect(byKey.contacted).toBe(3);
    // qualified + closed_won = 2
    expect(byKey.qualified).toBe(2);
    expect(byKey.customer).toBe(1);
    expect(funnel.map((s) => s.label)).toEqual([
      "New",
      "AI Analyzed",
      "Demo Ready",
      "Contacted",
      "Qualified",
      "Customer",
    ]);
  });
  it("treats a missing pipeline_stage as new", () => {
    const r = windowRange(7, now);
    const funnel = pipelineFunnel([prospect({ created_at: isoDaysAgo(0) })], r);
    expect(funnel[0].count).toBe(1);
    expect(funnel[5].count).toBe(0);
  });
});

describe("earliestContactAt", () => {
  it("picks the earliest of email / sms / last-contacted", () => {
    const p = prospect({
      email_sent_at: isoDaysAgo(2),
      sms_sent_at: isoDaysAgo(5),
      last_contacted_at: isoDaysAgo(1),
    });
    expect(earliestContactAt(p)).toBe(new Date(isoDaysAgo(5)).getTime());
  });
  it("is null when never contacted", () => {
    expect(earliestContactAt(prospect({}))).toBeNull();
  });
});

describe("summarizeDemos", () => {
  const r = windowRange(7, now);
  it("excludes seeded sample sessions and out-of-window rows", () => {
    const sessions = [
      { created_at: isoDaysAgo(1), config: {} },
      { created_at: isoDaysAgo(1), config: { sample: true } },
      { created_at: isoDaysAgo(9), config: {} },
    ];
    const out = summarizeDemos(sessions, [], [], r.start, r.end);
    expect(out.websiteSessions).toBe(1);
    expect(out.total).toBe(1);
  });
  it("unions completed transfers without double-counting a call and its handoff", () => {
    const calls = [
      { id: "c1", created_at: isoDaysAgo(1), transfer_status: "completed" },
      { id: "c2", created_at: isoDaysAgo(2), transfer_status: "not_requested" },
      { id: "c3", created_at: isoDaysAgo(2), transfer_status: "completed" },
    ];
    const handoffs = [
      { id: "h1", created_at: isoDaysAgo(1), status: "completed", call_history_id: "c1" }, // same transfer as c1
      { id: "h2", created_at: isoDaysAgo(2), status: "completed", call_history_id: "c2" }, // web transfer, call row not marked
      { id: "h3", created_at: isoDaysAgo(2), status: "failed", call_history_id: "c9" },
    ];
    const out = summarizeDemos([], calls, handoffs, r.start, r.end);
    expect(out.phoneCalls).toBe(3);
    // h1 + h2 + c3 (c1 deduped against h1) = 3
    expect(out.completedTransfers).toBe(3);
  });
});

describe("statDelta", () => {
  it("computes rounded percent change and direction", () => {
    expect(statDelta(15, 10)).toMatchObject({ pct: 50, direction: "up" });
    expect(statDelta(5, 10)).toMatchObject({ pct: -50, direction: "down" });
    expect(statDelta(10, 10)).toMatchObject({ pct: 0, direction: "flat" });
  });
  it("has no percent when the previous period is zero", () => {
    expect(statDelta(3, 0)).toMatchObject({ pct: null, direction: "up" });
    expect(statDelta(0, 0)).toMatchObject({ pct: null, direction: "flat" });
  });
});

describe("overviewStats", () => {
  it("windows every stat and compares against the previous period", () => {
    const r = windowRange(7, now);
    const rows: ProspectLite[] = [
      prospect({ created_at: isoDaysAgo(1), lead_temperature: "hot" }),
      prospect({ created_at: isoDaysAgo(2), lead_temperature: "warm", email_sent_at: isoDaysAgo(1) }),
      prospect({ created_at: isoDaysAgo(8), lead_temperature: "hot" }), // previous period
      prospect({ created_at: isoDaysAgo(9), lead_temperature: "cold", sms_sent_at: isoDaysAgo(8) }), // previous period
    ];
    const sessions = [
      { created_at: isoDaysAgo(1), config: {} },
      { created_at: isoDaysAgo(8), config: {} },
      { created_at: isoDaysAgo(8), config: {} },
    ];
    const stats = overviewStats(rows, sessions, [], [], r);
    expect(stats.newLeads).toMatchObject({ current: 2, previous: 2, pct: 0 });
    expect(stats.hotLeads).toMatchObject({ current: 1, previous: 1 });
    expect(stats.contacted).toMatchObject({ current: 1, previous: 1 });
    expect(stats.demos).toMatchObject({ current: 1, previous: 2, pct: -50, direction: "down" });
  });
});
