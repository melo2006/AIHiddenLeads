// AI at Work newsletter — shared types and pure helpers for the public
// subscribe page (/ai-at-work) and the admin Newsletter view
// (/dashboard/newsletter). The pure functions are unit-tested in
// src/test/newsletter.test.ts; the components stay thin wrappers.

export interface NewsletterSubscriber {
  id: string;
  email: string;
  full_name: string | null;
  business_name: string | null;
  trade: string | null;
  source: string | null;
  status: "subscribed" | "unsubscribed";
  subscribed_at: string;
  unsubscribed_at: string | null;
}

export interface NewsletterIssue {
  id: string;
  subject: string;
  sent_at: string;
  planned_recipients: number | null;
  sent_count: number;
  opens: number;
  clicks: number;
  unsubscribes: number;
  demo_starts: number;
  customers: number;
  revenue: number;
}

/** Trades the digest is written for — also the subscribe form's options. */
export const NEWSLETTER_TRADES = [
  "Home services (HVAC, plumbing, electrical)",
  "Auto repair & body shops",
  "Real estate",
  "Marine services",
  "Printing & signage",
  "Commercial cleaning",
  "Remodeling & construction",
  "Professional services (legal, accounting)",
  "Health & wellness practices",
  "Another local business",
] as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidNewsletterEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim().toLowerCase());
}

export function normalizeNewsletterEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Start of the current week (Monday 00:00 local), for "new this week". */
export function startOfWeek(from: Date): Date {
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0 = Sunday
  const diff = (day + 6) % 7; // days since Monday
  d.setDate(d.getDate() - diff);
  return d;
}

export function countNewThisWeek(
  subscribers: Pick<NewsletterSubscriber, "subscribed_at" | "status">[],
  now: Date,
): number {
  const start = startOfWeek(now).getTime();
  return subscribers.filter(
    (s) => s.status === "subscribed" && new Date(s.subscribed_at).getTime() >= start,
  ).length;
}

export function ratePercent(part: number, whole: number): number | null {
  if (!whole || whole <= 0) return null;
  return (part / whole) * 100;
}

export function formatRate(part: number, whole: number): string {
  const rate = ratePercent(part, whole);
  return rate === null ? "—" : `${rate.toFixed(1)}%`;
}

/**
 * Plan-vs-actual difference, in the campaign tracker's house format:
 * "+75" / "-12" / "0", and "—" when there is no plan to compare against.
 */
export function planDifference(planned: number | null | undefined, actual: number): string {
  if (planned === null || planned === undefined) return "—";
  const diff = actual - planned;
  if (diff > 0) return `+${diff}`;
  return `${diff}`;
}

export interface NewsletterTotals {
  subscribers: number;
  newThisWeek: number;
  issuesSent: number;
  totalSent: number;
  totalOpens: number;
  totalClicks: number;
  totalUnsubscribes: number;
  demoStarts: number;
  customers: number;
  revenue: number;
}

export function summarizeNewsletter(
  subscribers: NewsletterSubscriber[],
  issues: NewsletterIssue[],
  now: Date,
): NewsletterTotals {
  return {
    subscribers: subscribers.filter((s) => s.status === "subscribed").length,
    newThisWeek: countNewThisWeek(subscribers, now),
    issuesSent: issues.length,
    totalSent: issues.reduce((n, i) => n + i.sent_count, 0),
    totalOpens: issues.reduce((n, i) => n + i.opens, 0),
    totalClicks: issues.reduce((n, i) => n + i.clicks, 0),
    totalUnsubscribes:
      issues.reduce((n, i) => n + i.unsubscribes, 0) +
      subscribers.filter((s) => s.status === "unsubscribed").length,
    demoStarts: issues.reduce((n, i) => n + i.demo_starts, 0),
    customers: issues.reduce((n, i) => n + i.customers, 0),
    revenue: issues.reduce((n, i) => n + Number(i.revenue || 0), 0),
  };
}
