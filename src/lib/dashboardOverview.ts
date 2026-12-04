// Windowed overview math for the admin CRM dashboard (/dashboard).
//
// Ron's direction (2026-12-03): the old overview cards were all-time
// totals ("500 prospects" accumulated over years) and said nothing
// about the current period. Every number on the overview now follows
// a 7 / 14 / 30-day window and is compared against the immediately
// preceding window of the same length. All inputs are rows the
// platform already stores — no new tracking.
//
// Windows are LOCAL CALENDAR days: the current window is today plus
// the previous (days - 1) days; the previous period is the `days`
// days right before it. Day bucketing uses the browser's local time,
// matching how the rest of the CRM renders dates.

export type WindowDays = 7 | 14 | 30;
export const WINDOW_OPTIONS: WindowDays[] = [7, 14, 30];

const DAY_MS = 86_400_000;

export interface WindowRange {
  days: WindowDays;
  /** Inclusive start of the current window (local midnight). */
  start: number;
  /** Exclusive end of the current window (local midnight tomorrow). */
  end: number;
  /** Inclusive start of the previous period. */
  prevStart: number;
  /** Exclusive end of the previous period (= start). */
  prevEnd: number;
}

export function windowRange(days: WindowDays, now = new Date()): WindowRange {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const start = startOfToday - (days - 1) * DAY_MS;
  const end = startOfToday + DAY_MS;
  return { days, start, end, prevStart: start - days * DAY_MS, prevEnd: start };
}

/** Earliest timestamp any overview query needs: the previous period of the widest (30d) window. */
export function lookbackStart(now = new Date()): number {
  return windowRange(30, now).prevStart;
}

const ts = (iso?: string | null): number | null => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
};

const inRange = (t: number | null, start: number, end: number): boolean =>
  t !== null && t >= start && t < end;

// ---------------------------------------------------------------------------
// Prospects (the CRM "leads" table behind the overview page)

export interface ProspectLite {
  created_at: string;
  lead_temperature?: string | null;
  ai_analyzed?: boolean | null;
  pipeline_stage?: string | null;
  demo_link?: string | null;
  email_sent_at?: string | null;
  sms_sent_at?: string | null;
  last_contacted_at?: string | null;
}

/** Earliest recorded outreach to a prospect (email, SMS, or any logged contact). */
export function earliestContactAt(p: ProspectLite): number | null {
  const all = [ts(p.email_sent_at), ts(p.sms_sent_at), ts(p.last_contacted_at)].filter(
    (t): t is number => t !== null,
  );
  return all.length ? Math.min(...all) : null;
}

export interface DayBucket {
  /** Local day start (ms). */
  dayStart: number;
  /** Short label, e.g. "Dec 3". */
  label: string;
  hot: number;
  warm: number;
  cold: number;
  /** Null or unrecognized temperature. */
  other: number;
  total: number;
}

/** New prospects per day across the window, stacked by lead temperature. */
export function dailyLeadBuckets(prospects: ProspectLite[], range: WindowRange): DayBucket[] {
  const buckets: DayBucket[] = [];
  for (let i = 0; i < range.days; i++) {
    const dayStart = range.start + i * DAY_MS;
    buckets.push({
      dayStart,
      label: new Date(dayStart).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      hot: 0,
      warm: 0,
      cold: 0,
      other: 0,
      total: 0,
    });
  }
  for (const p of prospects) {
    const t = ts(p.created_at);
    if (!inRange(t, range.start, range.end) || t === null) continue;
    const idx = Math.floor((t - range.start) / DAY_MS);
    const b = buckets[idx];
    if (!b) continue;
    const temp = (p.lead_temperature || "").toLowerCase();
    if (temp === "hot") b.hot++;
    else if (temp === "warm") b.warm++;
    else if (temp === "cold") b.cold++;
    else b.other++;
    b.total++;
  }
  return buckets;
}

// ---------------------------------------------------------------------------
// Pipeline strip
//
// Ron's stage order: New → AI Analyzed → Demo Ready → Contacted →
// Qualified → Customer. The strip is a COHORT FUNNEL: prospects created
// inside the window, counted at every milestone they have reached so
// far (current field values — the schema stores no stage-entry
// timestamps, so "reached by now" is the honest reading).
//
// Mapping to real fields (prospects):
//   New        — created_at inside the window (the whole cohort)
//   AI Analyzed— ai_analyzed = true
//   Demo Ready — demo_link is set, or pipeline_stage has moved to
//                demo_sent / demo_viewed / interested / closed_won
//   Contacted  — email_sent_at / sms_sent_at / last_contacted_at set,
//                or pipeline_stage is contacted or beyond
//   Qualified  — pipeline_stage is qualified / interested / closed_won
//                (the board's own stage vocabulary in PipelineView)
//   Customer   — pipeline_stage = closed_won

const DEMO_STAGES = new Set(["demo_sent", "demo_viewed", "interested", "closed_won"]);
const CONTACTED_STAGES = new Set(["contacted", ...DEMO_STAGES]);
const QUALIFIED_STAGES = new Set(["qualified", "interested", "closed_won"]);

export interface PipelineStageCount {
  key: "new" | "analyzed" | "demo_ready" | "contacted" | "qualified" | "customer";
  label: string;
  count: number;
}

