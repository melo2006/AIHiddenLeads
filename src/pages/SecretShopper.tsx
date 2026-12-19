import { useState } from "react";
import { Link } from "react-router-dom";
import {
  PhoneCall,
  ClipboardCheck,
  Shuffle,
  FileAudio,
  FileText,
  Wrench,
  CheckCircle2,
  ShieldCheck,
  Building2,
  DollarSign,
  Clock3,
  Bot,
  Loader2,
} from "lucide-react";
import LandingNavbar from "@/components/landing/LandingNavbar";
import Footer from "@/components/landing/Footer";
import GeminiAgentWidget from "@/components/GeminiAgentWidget";
import AssistantErrorBoundary from "@/components/AssistantErrorBoundary";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { DEMO_CONSENT_DISCLOSURE, DEMO_SMS_CONSENT_LABEL } from "@/lib/demoVerification";
import { formatPhoneNumber, sanitizeUrlInput } from "@/lib/formatters";

// AI Secret Shopper (Ron's go-ahead, 2026-12-17): AI mystery calls that
// test how a multi-location business's OWN locations answer the phone.
// This page is the offer + intake only — no outbound calling engine
// lives here, no checkout, no charge. Claims go through the existing
// create_demo_lead flow with niche "secret-shopper" and the distinct
// scan_status "secret-shopper-pilot", so the claim lands in the same
// leads/CRM pipeline as every other lead WITHOUT triggering the demo
// website scan (scan-website is only invoked by the demo intake).
// Locations count has no column on leads, so it rides visibly in the
// business name ("Name — 6 locations") where the team works the lead.
//
// Guardrails baked into the copy: we only ever test locations whose
// owner signed up, there is no competitor spying, and consent plus
// state recording-law checks happen before the first call. Stats are
// the sourced set only (78% CallRail 2025 / 82% competitor / 56%
// Invoca 70M+ calls) — the banned unverified figures never appear.
//
// ASPEN ON THIS PAGE (Ron's phone find, 2026-12-19): the page shipped
// without the Aspen widget — the widget is mounted PER PAGE (the
// homepage mounts it in Index.tsx), it is not global, so this page
// showed only the navbar and Ron asked where Aspen was. She now
// mounts here exactly as on the homepage (floating GeminiAgentWidget
// inside the error boundary — same controls, captions off, session
// behaviour), plus a hero launcher button that fires the same
// 'open-homepage-aspen' event the homepage hero uses. Her sales role
// on this page (Secret Shopper greeting + conversation layer) is
// stamped server-side in gemini-session for sessions starting on
// /secret-shopper — see the SECRET SHOPPER LANDING STAMP in
// _shared/homepage-knowledge.ts.

const STEPS = [
  {
    icon: ClipboardCheck,
    title: "1. You sign up and we agree the checklist",
    text: "You give us your locations and their phone numbers, and together we agree the 10-point scorecard your calls will be graded on. Nothing is called before you sign off.",
  },
  {
    icon: Shuffle,
    title: "2. Our AI calls at random times",
    text: "Morning, lunch hour, just before closing, after hours, Saturday. Each call plays a different kind of customer, so no location can coast on its best hour.",
  },
  {
    icon: FileAudio,
    title: "3. Every call is recorded, transcribed and scored",
    text: "Did anyone pick up? How many rings? Did they offer an appointment, or just say “call back tomorrow”? Did they capture a name and number so the lead wasn't lost?",
  },
  {
    icon: FileText,
    title: "4. Monday, you get one report",
    text: "One line per location, a score out of 100 for each, the best and worst calls to listen to yourself, and a rolling 4-week trend so you can see whether a location is improving.",
  },
  {
    icon: Wrench,
    title: "5. Then we fix what the report finds",
    text: "A location leaking after-hours calls gets Aspen — our AI receptionist, on the phone and face to face on your website — starting after hours, where she simply replaces voicemail. Staff get practice calls on exactly what the report caught.",
  },
];

