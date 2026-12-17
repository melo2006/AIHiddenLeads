import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Mail, CheckCircle2, PhoneCall, Star, CalendarCheck, MessagesSquare, RefreshCw } from "lucide-react";
import LandingNavbar from "@/components/landing/LandingNavbar";
import Footer from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  NEWSLETTER_TRADES,
  isValidNewsletterEmail,
  normalizeNewsletterEmail,
} from "@/lib/newsletter";

// AI at Work for Small Business — the free daily newsletter subscribe
// page. Signups go through the subscribe_to_newsletter RPC (the same
// SECURITY DEFINER pattern as create_demo_lead); this page never writes
// to the subscribers table directly and never sends email itself.
const COMPANY_ADDRESS = "1401 S Ocean Blvd Ste 1007, Pompano Beach, FL 33062";

const ISSUE_SLOTS = [
  {
    icon: PhoneCall,
    title: "The missed-call fix",
    text: "One real way a small business stopped losing after-hours and busy-signal callers — and what it used instead.",
  },
  {
    icon: MessagesSquare,
    title: "The follow-up that runs itself",
    text: "A lead follow-up or quote-chasing workflow an owner set up once and stopped thinking about.",
  },
  {
    icon: Star,
    title: "The review habit",
    text: "How a business asks for — and answers — Google reviews without adding front-desk work.",
  },
  {
    icon: CalendarCheck,
    title: "The booking shortcut",
    text: "An intake or scheduling change that turned website visitors into booked appointments.",
  },
  {
    icon: RefreshCw,
    title: "The win-back",
    text: "A simple way a business brought old customers back instead of paying to find new ones.",
  },
];

export default function Newsletter() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [trade, setTrade] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeNewsletterEmail(email);
    if (!isValidNewsletterEmail(normalized)) {
      setError("Please enter a valid email address.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { error: rpcError } = await (supabase as any).rpc("subscribe_to_newsletter", {
        _email: normalized,
        _full_name: name.trim() || null,
        _business_name: businessName.trim() || null,
        _trade: trade || null,
        _source: "ai-at-work-page",
        _utm_source: params.get("utm_source"),
        _utm_medium: params.get("utm_medium"),
        _utm_campaign: params.get("utm_campaign"),
      });
      if (rpcError) throw rpcError;
      setDone(true);
    } catch {
      setError("Something went wrong signing you up. Please try again in a moment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-background">
      <LandingNavbar />
      <section className="container mx-auto px-4 sm:px-6 pt-14 pb-10 max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
          <Mail className="h-3.5 w-3.5" /> A free email from AiHiddenLeads
        </div>
        <h1 className="mt-5 text-4xl sm:text-5xl font-bold tracking-tight text-foreground">
          AI at Work for Small Business
        </h1>
        <p className="mt-4 text-lg text-muted-foreground">
          5 real small-business AI examples in your inbox every morning — how owners like you
          answer every call, follow up every lead, and win back old customers. Short, practical,
          no hype.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Written for owners in home services, auto shops, real estate, and other local trades —
          not for AI fans.
        </p>
      </section>

      <section className="container mx-auto px-4 sm:px-6 pb-12 max-w-xl">
        {done ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
            <h2 className="mt-3 text-xl font-semibold text-foreground">You're on the list</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Your first issue of AI at Work arrives the next weekday morning. If it isn't useful,
              one click unsubscribes you — no hard feelings.
            </p>
            <p className="mt-4 text-sm text-muted-foreground">
              Want to see the idea on your own business right now?{" "}
              <Link to="/demo" className="text-primary font-medium hover:underline">
                Try the free demo on your own website
              </Link>
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <div>
              <label htmlFor="newsletter-email" className="text-sm font-medium text-foreground">
                Email address
              </label>
              <Input
                id="newsletter-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourbusiness.com"
                className="mt-1.5"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="newsletter-name" className="text-sm font-medium text-foreground">
                  Your name <span className="text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="newsletter-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="First name is fine"
                  className="mt-1.5"
                />
              </div>
              <div>
                <label htmlFor="newsletter-business" className="text-sm font-medium text-foreground">
                  Business name <span className="text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="newsletter-business"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Your business"
                  className="mt-1.5"
                />
              </div>
            </div>
            <div>
              <label htmlFor="newsletter-trade" className="text-sm font-medium text-foreground">
                What kind of business? <span className="text-muted-foreground">(optional)</span>
              </label>
              <select
                id="newsletter-trade"
                value={trade}
                onChange={(e) => setTrade(e.target.value)}
                className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Choose one…</option>
                {NEWSLETTER_TRADES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-muted-foreground">
                We lead each issue with examples from trades like yours.
              </p>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Signing you up…" : "Send me the free daily email"}
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              Free. One email each weekday morning. Unsubscribe in one click, anytime.
            </p>
          </form>
        )}
      </section>

      <section className="container mx-auto px-4 sm:px-6 pb-14 max-w-4xl">
        <h2 className="text-2xl font-bold text-foreground text-center">What's inside every issue</h2>
        <p className="mt-2 text-sm text-muted-foreground text-center">
          The same 5 slots every morning — here is what each one covers. These are the regular
          features of the digest, not results we promise.
        </p>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ISSUE_SLOTS.map((slot) => (
            <div key={slot.title} className="rounded-2xl border border-border bg-card p-5">
              <slot.icon className="h-6 w-6 text-primary" />
              <h3 className="mt-3 font-semibold text-foreground">{slot.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{slot.text}</p>
            </div>
          ))}
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
            <h3 className="font-semibold text-foreground">Why we publish it</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">
              78% of consumers say they have abandoned a business after just one unanswered call,
              and 82% would call a competitor instead. AI at Work is how AiHiddenLeads shares what
              actually fixes that — the same service we sell, shown in the open.{" "}
              <Link to="/demo" className="text-primary font-medium hover:underline">
                See it on your own website, free
              </Link>
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-border">
        <div className="container mx-auto px-4 sm:px-6 py-6 max-w-4xl text-center text-xs text-muted-foreground space-y-1.5">
          <p>AI at Work for Small Business is a free email newsletter from AiHiddenLeads, a service of Maxdream Corporation.</p>
          <p>Maxdream Corporation, {COMPANY_ADDRESS}</p>
          <p>
            We only email people who sign up here or ask us to. Every issue carries a one-click
            unsubscribe. See our <Link to="/privacy" className="hover:underline">Privacy Policy</Link> and{" "}
            <Link to="/terms" className="hover:underline">Terms of Service</Link>.
          </p>
        </div>
      </section>
      <Footer />
    </main>
  );
}
