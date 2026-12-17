import { useQuery } from "@tanstack/react-query";
import { Mail, Users, UserPlus, Send, Eye, MousePointerClick, UserMinus, Play, UserCheck, DollarSign } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type NewsletterIssue,
  type NewsletterSubscriber,
  formatRate,
  planDifference,
  summarizeNewsletter,
} from "@/lib/newsletter";

// Admin view for the AI at Work newsletter (/dashboard/newsletter, in the
// sidebar next to Campaigns). Reads the two newsletter tables from the
// 20261217120000 migration. Until the migration runs or the first issue
// is sent, the tables are missing/empty and this view shows honest empty
// states — it never seeds or fakes a number.
const NewsletterView = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["newsletter-admin"],
    queryFn: async () => {
      const [subs, issues] = await Promise.all([
        supabase
          .from("newsletter_subscribers" as any)
          .select("id, email, full_name, business_name, trade, source, status, subscribed_at, unsubscribed_at")
          .order("subscribed_at", { ascending: false }),
        supabase
          .from("newsletter_issues" as any)
          .select("id, subject, sent_at, planned_recipients, sent_count, opens, clicks, unsubscribes, demo_starts, customers, revenue")
          .order("sent_at", { ascending: false }),
      ]);
      if (subs.error) throw subs.error;
      if (issues.error) throw issues.error;
      return {
        subscribers: (subs.data || []) as unknown as NewsletterSubscriber[],
        issues: (issues.data || []) as unknown as NewsletterIssue[],
      };
    },
  });

  const totals = data ? summarizeNewsletter(data.subscribers, data.issues, new Date()) : null;

  const cards = totals
    ? [
        { label: "Subscribers", value: `${totals.subscribers}`, icon: Users },
        { label: "New this week", value: `${totals.newThisWeek}`, icon: UserPlus },
        { label: "Issues sent", value: `${totals.issuesSent}`, icon: Send },
        { label: "Open rate", value: formatRate(totals.totalOpens, totals.totalSent), icon: Eye },
        { label: "Click rate", value: formatRate(totals.totalClicks, totals.totalSent), icon: MousePointerClick },
        { label: "Unsubscribes", value: `${totals.totalUnsubscribes}`, icon: UserMinus },
        { label: "Demo starts (newsletter)", value: `${totals.demoStarts}`, icon: Play },
        { label: "Customers (newsletter)", value: `${totals.customers}`, icon: UserCheck },
        { label: "Revenue (newsletter)", value: `$${totals.revenue.toFixed(2)}`, icon: DollarSign },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
          <Mail className="h-5 w-5" /> Newsletter — AI at Work
        </h1>
        <p className="text-sm text-muted-foreground">
          The free daily small-business AI digest. Subscribers sign up at /ai-at-work; numbers below
          come from the newsletter tables and stay empty until real signups and sends exist.
        </p>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading newsletter data…</p>}

      {isError && (
        <Card>
          <CardHeader><CardTitle className="text-base">Newsletter data isn't available yet</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>
              The newsletter tables (migration 20261217120000) haven't been applied to this database
              yet, or the read failed. Once the migration runs, subscriber and issue numbers appear
              here automatically.
            </p>
            <p>No numbers are shown rather than showing invented ones.</p>
          </CardContent>
        </Card>
      )}

      {totals && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {cards.map((c) => (
              <Card key={c.label}>
                <CardContent className="pt-4">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <c.icon className="h-4 w-4" />
                    <span className="text-xs font-medium">{c.label}</span>
                  </div>
                  <div className="mt-2 text-2xl font-bold text-foreground">{c.value}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sends — plan vs. actual</CardTitle>
            </CardHeader>
            <CardContent>
              {data!.issues.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No issues sent yet. When the first issue goes out, each send appears here with its
                  planned recipients next to the actual result.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted-foreground border-b border-border">
                        <th className="py-2 pr-3 font-medium">Date</th>
                        <th className="py-2 pr-3 font-medium">Subject</th>
                        <th className="py-2 pr-3 font-medium">Planned</th>
                        <th className="py-2 pr-3 font-medium">Sent</th>
                        <th className="py-2 pr-3 font-medium">Difference</th>
                        <th className="py-2 pr-3 font-medium">Opens</th>
                        <th className="py-2 pr-3 font-medium">Open rate</th>
                        <th className="py-2 pr-3 font-medium">Clicks</th>
                        <th className="py-2 pr-3 font-medium">Unsubs</th>
                        <th className="py-2 pr-3 font-medium">Demo starts</th>
                        <th className="py-2 pr-3 font-medium">Customers</th>
                        <th className="py-2 font-medium">Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data!.issues.map((issue) => (
                        <tr key={issue.id} className="border-b border-border/60">
                          <td className="py-2 pr-3 whitespace-nowrap">
                            {new Date(issue.sent_at).toLocaleDateString()}
                          </td>
                          <td className="py-2 pr-3">{issue.subject}</td>
                          <td className="py-2 pr-3">{issue.planned_recipients ?? "—"}</td>
                          <td className="py-2 pr-3">{issue.sent_count}</td>
                          <td className="py-2 pr-3">{planDifference(issue.planned_recipients, issue.sent_count)}</td>
                          <td className="py-2 pr-3">{issue.opens}</td>
                          <td className="py-2 pr-3">{formatRate(issue.opens, issue.sent_count)}</td>
                          <td className="py-2 pr-3">{issue.clicks}</td>
                          <td className="py-2 pr-3">{issue.unsubscribes}</td>
                          <td className="py-2 pr-3">{issue.demo_starts}</td>
                          <td className="py-2 pr-3">{issue.customers}</td>
                          <td className="py-2">${Number(issue.revenue || 0).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Latest subscribers</CardTitle>
            </CardHeader>
            <CardContent>
              {data!.subscribers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No subscribers yet. The first signups from /ai-at-work will appear here.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted-foreground border-b border-border">
                        <th className="py-2 pr-3 font-medium">Signed up</th>
                        <th className="py-2 pr-3 font-medium">Email</th>
                        <th className="py-2 pr-3 font-medium">Business</th>
                        <th className="py-2 pr-3 font-medium">Trade</th>
                        <th className="py-2 pr-3 font-medium">Source</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data!.subscribers.slice(0, 25).map((s) => (
                        <tr key={s.id} className="border-b border-border/60">
                          <td className="py-2 pr-3 whitespace-nowrap">
                            {new Date(s.subscribed_at).toLocaleDateString()}
                          </td>
                          <td className="py-2 pr-3">{s.email}</td>
                          <td className="py-2 pr-3">{s.business_name || "—"}</td>
                          <td className="py-2 pr-3">{s.trade || "—"}</td>
                          <td className="py-2 pr-3">{s.source || "—"}</td>
                          <td className="py-2">{s.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default NewsletterView;