const PERSONAS = [
  {
    title: "The price shopper",
    text: "Comparing you against the business down the street. Tests whether your team sells value or just reads a number.",
  },
  {
    title: "The hurried caller",
    text: "Needs help today and has no patience. Tests speed, clarity and whether anyone offers the soonest real opening.",
  },
  {
    title: "The emergency",
    text: "Something is broken, leaking or hurting right now. Tests urgency, calm and the path to a human.",
  },
  {
    title: "The ready-to-book customer",
    text: "Already decided. Tests whether your team actually books it — or lets a sure thing wander off.",
  },
  {
    title: "The AI assistant calling for its owner",
    text: "Personal AI assistants have started phoning businesses on their owners' behalf. Tests whether your team can handle the caller your customers are already sending.",
  },
];

const SCORECARD = [
  "Answered at all — or sent to voicemail",
  "Rings before pickup",
  "Greeting: business named, caller welcomed",
  "Caller understood on the first try",
  "Asked for the caller's name",
  "Asked for a callback number",
  "Offered an appointment or next step",
  "Tried to book it, not just quote it",
  "Correct, helpful answers about your services",
  "Warm, professional close — caller knows what happens next",
];

// SAMPLE Monday Report — fictional business, illustrative scores. This
// is a format example only; it is not a real customer's results.
const SAMPLE_ROWS = [
  { location: "Location A — Main St", answered: "9 of 10", offered: "8 of 10", score: 92 },
  { location: "Location B — Riverside", answered: "8 of 10", offered: "6 of 10", score: 81 },
  { location: "Location C — Northgate", answered: "6 of 10", offered: "3 of 10", score: 58 },
  { location: "Location D — Harbor", answered: "5 of 10", offered: "2 of 10", score: 47 },
];

const LOCATION_OPTIONS = ["1", "2–5", "6–10", "11–20", "20+"];