export function pipelineFunnel(prospects: ProspectLite[], range: WindowRange): PipelineStageCount[] {
  const cohort = prospects.filter((p) => inRange(ts(p.created_at), range.start, range.end));
  const stage = (p: ProspectLite) => (p.pipeline_stage || "new").toLowerCase();
  return [
    { key: "new", label: "New", count: cohort.length },
    { key: "analyzed", label: "AI Analyzed", count: cohort.filter((p) => p.ai_analyzed === true).length },
    {
      key: "demo_ready",
      label: "Demo Ready",
      count: cohort.filter((p) => Boolean(p.demo_link) || DEMO_STAGES.has(stage(p))).length,
    },
    {
      key: "contacted",
      label: "Contacted",
      count: cohort.filter((p) => earliestContactAt(p) !== null || CONTACTED_STAGES.has(stage(p))).length,
    },
    { key: "qualified", label: "Qualified", count: cohort.filter((p) => QUALIFIED_STAGES.has(stage(p))).length },
    { key: "customer", label: "Customer", count: cohort.filter((p) => stage(p) === "closed_won").length },
  ];
}

// ---------------------------------------------------------------------------
// Demo activity (website sessions, phone calls, completed transfers)

export interface SessionLite {
  created_at: string;
  config?: unknown;
}

export interface CallLite {
  id: string;
  created_at: string;
  transfer_status?: string | null;
}

export interface HandoffLite {
  id: string;
  created_at: string;
  status?: string | null;
  call_history_id: string;
}

/** Seeded demo-account sample sessions carry config.sample = true; they are not real demo activity. */
export const isSampleSession = (s: SessionLite): boolean =>
  typeof s.config === "object" && s.config !== null && (s.config as { sample?: unknown }).sample === true;

export interface DemoActivity {
  websiteSessions: number;
  phoneCalls: number;
  completedTransfers: number;
  /** websiteSessions + phoneCalls — the "Demos" headline number. */
  total: number;
}

export function summarizeDemos(
  sessions: SessionLite[],
  calls: CallLite[],
  handoffs: HandoffLite[],
  start: number,
  end: number,
): DemoActivity {
  const websiteSessions = sessions.filter(
    (s) => !isSampleSession(s) && inRange(ts(s.created_at), start, end),
  ).length;
  const callsInWindow = calls.filter((c) => inRange(ts(c.created_at), start, end));
  // Completed transfers = union of phone-call rows whose transfer
  // completed and browser handoff rows that completed, joined on
  // call_history_id so one transfer is never counted twice.
  const completedHandoffs = handoffs.filter(
    (h) => h.status === "completed" && inRange(ts(h.created_at), start, end),
  );
  const handoffCallIds = new Set(completedHandoffs.map((h) => h.call_history_id));
  const completedCalls = callsInWindow.filter(
    (c) => c.transfer_status === "completed" && !handoffCallIds.has(c.id),
  );
  return {
    websiteSessions,
    phoneCalls: callsInWindow.length,
    completedTransfers: completedHandoffs.length + completedCalls.length,
    total: websiteSessions + callsInWindow.length,
  };
}

// ---------------------------------------------------------------------------
// Stat row with previous-period deltas

export interface StatDelta {
  current: number;
  previous: number;
  /** Rounded % change vs the previous period; null when previous = 0. */
  pct: number | null;
  direction: "up" | "down" | "flat";
}

export function statDelta(current: number, previous: number): StatDelta {
  if (previous === 0) {
    return { current, previous, pct: null, direction: current > 0 ? "up" : "flat" };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  return { current, previous, pct, direction: pct > 0 ? "up" : pct < 0 ? "down" : "flat" };
}

export interface OverviewStats {
  newLeads: StatDelta;
  hotLeads: StatDelta;
  demos: StatDelta;
  contacted: StatDelta;
}

export function overviewStats(
  prospects: ProspectLite[],
  sessions: SessionLite[],
  calls: CallLite[],
  handoffs: HandoffLite[],
  range: WindowRange,
): OverviewStats {
  const createdIn = (start: number, end: number, pred?: (p: ProspectLite) => boolean) =>
    prospects.filter((p) => inRange(ts(p.created_at), start, end) && (!pred || pred(p))).length;
  const contactedIn = (start: number, end: number) =>
    prospects.filter((p) => inRange(earliestContactAt(p), start, end)).length;
  const demosIn = (start: number, end: number) => summarizeDemos(sessions, calls, handoffs, start, end).total;

  return {
    newLeads: statDelta(
      createdIn(range.start, range.end),
      createdIn(range.prevStart, range.prevEnd),
    ),
    hotLeads: statDelta(
      createdIn(range.start, range.end, (p) => (p.lead_temperature || "").toLowerCase() === "hot"),
      createdIn(range.prevStart, range.prevEnd, (p) => (p.lead_temperature || "").toLowerCase() === "hot"),
    ),
    demos: statDelta(demosIn(range.start, range.end), demosIn(range.prevStart, range.prevEnd)),
    contacted: statDelta(contactedIn(range.start, range.end), contactedIn(range.prevStart, range.prevEnd)),
  };
}
