import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Link, useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Building2, Flame, Thermometer, Snowflake, Megaphone, Search, Plus, ArrowRight, Mail,
  ArrowUpRight, ArrowDownRight, Minus, UserPlus, MonitorSmartphone,
  PhoneCall, PhoneForwarded, ChevronRight,
} from "lucide-react";
import {
  WINDOW_OPTIONS, windowRange, lookbackStart, dailyLeadBuckets, pipelineFunnel,
  summarizeDemos, overviewStats, type WindowDays, type StatDelta,
} from "@/lib/dashboardOverview";

// Windowed overview (2026-12-03, Ron's direction): every number below
// follows the selected 7 / 14 / 30-day window and is compared with the
// previous period of the same length. The all-time cards ("500 total
// prospects") told him nothing about the current week. All math lives
// in src/lib/dashboardOverview.ts; data comes only from tables the
// platform already stores (prospects, gemini_voice_sessions,
// call_history, browser_voice_handoffs).

const chartConfig: ChartConfig = {
  hot: { label: "Hot", color: "#f87171" },
  warm: { label: "Warm", color: "#fbbf24" },
  cold: { label: "Cold", color: "#60a5fa" },
  other: { label: "Unrated", color: "#94a3b8" },
};

const DeltaChip = ({ delta, days }: { delta: StatDelta; days: number }) => {
  if (delta.pct === null) {
    return delta.current > 0 ? (
      <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-400">
        <ArrowUpRight className="w-3 h-3" /> New this period
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
        <Minus className="w-3 h-3" /> No change vs previous {days} days
      </span>
    );
  }
  const Icon = delta.direction === "up" ? ArrowUpRight : delta.direction === "down" ? ArrowDownRight : Minus;
  const cls = delta.direction === "up" ? "text-emerald-400" : delta.direction === "down" ? "text-red-400" : "text-muted-foreground";
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-semibold ${cls}`}>
      <Icon className="w-3 h-3" />
      {delta.pct > 0 ? "+" : ""}{delta.pct}% vs previous {days} days
    </span>
  );
};

const CRMDashboard = () => {
  const navigate = useNavigate();
  const [days, setDays] = useState<WindowDays>(7);

  // One lookback fetch (widest window + its previous period = 60 days)
  // feeds every window choice, so switching 7/14/30 is instant.
  const lookbackIso = useMemo(() => new Date(lookbackStart()).toISOString(), []);

  const { data: prospects = [] } = useQuery({
    queryKey: ["dashboard-prospects"],
    queryFn: async () => {
      const { data } = await supabase
        .from("prospects")
        .select("id, business_name, city, state, niche, lead_score, lead_temperature, ai_analyzed, pipeline_stage, demo_link, email_sent_at, sms_sent_at, last_contacted_at, created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      return data || [];
    },
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ["dashboard-overview-sessions"],
    queryFn: async () => {
      const { data } = await supabase
        .from("gemini_voice_sessions")
        .select("id, created_at, config")
        .gte("created_at", lookbackIso)
        .order("created_at", { ascending: false })
        .limit(5000);
      return data || [];
    },
  });

  const { data: calls = [] } = useQuery({
    queryKey: ["dashboard-overview-calls"],
    queryFn: async () => {
      const { data } = await supabase
        .from("call_history")
        .select("id, created_at, transfer_status")
        .gte("created_at", lookbackIso)
        .order("created_at", { ascending: false })
        .limit(5000);
      return data || [];
    },
  });

  const { data: handoffs = [] } = useQuery({
    queryKey: ["dashboard-overview-handoffs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("browser_voice_handoffs")
        .select("id, created_at, status, call_history_id")
        .gte("created_at", lookbackIso)
        .order("created_at", { ascending: false })
        .limit(5000);
      return data || [];
    },
  });

  const { data: campaigns = [] } = useQuery({
    queryKey: ["dashboard-campaigns"],
    queryFn: async () => {
      const { data } = await supabase.from("campaigns").select("*").order("created_at", { ascending: false }).limit(10);
      return (data || []) as any[];
    },
  });

  const range = useMemo(() => windowRange(days), [days]);
  const stats = useMemo(
    () => overviewStats(prospects as any[], sessions as any[], calls as any[], handoffs as any[], range),
    [prospects, sessions, calls, handoffs, range],
  );
  const buckets = useMemo(() => dailyLeadBuckets(prospects as any[], range), [prospects, range]);
  const funnel = useMemo(() => pipelineFunnel(prospects as any[], range), [prospects, range]);
  const demos = useMemo(
    () => summarizeDemos(sessions as any[], calls as any[], handoffs as any[], range.start, range.end),
    [sessions, calls, handoffs, range],
  );

  const statCards = [
    { label: "New Leads", delta: stats.newLeads, icon: UserPlus, color: "text-primary", bg: "bg-primary/10", link: "/prospects" },
    { label: "Hot Leads", delta: stats.hotLeads, icon: Flame, color: "text-red-400", bg: "bg-red-400/10", link: "/prospects?temp=hot" },
    { label: "Demos", delta: stats.demos, icon: MonitorSmartphone, color: "text-accent", bg: "bg-accent/10", link: "/dashboard/sessions" },
    { label: "Contacted", delta: stats.contacted, icon: Mail, color: "text-purple-400", bg: "bg-purple-400/10", link: "/prospects?status=contacted" },
  ];

  const recentProspects = [...prospects]
    .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 8);

  const statusLabel: Record<string, { text: string; cls: string }> = {
    draft: { text: "Draft", cls: "bg-muted text-muted-foreground" },
    active: { text: "Active", cls: "bg-primary/20 text-primary" },
    paused: { text: "Paused", cls: "bg-amber-400/20 text-amber-400" },
    completed: { text: "Done", cls: "bg-emerald-400/20 text-emerald-400" },
  };

  const funnelMax = Math.max(1, funnel[0]?.count ?? 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-base text-muted-foreground">Overview of your prospects and campaigns</p>
        </div>
        <div className="flex gap-2">
          <Link to="/prospects" className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary border border-border text-base font-medium text-foreground hover:bg-secondary/80 transition-colors">
            <Search className="w-4 h-4" /> Find Leads
          </Link>
          <Link to="/campaigns" className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-base font-medium hover:bg-primary/90 transition-colors">
            <Plus className="w-4 h-4" /> New Campaign
          </Link>
        </div>
      </div>

      {/* Time switch — every number on this page follows it */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1" role="group" aria-label="Time window">
          {WINDOW_OPTIONS.map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              aria-pressed={days === d}
              className={`px-4 py-2.5 rounded-md text-base font-medium transition-colors ${
                days === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {d} days
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Showing the last {days} days, compared with the {days} days before.
        </p>
      </div>

      {/* Compact stat row with previous-period deltas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((s) => (
          <button
            key={s.label}
            onClick={() => navigate(s.link)}
            className="bg-card border border-border rounded-xl p-4 text-left hover:border-primary/40 hover:shadow-md transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-2 mb-1.5">
              <div className={`w-10 h-10 rounded-lg ${s.bg} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                <s.icon className={`w-4 h-4 ${s.color}`} />
              </div>
              <p className="text-sm font-semibold text-muted-foreground">{s.label}</p>
            </div>
            <p className="text-4xl sm:text-5xl font-bold text-foreground leading-none">{s.delta.current}</p>
            <div className="mt-1.5">
              <DeltaChip delta={s.delta} days={days} />
            </div>
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* New leads per day, stacked by temperature */}
        <div className="bg-card border border-border rounded-xl lg:col-span-2">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="text-lg sm:text-xl font-semibold text-foreground">New leads per day</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Last {days} days, stacked by temperature</p>
          </div>
          <div className="p-4">
            <ChartContainer config={chartConfig} className="h-[320px] sm:h-[360px] aspect-auto w-full text-sm">
              <BarChart data={buckets} margin={{ left: 4, right: 4, top: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} tick={{ fontSize: 14 }} />
                <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} tick={{ fontSize: 14 }} />
                <ChartTooltip content={<ChartTooltipContent className="text-sm" />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="hot" stackId="1" fill="var(--color-hot)" />
                <Bar dataKey="warm" stackId="1" fill="var(--color-warm)" />
                <Bar dataKey="cold" stackId="1" fill="var(--color-cold)" />
                <Bar dataKey="other" stackId="1" fill="var(--color-other)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </div>
        </div>

        {/* Demos box */}
        <div className="bg-card border border-border rounded-xl flex flex-col">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="text-lg sm:text-xl font-semibold text-foreground">Demos &amp; calls</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Last {days} days</p>
          </div>
          <div className="p-4 flex flex-1 flex-col justify-between gap-3">
            {[
              { label: "Website demo sessions", value: demos.websiteSessions, icon: MonitorSmartphone, link: "/dashboard/sessions" },
              { label: "Phone calls", value: demos.phoneCalls, icon: PhoneCall, link: "/dashboard/sessions?tab=calls" },
              { label: "Completed transfers", value: demos.completedTransfers, icon: PhoneForwarded, link: "/dashboard/sessions?tab=calls" },
            ].map((row) => (
              <button
                key={row.label}
                onClick={() => navigate(row.link)}
                className="w-full flex items-center justify-between p-3 rounded-lg bg-secondary/30 hover:bg-secondary/50 transition-colors text-left"
              >
                <span className="flex items-center gap-2 text-base text-foreground">
                  <row.icon className="w-4 h-4 text-primary" /> {row.label}
                </span>
                <span className="text-2xl font-bold text-foreground">{row.value}</span>
              </button>
            ))}
            <p className="text-[11px] text-muted-foreground pt-1">
              Total demo activity: <span className="font-semibold text-foreground">{demos.total}</span> (sessions + calls)
            </p>
          </div>
        </div>
      </div>

      {/* Pipeline strip — window cohort by milestone reached */}
      <div className="bg-card border border-border rounded-xl">
        <div className="px-4 py-3 border-b border-border">
          <h2 className="text-lg sm:text-xl font-semibold text-foreground">Pipeline</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Leads created in the last {days} days, counted at each milestone they have reached
          </p>
        </div>
        <div className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:items-stretch gap-2">
            {funnel.map((s, i) => (
              <Fragment key={s.key}>
                <div className="flex-1 rounded-lg bg-secondary/30 p-3 min-w-0" data-testid={`pipeline-stage-${s.key}`}>
                  <p className="text-xs sm:text-sm font-bold uppercase tracking-wider text-muted-foreground truncate">{s.label}</p>
                  <p className="text-3xl font-bold text-foreground mt-1">{s.count}</p>
                  <div className="h-2 rounded-full bg-secondary mt-2 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary/70"
                      style={{ width: `${Math.round((s.count / funnelMax) * 100)}%` }}
                    />
                  </div>
                </div>
                {i < funnel.length - 1 && (
                  <ChevronRight className="hidden lg:block w-4 h-4 text-muted-foreground self-center shrink-0" />
                )}
              </Fragment>
            ))}
          </div>
          <p className="text-sm text-muted-foreground mt-3">
            Milestones come from fields the platform already records: the AI-analysis flag, a demo link or demo
            pipeline stage, the first email/SMS/contact timestamp, and the pipeline stage itself (qualified,
            interested, closed won = customer) — the same stage words as the Pipeline board.
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Active Campaigns - now clickable */}
        <div className="bg-card border border-border rounded-xl">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-primary" />
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">Campaigns</h2>
            </div>
            <Link to="/campaigns" className="text-sm text-primary hover:underline flex items-center gap-1">
              View All <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="p-4">
            {campaigns.length === 0 ? (
              <div className="text-center py-8">
                <Megaphone className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No campaigns yet</p>
                <Link to="/campaigns" className="text-xs text-primary hover:underline mt-1 inline-block">Create your first campaign</Link>
              </div>
            ) : (
              <div className="space-y-2">
                {campaigns.slice(0, 5).map((c: any) => {
                  const st = statusLabel[c.status] || statusLabel.draft;
                  return (
                    <Link
                      key={c.id}
                      to={`/campaigns/${c.id}`}
                      className="flex items-center justify-between p-3 rounded-lg bg-secondary/30 hover:bg-secondary/50 hover:border-primary/20 border border-transparent transition-all block"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-base font-medium text-foreground truncate">{c.name}</p>
                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                          {c.niche && <span>{c.niche}</span>}
                          <span>{c.prospect_count} prospects</span>
                        </div>
                      </div>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${st.cls}`}>{st.text}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Recent Prospects - now clickable */}
        <div className="bg-card border border-border rounded-xl">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" />
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">Recent Prospects</h2>
            </div>
            <Link to="/prospects" className="text-sm text-primary hover:underline flex items-center gap-1">
              View All <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="p-4 space-y-1.5">
            {recentProspects.length === 0 ? (
              <div className="text-center py-8">
                <Search className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No prospects yet</p>
                <Link to="/prospects" className="text-xs text-primary hover:underline mt-1 inline-block">Search for businesses</Link>
              </div>
            ) : (
              recentProspects.map((p: any) => (
                <Link
                  key={p.id}
                  to={`/prospects?id=${p.id}`}
                  className="flex items-center justify-between p-2.5 rounded-lg hover:bg-secondary/30 transition-colors block"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium text-foreground truncate">{p.business_name}</p>
                    <p className="text-xs text-muted-foreground">{p.city}{p.state ? `, ${p.state}` : ""} · {p.niche || "—"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-foreground">{p.lead_score}</span>
                    {p.lead_temperature === "hot" && <Flame className="w-3 h-3 text-red-400" />}
                    {p.lead_temperature === "warm" && <Thermometer className="w-3 h-3 text-amber-400" />}
                    {p.lead_temperature === "cold" && <Snowflake className="w-3 h-3 text-blue-400" />}
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CRMDashboard;