const looksLikeDomain = (value: string) => {
  const host = value
    .trim()
    .replace(/^(?:https?:\/\/)/i, "")
    .replace(/^www\./i, "")
    .split(/[/?#]/)[0];
  return /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/.test(host);
};

export default function SecretShopper() {
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [website, setWebsite] = useState("");
  const [locations, setLocations] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [smsConsent, setSmsConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!cleanEmail && !cleanPhone) {
      setError("Please give us an email address or a phone number so we can reply.");
      return;
    }
    if (website.trim() && !looksLikeDomain(website)) {
      setError("That website doesn't look right — a domain like yourbusiness.com is enough.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const websiteUrl = website.trim()
        ? `https://${website.trim().replace(/^(?:https?:\/\/)/i, "").replace(/\/+$/, "")}`
        : "";
      const businessWithLocations = locations
        ? `${businessName.trim()} — ${locations} location${locations === "1" ? "" : "s"}`
        : businessName.trim();
      const { data: leadId, error: rpcError } = await (supabase as any).rpc("create_demo_lead", {
        _business_name: businessWithLocations,
        _full_name: name.trim(),
        _phone: cleanPhone || null,
        _email: cleanEmail || null,
        _website_url: websiteUrl,
        _niche: "secret-shopper",
        _secondary_url: null,
        _scan_status: "secret-shopper-pilot",
      });
      if (rpcError) throw rpcError;
      if (!leadId) throw new Error("Pilot claim was not recorded");
      // Record the SMS checkbox choice on the lead, best-effort, exactly
      // like the homepage lead form and the /demo intake.
      try {
        const { error: consentError } = await (supabase as any).rpc("set_demo_lead_sms_consent", {
          _lead_id: leadId,
          _sms_consent: smsConsent,
        });
        if (consentError) console.error("Could not record SMS consent:", consentError);
      } catch (consentErr) {
        console.error("Could not record SMS consent:", consentErr);
      }
      setDone(true);
    } catch {
      setError("Something went wrong sending your claim. Please try again in a moment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-background">
      <LandingNavbar />

      {/* Hero */}
      <section className="container mx-auto px-4 sm:px-6 pt-14 pb-10 max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
          <PhoneCall className="h-3.5 w-3.5" /> New from AiHiddenLeads
        </div>
        <h1 className="mt-5 text-4xl sm:text-5xl font-bold tracking-tight text-foreground">
          AI Secret Shopper
        </h1>
        <p className="mt-3 text-xl text-foreground font-medium">
          We test how your locations answer the phone — so you find out before your customers do.
        </p>
        <p className="mt-4 text-lg text-muted-foreground">
          When you're standing in one shop, you hear your own phone answered well. You have no idea
          what happens at your other locations, at lunch, or at 7 in the evening. Our AI mystery
          caller tests every location, every week — and on Monday you get the report.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg">
            <a href="#claim">Claim your free pilot week</a>
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={() => window.dispatchEvent(new CustomEvent("open-homepage-aspen", { detail: { mode: "voice", start: true } }))}
          >
            Talk to Aspen about Secret Shopper
          </Button>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          Aspen is our AI spokesperson — tap and she'll explain Secret Shopper out loud,
          answer your questions, and help you claim the free pilot week.
        </p>
      </section>

      {/* Sourced stats */}
      <section className="container mx-auto px-4 sm:px-6 pb-12 max-w-4xl">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-border bg-card p-5 text-center">
            <p className="text-3xl font-extrabold text-primary">56%</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              of business calls reached a person, across more than 70 million calls tracked by Invoca.
              Almost half never reached a human.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 text-center">
            <p className="text-3xl font-extrabold text-primary">78%</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              of consumers say they have abandoned a business after an unanswered call
              (CallRail survey, 2025).
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 text-center">
            <p className="text-3xl font-extrabold text-primary">82%</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              say they would call a competitor if a business doesn't answer. The caller you miss
              doesn't wait — they dial the next name on the list.
            </p>
          </div>
        </div>
      </section>

      {/* Who it's for */}
      <section className="container mx-auto px-4 sm:px-6 pb-12 max-w-3xl">
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <Building2 className="h-6 w-6 text-primary" />
            <h2 className="text-2xl font-bold text-foreground">Who it's for</h2>
          </div>
          <p className="mt-3 text-muted-foreground leading-relaxed">
            Owners and operators with more than one location — dental and medical groups, auto
            shops, home-service branches, salons and spas, dealerships, franchise locations — anyone
            who can't personally hear how every location answers. A human mystery shopper costs
            about $75 for a single call, so most businesses test a few times a year. Our AI makes
            that same call for under $1, so every location can be tested every week. Single-location
            businesses can use it too: more test calls to your one number, at the hours you're
            not there.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="container mx-auto px-4 sm:px-6 pb-12 max-w-4xl">
        <h2 className="text-2xl font-bold text-foreground text-center">How it works</h2>
        <div className="mt-8 space-y-4">
          {STEPS.map((step) => (
            <div key={step.title} className="rounded-2xl border border-border bg-card p-5 sm:p-6 flex gap-4">
              <step.icon className="h-6 w-6 text-primary shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-foreground">{step.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{step.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Personas */}
      <section className="container mx-auto px-4 sm:px-6 pb-12 max-w-4xl">
        <h2 className="text-2xl font-bold text-foreground text-center">5 callers, 5 different tests</h2>
        <p className="mt-2 text-sm text-muted-foreground text-center">
          The same script every time would only prove your team can pass one test. Real callers
          aren't like that — so ours aren't either.
        </p>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {PERSONAS.map((persona) => (
            <div key={persona.title} className="rounded-2xl border border-border bg-card p-5">
              <h3 className="font-semibold text-foreground">{persona.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{persona.text}</p>
            </div>
          ))}
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
            <Bot className="h-6 w-6 text-primary" />
            <h3 className="mt-3 font-semibold text-foreground">Random times, every week</h3>
            <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
              Calls land at different times and on different days, including after hours — the
              hours where Invoca's numbers say almost half of calls never reach a person at all.
            </p>
          </div>
        </div>
      </section>

      {/* Scorecard */}
      <section className="container mx-auto px-4 sm:px-6 pb-12 max-w-4xl">
        <h2 className="text-2xl font-bold text-foreground text-center">The 10-point scorecard</h2>
        <p className="mt-2 text-sm text-muted-foreground text-center">
          Agreed with you before the first call. Every call is graded on the same 10 points, so
          locations are compared fairly — and week over week, so are you.
        </p>
        <div className="mt-8 grid sm:grid-cols-2 gap-3">
          {SCORECARD.map((item, i) => (
            <div key={item} className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                {i + 1}
              </span>
              <p className="text-sm text-foreground">{item}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sample Monday Report */}
      <section className="container mx-auto px-4 sm:px-6 pb-12 max-w-4xl">
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-bold text-foreground">The Monday Report</h2>
            <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
              Sample
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            SAMPLE — a fictional business with illustrative scores, so you can see the format.
            This is not a real customer's results.
          </p>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Location</th>
                  <th className="py-2 pr-3 font-medium">Calls answered</th>
                  <th className="py-2 pr-3 font-medium">Appointment offered</th>
                  <th className="py-2 font-medium">Score / 100</th>
                </tr>
              </thead>
              <tbody>
                {SAMPLE_ROWS.map((row) => (
                  <tr key={row.location} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3 font-medium text-foreground">{row.location}</td>
                    <td className="py-2.5 pr-3 text-muted-foreground">{row.answered}</td>
                    <td className="py-2.5 pr-3 text-muted-foreground">{row.offered}</td>
                    <td className="py-2.5 font-bold text-foreground">{row.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
            Your real report adds the recordings and transcripts behind every score, the best and
            worst call of the week, and the rolling 4-week trend per location — plus, using your
            own average job value, what the missed bookings are worth.
          </p>
        </div>
      </section>

      {/* Pricing */}
      <section className="container mx-auto px-4 sm:px-6 pb-12 max-w-4xl">
        <h2 className="text-2xl font-bold text-foreground text-center">Pricing</h2>
        <div className="mt-8 grid md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-primary/40 bg-primary/5 p-6">
            <Clock3 className="h-6 w-6 text-primary" />
            <h3 className="mt-3 font-semibold text-foreground">Free pilot week</h3>
            <p className="mt-2 text-3xl font-extrabold text-primary">$0</p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              We shop all your locations intensively — 10 test calls per location — and deliver
              your first Monday Report free. The report sells the plan, or it doesn't. No card,
              no obligation.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-6">
            <DollarSign className="h-6 w-6 text-primary" />
            <h3 className="mt-3 font-semibold text-foreground">Per location</h3>
            <p className="mt-2 text-3xl font-extrabold text-primary">
              $49<span className="text-base font-semibold text-muted-foreground"> /location/month</span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              About 1 test call per location per week at rotating times and personas, the Monday
              Report every week, and the rolling 4-week trend. A 6-location business pays
              $294/month for roughly 24 test calls and 4 reports.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-6">
            <Building2 className="h-6 w-6 text-primary" />
            <h3 className="mt-3 font-semibold text-foreground">Single location</h3>
            <p className="mt-2 text-3xl font-extrabold text-primary">
              $99<span className="text-base font-semibold text-muted-foreground"> /month minimum</span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              One location? The $99/month minimum covers a fuller testing rhythm on your single
              number — different personas, different hours, including the after-hours calls
              you're not there to hear.
            </p>
          </div>
        </div>
        <p className="mt-5 text-center text-sm text-muted-foreground">
          For comparison: a human mystery-shopping call costs about <strong className="text-foreground">$75 each</strong>.
          An AI test call costs <strong className="text-foreground">under $1</strong> — which is why weekly
          testing is finally affordable. Secret Shopper is an add-on service; it works alongside
          any of our <Link to="/plans" className="text-primary font-medium hover:underline">receptionist plans</Link>,
          and it's how most owners find the leak before they buy the fix.
        </p>
      </section>

      {/* Guardrails */}
      <section className="container mx-auto px-4 sm:px-6 pb-12 max-w-3xl">
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-6 w-6 text-primary" />
            <h2 className="text-2xl font-bold text-foreground">The rules we work by</h2>
          </div>
          <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground leading-relaxed">
            <li className="flex gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
              <span><strong className="text-foreground">Your locations only.</strong> We only ever test locations whose owner signed up for the service. Nothing is called before you approve the locations and the checklist.</span>
            </li>
            <li className="flex gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
              <span><strong className="text-foreground">No competitor spying.</strong> Secret Shopper never calls your competitors. It exists to show you your own phones, not anyone else's.</span>
            </li>
            <li className="flex gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
              <span><strong className="text-foreground">Consent and recording-law checks first.</strong> Before the first call, we confirm consent and check the call-recording rules for your state, and we test in the way those rules allow.</span>
            </li>
            <li className="flex gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
              <span><strong className="text-foreground">No fake bookings.</strong> Test calls are scored on whether your team offers the booking — the caller wraps up politely before taking a real slot on your calendar.</span>
            </li>
          </ul>
        </div>
      </section>

      {/* Claim form */}
      <section id="claim" className="container mx-auto px-4 sm:px-6 pb-14 max-w-xl scroll-mt-24">
        <h2 className="text-2xl font-bold text-foreground text-center">Claim your free pilot week</h2>
        <p className="mt-2 text-sm text-muted-foreground text-center">
          Tell us where to send the first report. We reply to confirm your locations and agree
          the checklist with you — no calls are placed until you sign off.
        </p>
        <div className="mt-6">
          {done ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
              <h3 className="mt-3 text-xl font-semibold text-foreground">Your pilot week is claimed</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                We'll reply to confirm your locations and agree your 10-point checklist. Only
                after you sign off does the first test call go out — and your first Monday
                Report follows the pilot week.
              </p>
              <p className="mt-4 text-sm text-muted-foreground">
                Want to see the fix in action while you wait?{" "}
                <Link to="/demo" className="text-primary font-medium hover:underline">
                  Try the free demo on your own website
                </Link>
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div>
                <label htmlFor="ss-name" className="text-sm font-medium text-foreground">
                  Your name <span className="text-destructive">*</span>
                </label>
                <Input
                  id="ss-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="mt-1.5"
                  required
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ss-business" className="text-sm font-medium text-foreground">
                    Business name
                  </label>
                  <Input
                    id="ss-business"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Your business"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="ss-locations" className="text-sm font-medium text-foreground">
                    How many locations?
                  </label>
                  <select
                    id="ss-locations"
                    value={locations}
                    onChange={(e) => setLocations(e.target.value)}
                    className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">Choose one…</option>
                    {LOCATION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="ss-website" className="text-sm font-medium text-foreground">
                  Business website <span className="text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="ss-website"
                  value={website}
                  onChange={(e) => setWebsite(sanitizeUrlInput(e.target.value))}
                  placeholder="yourbusiness.com"
                  className="mt-1.5"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ss-email" className="text-sm font-medium text-foreground">
                    Email address
                  </label>
                  <Input
                    id="ss-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@yourbusiness.com"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="ss-phone" className="text-sm font-medium text-foreground">
                    Phone <span className="text-muted-foreground">(optional)</span>
                  </label>
                  <Input
                    id="ss-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneNumber(e.target.value))}
                    placeholder="(954) 555-1234"
                    className="mt-1.5"
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Give us an email or a phone number — at least one — so we can reply.
              </p>
              <div className="flex items-start gap-2.5 text-left">
                <Checkbox
                  id="ss-sms-consent"
                  checked={smsConsent}
                  onCheckedChange={(value) => setSmsConsent(value === true)}
                  disabled={submitting}
                  aria-label="Optional: text me my verification code, demo notifications and follow-ups by SMS"
                  className="mt-0.5"
                />
                <div>
                  <label htmlFor="ss-sms-consent" className="cursor-pointer text-[11px] leading-snug text-muted-foreground">
                    {DEMO_SMS_CONSENT_LABEL}
                  </label>
                  <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                    <a href="/privacy" className="underline underline-offset-2">Privacy Policy</a> {" · "}
                    <a href="/terms" className="underline underline-offset-2">Terms</a>
                  </p>
                </div>
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending your claim…
                  </>
                ) : (
                  "Claim my free pilot week"
                )}
              </Button>
              <p className="flex items-start gap-1.5 text-left text-[10px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                <span>{DEMO_CONSENT_DISCLOSURE}</span>
              </p>
              <p className="text-xs text-muted-foreground text-center">
                Free pilot week. No card and no charge — paid plans start only if you say so
                after the first report.
              </p>
            </form>
          )}
        </div>
      </section>

      <Footer />
      {/* Aspen, live on this page — the same floating sales widget the
          homepage mounts (Index.tsx). Without this mount the
          'open-homepage-aspen' launchers have no listener and Aspen
          simply does not exist on the page (Ron's find, 2026-12-19). */}
      <AssistantErrorBoundary><GeminiAgentWidget floating /></AssistantErrorBoundary>
    </main>
  );
}
