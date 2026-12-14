// Article content for the /articles section — single source of truth,
// consumed by BOTH:
//  - scripts/seo-routes.mjs (prerender): builds each article's route entry
//    (head, Article + FAQPage JSON-LD, and the no-JS fallback, which prints
//    this exact body so a crawler without JavaScript reads the full text).
//  - src/lib/articles.ts (client): the React article pages render this
//    same body and FAQ, so the visible page, the fallback and the schema
//    can never drift (Google's schema == visible rule, same discipline as
//    the route Q&A sets in seo-routes.mjs).
//
// Keep this dependency-free plain JS so the build script can import it
// directly with node — no bundler, no new packages.
//
// Body blocks: { type: "lead" | "p" | "h2", text } renders a paragraph or
// heading; { type: "list", items } a bullet list; { type: "table", head,
// rows } a comparison table; { type: "stats" } the designed mid-article
// stat panel (the program's two approved statistics, rendered by both
// consumers — see ArticleStatPanel / seoBodyHtml). The `image` /
// `imageAlt` fields are OPTIONAL: an article without them renders
// cleanly with no image (the daily article cron publishes pieces whose
// hero image has not been made yet). Inline links inside text use the light
// convention [label](/path) and are rendered as real anchors by both
// consumers. Prices and plan facts are the site's verified ones; competitor
// prices are the published ones documented in the 2026-11-23 audit
// (~/workspace/seo/audit-rankings-competitors.md) — update them here only.

export const ARTICLES = [
  {
    slug: "ai-receptionist-cost",
    path: "/articles/ai-receptionist-cost",
    headline: "How Much Does an AI Receptionist Cost? (2026 Price Guide)",
    seoTitle: "How Much Does an AI Receptionist Cost? 2026 Price Guide | AI Hidden Leads",
    description:
      "Real 2026 prices for AI receptionists, answering services and human receptionists — published provider plans compared, the per-minute math, and exactly what AI Hidden Leads charges.",
    excerpt:
      "Published AI receptionist plans run $49–$299/mo. Here's how that compares with an answering service and a human receptionist — with the per-minute math done.",
    image: "/articles/ai-receptionist-cost.webp",
    imageAlt: "Aspen, the AI receptionist from AI Hidden Leads, smiling in a navy blazer",
    targetKeyword: "ai receptionist cost",
    datePublished: "2026-11-23",
    dateModified: "2026-11-23",
    body: [
      {
        type: "lead",
        text: "An AI receptionist costs $49–$299 per month, priced by the minutes or callers included. At AI Hidden Leads, Premium is $99/mo with 400 voice minutes included; Professional is $199/mo with 1,200 minutes. For scale: a full-time human receptionist costs several thousand dollars a month in salary alone, and an answering service charges a base fee plus a per-minute or per-call meter. Here is the breakdown.",
      },
      { type: "h2", text: "The three ways to pay for answered calls" },
      {
        type: "p",
        text: "Covering your phone has three shapes. You can employ a person — a set number of hours at a fixed salary. You can rent people by the minute from an answering service — flexible, but metered. Or you can subscribe to an AI receptionist: a flat monthly plan with a block of minutes included. The stickers aren't comparable until you compare what each covers — hours, call volume, and whether the work finishes during the call or arrives as a message.",
      },
      { type: "h2", text: "What a human receptionist costs" },
      {
        type: "p",
        text: "A full-time in-house receptionist runs $2,800–$3,800 a month in salary alone — before payroll taxes, benefits and sick-day cover. You get a real person at a desk during business hours: greeting walk-ins, handling office work, answering one call at a time. Calls that arrive at 7 PM, on weekends, or while that person is on the phone go to voicemail — and 82% of consumers say they would call a competitor if a business doesn't answer.",
      },
      {
        type: "p",
        text: "A part-time hire costs less, covers less.",
      },
      { type: "h2", text: "What an answering service costs" },
      {
        type: "p",
        text: "A traditional answering service combines a monthly base fee with a meter: around $1–$2 per minute, or a charge per call or per message, with after-hours and holiday surcharges on some plans. A quiet month is cheap; a busy month is not, and you can't know the bill because it scales with volume and talkativeness.",
      },
      {
        type: "p",
        text: "What the meter buys is message-taking: the operator follows a script, writes down the caller's name, number and reason, and passes it to you. The work — answering the question, booking the appointment — lands back on you as a callback. Some services can book into a shared calendar, but the deliverable is the message slip.",
      },
      { type: "h2", text: "What an AI receptionist costs" },
      {
        type: "p",
        text: "AI receptionists are sold as flat monthly plans with minutes (or, in Goodcall's case, callers) included. Published prices from the main small-business providers, checked November 2026:",
      },
      {
        type: "table",
        head: ["Provider", "Plan", "Price", "What's included"],
        rows: [
          ["Rosie", "Professional", "$49/mo", "250 minutes"],
          ["Goodcall", "Starter", "$79/mo", "100 unique customers — billed per customer, not per minute"],
          ["Frontdesk", "Business-in-a-Box", "$99/mo", "200 voice minutes; overage at $0.25/min"],
          ["AI Hidden Leads", "Premium", "$99/mo", "400 voice minutes, website chat, up to 50 B2B prospects/mo"],
          ["Rosie", "Scale", "$149/mo", "1,000 minutes; booking and live transfers start at this tier"],
          ["AI Hidden Leads", "Professional", "$199/mo", "1,200 voice minutes, website chat, up to 100 B2B prospects/mo"],
          ["Rosie", "Growth", "$299/mo", "2,000 minutes"],
        ],
      },
      {
        type: "p",
        text: "The shape matters as much as the number: per-minute plans punish a busy month, per-customer pricing is hard to compare until you know your caller count, and included minutes only help if the plan also does the work you need.",
      },
      { type: "stats" },
      { type: "h2", text: "Do the per-minute math before you compare stickers" },
      {
        type: "p",
        text: "The fair comparison is cost per included minute — price divided by the minutes in the block — plus what happens when you run past it:",
      },
      {
        type: "list",
        items: [
          "AI Hidden Leads Premium: $99 ÷ 400 minutes ≈ 25¢ per included minute. Professional: $199 ÷ 1,200 ≈ 17¢.",
          "Frontdesk: $99 ÷ 200 minutes ≈ 50¢ per included minute, then 25¢/min in overage.",
          "Rosie: $49 ÷ 250 ≈ 20¢; $149 ÷ 1,000 ≈ 15¢; $299 ÷ 2,000 ≈ 15¢ — strong raw per-minute math at the higher tiers.",
          "Goodcall prices per unique customer instead (79¢ each on Starter), which suits short calls and penalizes nothing for a long one.",
        ],
      },
      {
        type: "p",
        text: "On per-minute math alone, some high-tier plans run lower than ours. What differs is the bundle: whether the plan also answers on your website by voice and chat, appears as a video avatar, books into your calendar, and includes prospect generation. Compare the bundle, at your call volume — not the cheapest line in the table.",
      },
      { type: "h2", text: "What AI Hidden Leads charges — exactly" },
      {
        type: "p",
        text: "Premium is $99/mo — the permanent price — with 400 voice minutes, website chat, and up to 50 B2B prospects included (no specific count is guaranteed). Professional is $199/mo with 1,200 minutes and up to 100 prospects. Aspen's [live video avatar](/articles/ai-receptionist-with-video-avatar) is an optional add-on at $79/mo on any plan, and its first month is free; the voice receptionist works without it. The standard $199 setup fee is waived this month. There are no per-message fees, and Aspen answers 24/7 — nights, weekends and holidays — for the same flat price.",
      },
      { type: "h2", text: "Which option fits your business?" },
      {
        type: "p",
        text: "If you get a handful of calls a week, a basic answering service can be the cheapest honest option. If calls are your lifeline and need to end in a booked appointment, the flat AI plan wins on math and coverage — it answers instantly and finishes the booking during the call. And if you need a physical presence greeting walk-ins, that's a human's job; no software replaces it.",
      },
      {
        type: "p",
        text: "The fastest way to price it: watch it work: the [free live demo](/demo) puts Aspen on your website in 2 minutes. The [plans page](/plans) shows what is in each tier, and [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) covers how the two differ beyond price.",
      },
      {
        type: "p",
        text: "Deciding between software and a person? [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) does that math, [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) covers the human remote option, and the [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists the tests to run before you choose, plus the [Smith.ai comparison](/articles/aihiddenleads-vs-smith-ai), the [Rosie comparison](/articles/aihiddenleads-vs-rosie), and the [Goodcall comparison](/articles/aihiddenleads-vs-goodcall).",
      },
      {
        type: "p",
        text: "[Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — answered head-on.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "How much does an AI receptionist cost per month?",
        a: "Most small-business AI receptionists run $49–$299/mo depending on the minutes included. At AI Hidden Leads, Premium is $99/mo with 400 voice minutes included and Professional is $199/mo with 1,200 minutes. The live video avatar is an optional add-on at $79/mo whose first month is free, and the setup fee is waived this month.",
      },
      {
        q: "Is an AI receptionist cheaper than an answering service?",
        a: "It depends on your call volume. An answering service adds per-minute or per-call charges on top of a base fee, so a busy month costs more and the bill is hard to predict. An AI receptionist is a flat plan with minutes included. For a handful of calls a month, a basic answering service can be cheaper; once you field calls daily, the flat AI plan wins — and it books the appointment during the call instead of taking a message.",
      },
      {
        q: "How much does a human receptionist cost compared with an AI receptionist?",
        a: "A full-time human receptionist costs $2,800–$3,800 a month in salary alone, before payroll taxes, benefits and time-off coverage — and one person takes one call at a time, during business hours. An AI receptionist at $99/mo answers 24/7 and handles several calls at once. It does not greet walk-ins or do office work; they are different tools, and many businesses use the AI for the phones and a human for the office.",
      },
      {
        q: "Are there per-minute or per-message charges on top of the plan?",
        a: "At AI Hidden Leads there are no per-message fees. Each plan includes a block of voice minutes — 400 on Premium, 1,200 on Professional — and if your call volume regularly runs past your block, moving up a tier beats a meter running in the background.",
      },
      {
        q: "Is there a setup fee?",
        a: "The standard setup fee is $199, and it is waived this month. Setup includes training Aspen on your website, services and prices, connecting your calendar for bookings, and configuring call transfers to your phone.",
      },
    ],
  },
];

ARTICLES.push(
  {
    slug: "ai-receptionist-vs-answering-service",
    path: "/articles/ai-receptionist-vs-answering-service",
    headline: "AI Receptionist vs Answering Service: What's the Difference?",
    seoTitle: "AI Receptionist vs Answering Service: What's the Difference? | AI Hidden Leads",
    description:
      "An answering service rents you people who take messages; an AI receptionist answers instantly and finishes the work in the call. An honest side-by-side — including where humans are genuinely better.",
    excerpt:
      "One rents you people who take messages. The other answers instantly and books the appointment during the call. The honest side-by-side, including where humans win.",
    image: "/articles/ai-receptionist-vs-answering-service.webp",
    imageAlt: "Dave, a marina service manager, standing in front of the boats at his marina",
    targetKeyword: "ai receptionist vs answering service",
    datePublished: "2026-11-23",
    dateModified: "2026-11-23",
    body: [
      {
        type: "lead",
        text: "An answering service employs people who take your calls and pass you messages. An AI receptionist is software that answers instantly, follows your script on every call, and does the work during the call — answering questions, booking the appointment, and sending you a summary. Neither is better in the abstract; the right choice depends on the calls you get. Here is the side-by-side.",
      },
      { type: "h2", text: "What an answering service actually does" },
      {
        type: "p",
        text: "You forward your line to a call center, where operators follow your script. They greet the caller, write down name, number and reason, and deliver it by text, email or an app. Some services can patch a caller through to you, or book into a shared calendar — but the deliverable is the message slip, and the work waits for your callback. Quality is human: a good operator brings judgment to an odd request; a tired one may not. You pay a base fee plus a meter — per minute, per call or per message.",
      },
      { type: "h2", text: "What an AI receptionist actually does" },
      {
        type: "p",
        text: "An AI receptionist answers on the first ring, at any hour, and is trained on your business — your website, services, prices and way of working. It holds a conversation: answering questions, qualifying the caller, booking the appointment into your calendar, and sending confirmations and reminders. When a call needs you, it can transfer the caller to your phone. After every call you get a summary and the transcript. It performs the same way on the first call of the day and the fiftieth, and it can handle several callers at once — no queue, no hold music, no voicemail. At AI Hidden Leads the price is one flat monthly plan with minutes included, not a meter on every message.",
      },
      { type: "h2", text: "Side by side" },
      {
        type: "table",
        head: ["", "Answering service", "AI receptionist"],
        rows: [
          ["Who answers", "Human operators at a call center", "Software — at AI Hidden Leads, Aspen, by phone and on your website"],
          ["Speed to answer", "After a queue; varies with the center's load", "Instantly, on the first ring"],
          ["Hours", "24/7 available; after-hours surcharges are common", "24/7 included in the plan"],
          ["Consistency", "Varies by operator", "Same script, same answers, every call"],
          ["Booking appointments", "Usually message-taking; some book via a shared calendar", "Books into your calendar during the call"],
          ["Knowledge of your business", "A script and notes", "Trained on your website, services and prices"],
          ["Video presence", "None", "Optional live video avatar on your website"],
          ["After the call", "A message slip", "A summary and the full transcript"],
          ["Cost shape", "Base fee plus a per-minute or per-call meter", "Flat monthly plan with minutes included"],
          ["Simultaneous calls", "Limited by staffing", "Several callers at once"],
        ],
      },
      { type: "h2", text: "Where a human answering service is genuinely better" },
      {
        type: "p",
        text: "There are calls where a person is the right tool, and any honest comparison should say so:",
      },
      {
        type: "list",
        items: [
          "Sensitive situations — a distressed caller, a medical or legal matter with real nuance — where human judgment and empathy carry the call.",
          "Highly unusual requests that fall outside any script and need improvisation or negotiation.",
          "Callers who strongly prefer a person and will disengage from anything else.",
          "Complex coordination across several people, where the 'receptionist' is really doing case management.",
        ],
      },
      {
        type: "p",
        text: "If most calls look like that, hire the humans. Most small-business calls are hours, prices, availability and booking — there, the differences run the other way.",
      },
      { type: "stats" },
      { type: "h2", text: "Where an AI receptionist wins" },
      {
        type: "list",
        items: [
          "Nobody reaches voicemail. 82% of consumers say they would call a competitor if a business doesn't answer — an AI answers every call, instantly, including nights and weekends.",
          "The work finishes in the call. The appointment is booked and confirmed before the caller hangs up, instead of starting a callback chain.",
          "The cost is predictable. One flat plan with minutes included, instead of a meter that makes your busiest month the priciest.",
          "It never has a bad day. The greeting, the questions and the follow-through are identical on every call.",
          "It scales for free. A sudden rush — an ad working, a storm, a seasonal spike — is just more simultaneous calls, not a staffing problem.",
        ],
      },
      { type: "h2", text: "The hybrid most owners actually want" },
      {
        type: "p",
        text: "For most businesses the answer is both: the AI answers first — instantly, around the clock — handles the routine majority end to end, and transfers the calls that need a human to you or your team, with a summary of what was said. You keep the judgment where it matters and stop paying human rates, and human attention, for 'what time do you close?' That is how Aspen is configured at AI Hidden Leads: she answers, books and qualifies, and a caller who needs you gets you.",
      },
      { type: "h2", text: "What about cost?" },
      {
        type: "p",
        text: "The answering service's meter means your bill grows with every minute of talk; the AI plan is flat with a block of minutes included. Which is cheaper depends on your volume — we did the math, with published prices from the main providers, in our [2026 AI receptionist price guide](/articles/ai-receptionist-cost).",
      },
      {
        type: "p",
        text: "To hear the difference, watch Aspen work on your website in the [free live demo](/demo) — about 2 minutes, nothing installed — or read about the version of her visitors can see in [What is an AI receptionist with a video avatar?](/articles/ai-receptionist-with-video-avatar)",
      },
      {
        type: "p",
        text: "Two comparisons owners ask about next: [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist), if the alternative is an employee, and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist), for a remote human service. Comparing AI providers themselves? The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists what to test, and three comparisons work through specific pairings: [AiHiddenLeads vs Smith.ai](/articles/aihiddenleads-vs-smith-ai), [AiHiddenLeads vs Rosie](/articles/aihiddenleads-vs-rosie), and [AiHiddenLeads vs Goodcall](/articles/aihiddenleads-vs-goodcall).",
      },
      {
        type: "p",
        text: "[Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — answered head-on.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [missed-call costs](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "What is the difference between an AI receptionist and an answering service?",
        a: "An answering service has people at a call center take your calls and pass you messages, billed as a base fee plus a per-minute or per-call meter. An AI receptionist is software that answers instantly, 24/7, and does the work during the call — answering questions from your business knowledge, booking the appointment into your calendar, and sending you a summary with the transcript — for one flat monthly plan with minutes included.",
      },
      {
        q: "Can an AI receptionist book appointments, or does it just take messages?",
        a: "It books. An AI receptionist like Aspen checks your real calendar availability during the call, books the appointment, and sends the confirmation and reminders — the caller hangs up with the appointment made, not with a promise that someone will call back. Taking a message is what it does only when a caller asks for a callback.",
      },
      {
        q: "Will callers know they are talking to an AI?",
        a: "Yes — Aspen is presented as your AI assistant, never as a human employee. The conversation itself is a normal spoken conversation: callers ask their questions, get real answers drawn from your business's own information, and get their appointment booked. Her identity is never hidden; it is also rarely the point, because the caller's problem got solved.",
      },
      {
        q: "Is an answering service better for sensitive calls?",
        a: "It can be. Distressed callers and matters needing real human judgment are where people shine, and an honest provider will say so. Most businesses handle this with a hybrid: the AI receptionist answers first and handles the routine calls end to end, and transfers sensitive or complex calls to a human — at AI Hidden Leads, to your phone, with a summary first.",
      },
      {
        q: "Which is cheaper, an AI receptionist or an answering service?",
        a: "It depends on call volume. An answering service's base-plus-meter pricing can be cheaper if you receive very few calls; the meter grows with every busy month. An AI receptionist is a flat plan — at AI Hidden Leads, $99/mo with 400 minutes included — so heavy months cost the same as quiet ones. Our price guide works through the math with published provider prices.",
      },
    ],
  },
  {
    slug: "ai-receptionist-with-video-avatar",
    path: "/articles/ai-receptionist-with-video-avatar",
    headline: "What Is an AI Receptionist With a Video Avatar?",
    seoTitle: "What Is an AI Receptionist With a Video Avatar? | AI Hidden Leads",
    description:
      "An AI receptionist with a video avatar answers your phone and appears live on your website as a talking, lip-synced person visitors can speak with. How it works, who it's for, and what to check before buying.",
    excerpt:
      "It's an AI receptionist you can see: the same AI that answers your phone appears live on your website as a talking person your visitors can speak with. Here's how it works.",
    image: "/articles/ai-receptionist-with-video-avatar.webp",
    imageAlt: "Aspen, the AI receptionist, appearing on screen as a live video avatar",
    targetKeyword: "ai receptionist with video avatar",
    datePublished: "2026-11-23",
    dateModified: "2026-11-23",
    body: [
      {
        type: "lead",
        text: "An AI receptionist with a video avatar is an AI receptionist you can see. The same AI that answers your business phone also appears on your website as a live, lip-synced video person — at AI Hidden Leads, she's called Aspen — who greets visitors by voice and chat, answers questions about your business, and books appointments. Instead of reading your pages and leaving, visitors have a conversation, and the ones who were never going to fill out a form become leads.",
      },
      { type: "h2", text: "How it works on your website" },
      {
        type: "p",
        text: "Nothing is installed by the visitor; the avatar runs right in the browser, on a phone or a computer. The flow is simple:",
      },
      {
        type: "list",
        items: [
          "A visitor lands on your website and taps to talk — or just starts chatting, if they'd rather type.",
          "The avatar greets them by voice, face to face, and asks what they need.",
          "It answers from your own business's knowledge — your services, your prices, your hours, your way of doing things — because it was trained on your website and the details you give it.",
          "It books the appointment into your calendar, or captures the inquiry with the visitor's details.",
          "You get a summary of the conversation, and the lead, without having been anywhere near your phone.",
        ],
      },
      {
        type: "p",
        text: "That matters because most website visitors never call and never submit a form — they look, and they leave. 78% of customers have abandoned a business after an unanswered call; the website version of the same problem is the silent exit. A face that greets people in the first seconds gives them someone to ask, in the moment they were deciding.",
      },
      { type: "h2", text: "How it works on your phone" },
      {
        type: "p",
        text: "The avatar is the visible half of one AI receptionist, not a separate gadget. The same AI answers your business line around the clock — voice only, as any phone call is — with the same knowledge of your business. She answers questions, books appointments, sends you a summary and transcript after every call, and can transfer a caller straight to you when a human is needed. One system learns your business once and covers both front doors: the website and the phone.",
      },
      { type: "h2", text: "Not a chatbot, and not a recorded video" },
      {
        type: "p",
        text: "A chatbot is a text box: the visitor types, and too often gets a decision tree that ends at 'please call us.' A recorded video is a one-way presentation — polished, but it can't hear a question, let alone answer one about your prices. A live video avatar is a real-time conversation. Visitors can interrupt, ask follow-ups, and get answers drawn from your business's own information, spoken naturally by a person they can see. The face is not decoration; it's what makes people actually start the conversation.",
      },
      { type: "stats" },
      { type: "h2", text: "Who it's for" },
      {
        type: "list",
        items: [
          "Service businesses that live on booked appointments — home services, clinics, salons, professional firms — where a website visitor is one question away from booking.",
          "Owners and small teams who can't answer while they're doing the work, and whose website gets visits they never hear about.",
          "Businesses with after-hours demand: the visitor at 9 PM gets a conversation, not a contact form.",
          "Anyone whose competitors' websites talk back — and whose own still sits silent.",
        ],
      },
      { type: "h2", text: "What to check before you buy one" },
      {
        type: "list",
        items: [
          "Does it learn YOUR business — your site, services and prices — or give generic answers with your logo on top?",
          "Does it book real appointments into your calendar, or does it just chat and take messages?",
          "Does the same AI answer your phone line, or is the avatar website-only, leaving your calls uncovered?",
          "Can visitors speak, or must they type? Does it work in a phone browser with nothing to install?",
          "What does the avatar cost on top of the voice plan — some providers bundle it, others charge it as an add-on — and can you switch it off?",
          "Can you try it on your own website, with your own content, before you pay anything?",
        ],
      },
      { type: "h2", text: "What it costs" },
      {
        type: "p",
        text: "At AI Hidden Leads the voice receptionist comes first: Premium is $99/mo with 400 voice minutes included. The live video avatar is an optional add-on at $79/mo on any plan, and its first month is free — so you can run Aspen with her face on your website for a month and keep her only if she's earning it. The standard setup fee is waived this month. Our [2026 price guide](/articles/ai-receptionist-cost) compares the whole market, and the [comparison with a traditional answering service](/articles/ai-receptionist-vs-answering-service) covers the phone side in depth.",
      },
      {
        type: "p",
        text: "The honest test is your own website: in the [free live demo](/demo), Aspen builds a simulation on a preview of your actual site — your pages, your services — in about 2 minutes. Nothing is installed and nothing on your site changes. Watch her greet a visitor the way she would greet yours, then decide.",
      },
      {
        type: "p",
        text: "Comparing the alternatives first? [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) does the employee math, [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) covers remote human services, and the [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists the tests any provider — us included — should pass. Three pairings worked through in full: [AiHiddenLeads vs Smith.ai](/articles/aihiddenleads-vs-smith-ai), [AiHiddenLeads vs Rosie](/articles/aihiddenleads-vs-rosie), and [AiHiddenLeads vs Goodcall](/articles/aihiddenleads-vs-goodcall).",
      },
      {
        type: "p",
        text: "[Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — answered head-on.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Is the video avatar a real person?",
        a: "No. Aspen is a live, lip-synced AI video avatar — a generated person who speaks and responds in real time. She is presented as your AI assistant, never as a human employee, and visitors are talking with an AI that has been trained on your business's own information.",
      },
      {
        q: "Do website visitors have to type, or can they talk?",
        a: "They can talk. Visitors speak by voice, face to face with the avatar, or use text chat if they prefer — both run right in the browser on a phone or computer, with nothing to install or download.",
      },
      {
        q: "Does the avatar also answer my business phone calls?",
        a: "Yes. The avatar is the website face of the same AI receptionist: she answers your business line 24/7 by voice, answers questions from your business's knowledge, books appointments into your calendar, sends you a summary and transcript after every call, and can transfer a caller straight to you.",
      },
      {
        q: "What does an AI receptionist with a video avatar cost?",
        a: "At AI Hidden Leads, the AI receptionist is $99/mo for Premium with 400 voice minutes included, and the live video avatar is an optional add-on at $79/mo whose first month is free — the voice receptionist works fully without it. The standard setup fee is waived this month. Other providers price the avatar differently; our price guide compares the published plans.",
      },
      {
        q: "Can I see it working on my own website before I pay?",
        a: "Yes. The free live demo builds a simulation of Aspen on a preview of your actual website — your pages and services — in about 2 minutes. Nothing is installed and nothing on your live site changes; it is a mock-up built from your public pages so you can judge the real thing before spending anything.",
      },
    ],
  },
);

// Batch 2 (2026-11-23): the employee comparison, the human-remote
// comparison, and the buyer's checklist — articles 4–6 of the 24-article
// program. Same discipline as batch 1: published competitor facts only
// (from the articles above), the site's verified plan facts, and the
// homepage's own 82%/78% statistics as the only performance numbers.
ARTICLES.push(
  {
    slug: "ai-receptionist-vs-hiring-a-receptionist",
    path: "/articles/ai-receptionist-vs-hiring-a-receptionist",
    headline: "AI Receptionist vs Hiring a Receptionist: The Real Math",
    seoTitle: "AI Receptionist vs Hiring a Receptionist: The Real Math | AI Hidden Leads",
    description:
      "A full-time receptionist costs $2,800–$3,800/mo in salary alone; an AI receptionist plan is $99/mo. The full cost stack, the coverage math, and an honest account of what a great human hire still does better.",
    excerpt:
      "Salary alone runs $2,800–$3,800 a month for a full-time receptionist — before taxes, benefits and one sick day. Here's the full cost stack next to a $99/mo AI plan, and where each one honestly wins.",
    image: "/articles/ai-receptionist-vs-hiring-a-receptionist.webp",
    imageAlt: "An empty receptionist desk in a bright office, a desk phone waiting unanswered",
    targetKeyword: "ai receptionist vs hiring a receptionist",
    datePublished: "2026-11-23",
    dateModified: "2026-11-23",
    body: [
      {
        type: "lead",
        text: "A full-time receptionist commonly costs about $2,800–$3,800 a month in salary alone — $33,600–$45,600 a year — before payroll taxes, benefits, equipment, and sick days. An AI receptionist at AI Hidden Leads costs $99/mo for Premium with 400 voice minutes included. But the sticker gap is not the whole comparison: a great human hire does things no software can, and the AI covers hours and call volumes no single hire can. This is the real math, both ways.",
      },
      { type: "h2", text: "The full cost of hiring a receptionist" },
      {
        type: "p",
        text: "The salary line is the one everyone quotes, and it is only the start of the stack. Payroll taxes and benefits sit on top of it. So do the desk, the computer and the phone. So does the time you spend recruiting, interviewing and training — and the day the person calls in sick, takes a vacation, or resigns and takes everything they learned about your callers with them. During every one of those gaps, your phone goes back to voicemail, and 82% of consumers say they would call a competitor if a business doesn't answer.",
      },
      {
        type: "table",
        head: ["", "Hiring a receptionist", "AI receptionist (AI Hidden Leads)"],
        rows: [
          ["Monthly cost", "$2,800–$3,800 in salary alone", "Premium $99/mo · Professional $199/mo · Platinum $349/mo"],
          ["Hours covered", "One shift, business hours", "24/7 — nights, weekends and holidays"],
          ["Calls at once", "One conversation at a time", "Several callers at the same moment"],
          ["Sick days and vacation", "Uncovered, or covered by paying twice", "No coverage gaps"],
          ["Turnover", "Rehire and retrain when they leave", "Nothing to rehire"],
          ["Greets walk-ins", "Yes — a real person at your desk", "No"],
          ["Office work between calls", "Yes", "No"],
          ["After every call", "Notes, if they take them", "A summary and the full transcript"],
        ],
      },
      { type: "h2", text: "What the AI plan costs, exactly" },
      {
        type: "p",
        text: "Premium is $99/mo — the permanent price — with 400 voice minutes, website chat, and up to 50 B2B prospects per month included (no specific count is guaranteed). Professional is $199/mo with 1,200 minutes; Platinum is $349/mo with 2,500. That is $1,188 a year for Premium against $33,600–$45,600 a year in salary alone for the hire. Aspen's [live video avatar](/articles/ai-receptionist-with-video-avatar) is an optional add-on at $79/mo on any plan, its first month free; the standard $199 setup fee is waived this month. Our [price guide](/articles/ai-receptionist-cost) puts these numbers next to the rest of the market.",
      },
      { type: "h2", text: "The coverage math nobody puts on the invoice" },
      {
        type: "p",
        text: "A hire buys you one person, in one place, for one shift, having one conversation at a time. Calls that arrive at 7 PM, on a Sunday, during lunch, or while your receptionist is already talking to someone else do not get a worse receptionist — they get voicemail. For many service businesses, those are exactly the calls that matter: the homeowner with a leak searches and dials after dinner, not at 10 AM. The AI answers every one of them, instantly, at the same flat price — and when two people call at once, both get answered.",
      },
      { type: "stats" },
      { type: "h2", text: "What a great human hire does better" },
      {
        type: "p",
        text: "Honesty matters here, because a good receptionist is valuable in ways software is not:",
      },
      {
        type: "list",
        items: [
          "Judgment. A person reads a situation — the upset caller, the odd request, the call that is really three problems in a trench coat — and improvises.",
          "Relationships. Regulars who call every week get a human who knows their name, their history and their preferences.",
          "Physical presence. Greeting walk-ins, receiving packages, keeping an office running — no software does any of this.",
          "Real office work between calls: filing, data entry, chasing paperwork, the hundred small tasks a front desk absorbs.",
        ],
      },
      {
        type: "p",
        text: "If your front desk is mostly that work, hire the person. The AI case rests on a narrower claim: most small-business phone calls are hours, prices, availability and booking — and for those, paying a full salary buys a lot of presence and very little extra call handling.",
      },
      { type: "h2", text: "Where the AI wins" },
      {
        type: "list",
        items: [
          "It answers at 2 AM for the same price as 2 PM. Nights, weekends and holidays are included, not covered by overtime or not covered at all.",
          "It never resigns, never calls in sick, and never needs retraining when your prices change — you update its knowledge once.",
          "It finishes the work in the call: the appointment is booked into your calendar and confirmed before the caller hangs up.",
          "It scales with your busiest day. A rush of calls is just more simultaneous conversations, not a staffing emergency.",
          "The cost is a rounding error next to a salary — which frees the hire you do make to be about the office, not the phone.",
        ],
      },
      { type: "h2", text: "The answer most owners land on" },
      {
        type: "p",
        text: "Both, divided by job. Keep the human for the office — the walk-ins, the regulars, the judgment calls — and let the AI take the phones: first answer, after-hours, overflow when your person is busy, and the routine booking calls end to end. When a call needs a human, Aspen transfers it straight to your phone with a summary of what was said. That is also why the [comparison with an answering service](/articles/ai-receptionist-vs-answering-service) and the [one with a virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) are worth reading — the four options divide the work differently.",
      },
      {
        type: "p",
        text: "Run the math against your call volume, then watch the AI work before you decide: the [free live demo](/demo) puts Aspen on your own website in about 2 minutes, and the [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists the tests any provider should pass. Comparing AI providers head to head? See [AiHiddenLeads vs Smith.ai](/articles/aihiddenleads-vs-smith-ai), [AiHiddenLeads vs Rosie](/articles/aihiddenleads-vs-rosie), and [AiHiddenLeads vs Goodcall](/articles/aihiddenleads-vs-goodcall).",
      },
      {
        type: "p",
        text: "[Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — answered head-on.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "How much cheaper is an AI receptionist than hiring a receptionist?",
        a: "A full-time receptionist commonly costs about $2,800–$3,800 a month in salary alone, before payroll taxes, benefits and time-off coverage. AI Hidden Leads Premium is $99/mo with 400 voice minutes included — $1,188 a year against $33,600–$45,600 a year in salary alone. The AI does not greet walk-ins or do office work, so the honest comparison is about who should answer the phones, not whether the two are the same job.",
      },
      {
        q: "Can an AI receptionist replace my receptionist?",
        a: "It can replace the phone part of the job: answering every call 24/7, answering questions from your business's own information, booking appointments into your calendar, and sending you a summary and transcript after each call. It cannot greet visitors, handle physical office work, or bring human judgment to a sensitive call — which is why many businesses keep a person for the office and let the AI cover the phones, the overflow and the after-hours calls.",
      },
      {
        q: "What happens to callers when a hired receptionist is sick or on vacation?",
        a: "Unless you pay for cover, the phone falls back to voicemail or to whoever is nearest — and 82% of consumers say they would call a competitor if a business doesn't answer. An AI receptionist has no sick days and no vacations; it answers the fiftieth call of a bad week exactly the way it answered the first.",
      },
      {
        q: "Does the AI get worse over time, or need retraining like a new hire?",
        a: "No. When your prices, hours or services change, you update its knowledge once and every call after that uses the new information. There is no turnover risk: the AI never resigns, so the knowledge your callers depend on never walks out the door.",
      },
      {
        q: "If I keep my receptionist, is there still a case for the AI?",
        a: "Yes — the coverage your hire cannot give you. One person covers one shift and one call at a time. The AI covers nights, weekends, holidays and the second simultaneous call, and transfers anything that needs a human straight to you or your team. At $99/mo with 400 minutes included, it is priced as coverage, not as a replacement.",
      },
    ],
  },
  {
    slug: "ai-receptionist-vs-virtual-receptionist",
    path: "/articles/ai-receptionist-vs-virtual-receptionist",
    headline: "AI Receptionist vs Virtual Receptionist: What's the Difference?",
    seoTitle: "AI Receptionist vs Virtual Receptionist: What's the Difference? | AI Hidden Leads",
    description:
      "A virtual receptionist is a real person working remotely who answers your phone; an AI receptionist is software that answers instantly, 24/7. Hours, knowledge, consistency and cost shapes compared — honestly.",
    excerpt:
      "Same job title, different worker: one is a real person at a remote desk, the other is software. How hours, knowledge, consistency and pricing really differ — and where the human is the right call.",
    image: "/articles/ai-receptionist-vs-virtual-receptionist.webp",
    imageAlt: "A virtual receptionist wearing a headset, working at a laptop in a home office",
    targetKeyword: "virtual receptionist ai",
    datePublished: "2026-11-23",
    dateModified: "2026-11-23",
    body: [
      {
        type: "lead",
        text: "A virtual receptionist is a real person, working remotely — usually for a receptionist service — who answers your phone in your business's name. An AI receptionist is software that does the same job: answering instantly, around the clock, trained on your business. The two share a job title and almost nothing else. Here is how they actually differ — in hours, knowledge, consistency and cost — and where each one is the right call.",
      },
      { type: "h2", text: "What a virtual receptionist is" },
      {
        type: "p",
        text: "Virtual receptionist services employ trained people who work from remote desks or call centers and answer for many businesses. You forward your line; a person greets your caller, follows your script and instructions, takes messages, often books appointments, and can patch a caller through to you. Plans are usually sold as a monthly bundle of minutes or calls, with overage billed per minute — the same metered shape as a [traditional answering service](/articles/ai-receptionist-vs-answering-service), with more receptionist skill on top. Business hours are the standard coverage; evenings and round-the-clock coverage exist, at higher tiers. The person answering your 2 PM call is unlikely to be the person who answered yesterday's — the service is a pool, and quality rides on training and turnover you don't control.",
      },
      { type: "h2", text: "What an AI receptionist is" },
      {
        type: "p",
        text: "An AI receptionist answers on the first ring, at any hour, and is trained on your business itself — your website, services, prices and way of working — rather than on a script card. It answers questions, qualifies callers, books the appointment into your calendar during the call, and sends you a summary and the full transcript afterwards. It gives the same answers on every call, handles several callers at the same moment, and transfers anyone who needs a human straight to your phone. At AI Hidden Leads, the same AI also appears on your website as a [live video avatar](/articles/ai-receptionist-with-video-avatar), so visitors can talk to a face instead of hunting for a phone number.",
      },
      { type: "h2", text: "Side by side" },
      {
        type: "table",
        head: ["", "Virtual receptionist", "AI receptionist"],
        rows: [
          ["Who answers", "A real person, remote, shared across many businesses", "Software — at AI Hidden Leads, Aspen, by phone and on your website"],
          ["Speed to answer", "Quick when staffed; queues at peak times", "Instantly, on the first ring"],
          ["Hours", "Business hours standard; 24/7 at higher tiers", "24/7 included in the plan"],
          ["Knowledge of your business", "Your script, notes and FAQs", "Trained on your website, services and prices"],
          ["Consistency", "Varies by person and by day", "The same answers, every call"],
          ["Booking appointments", "Often yes, into a shared calendar", "Into your calendar, during the call"],
          ["Cost shape", "Monthly bundle of minutes or calls; overage per minute", "Flat monthly plan with minutes included"],
          ["Simultaneous calls", "Limited by staffing", "Several callers at once"],
          ["On your website", "At most, a staffed chat widget", "Voice, chat and an optional live video avatar"],
        ],
      },
      { type: "h2", text: "Where the human virtual receptionist is the right call" },
      {
        type: "list",
        items: [
          "Sensitive calls — distressed callers, delicate matters — where a person's judgment and empathy carry the conversation.",
          "Callers who strongly prefer a human and will disengage from anything else; some audiences simply do.",
          "Unusual, multi-party coordination where the 'receptionist' is really doing case management.",
          "Businesses whose calls are mostly exceptions rather than routine questions and bookings.",
        ],
      },
      {
        type: "p",
        text: "If that describes your call mix, hire the humans — a good virtual receptionist service is a real service, and pretending otherwise would be a poor way to sell you software.",
      },
      { type: "stats" },
      { type: "h2", text: "Where the AI wins" },
      {
        type: "list",
        items: [
          "The 2 AM call costs the same as the 2 PM call. Round-the-clock coverage is the plan, not a premium tier.",
          "Nobody reaches voicemail while a pool is busy. 82% of consumers say they would call a competitor if a business doesn't answer; the AI answers every call instantly, several at once.",
          "Its knowledge is your whole business, not a script card — your services, your prices, your service area, in its own words, and updated the moment you change them.",
          "The bill is predictable: one flat plan with minutes included, instead of a bundle that meters your busiest month hardest.",
          "It also works your website — voice, chat and video — where a phone-only service never meets the visitors who never dial.",
        ],
      },
      { type: "h2", text: "A naming trap worth knowing" },
      {
        type: "p",
        text: "The labels are blurring: some services sold as 'virtual receptionists' now quietly use AI for part of the work, and some 'AI receptionists' route hard calls to human backup. Neither is automatically bad — the hybrid is often the sensible design — but you are entitled to know who actually answers your phone. Ask directly, and judge the answer. At AI Hidden Leads the answer is simple: Aspen, our AI, answers — presented as an AI assistant, never disguised as a human employee — and transfers to you when a person is needed.",
      },
      {
        type: "p",
        text: "Comparing the employee option instead? [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) does that math. Comparing AI providers against each other? The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists the tests to run, and the [2026 price guide](/articles/ai-receptionist-cost) compares published plans. Or skip the reading: the [free live demo](/demo) puts Aspen on your own website in about 2 minutes. Three provider pairings, worked through honestly: [AiHiddenLeads vs Smith.ai](/articles/aihiddenleads-vs-smith-ai), [AiHiddenLeads vs Rosie](/articles/aihiddenleads-vs-rosie), and [AiHiddenLeads vs Goodcall](/articles/aihiddenleads-vs-goodcall).",
      },
      {
        type: "p",
        text: "[Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — answered head-on.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Is a virtual receptionist a real person?",
        a: "Yes. A virtual receptionist is a real person who works remotely — usually for a receptionist service — and answers your phone in your business's name, following your script. An AI receptionist is software doing the same job: at AI Hidden Leads, Aspen answers instantly, 24/7, trained on your website, services and prices, and books appointments into your calendar during the call.",
      },
      {
        q: "Which is cheaper, a virtual receptionist or an AI receptionist?",
        a: "AI plans are usually the flatter, cheaper shape: AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and coverage is 24/7 at that price. Virtual receptionist services sell bundles of minutes or calls with per-minute overage, and round-the-clock human coverage sits at their higher tiers. At very low call volumes the shapes converge; the more calls and the more after-hours calls you get, the further the flat AI plan pulls ahead.",
      },
      {
        q: "Can a virtual receptionist book appointments like an AI can?",
        a: "Often, yes — many human virtual receptionist services book into a shared calendar. The differences are in the edges: the AI books against your real availability during the call itself, sends confirmations and reminders, and does it at any hour, while a human service's booking depends on the person on shift and the instructions they were given. Either way, ask any provider to demonstrate a real booking before you sign up.",
      },
      {
        q: "Will my callers prefer a human virtual receptionist?",
        a: "Some will, and for sensitive calls a human is genuinely better. But most callers judge the call by whether their problem got solved: answered instantly, question answered correctly, appointment booked. An AI that does those three things at 9 PM beats a warm human voice that takes a message for a callback tomorrow — and callers who do need a person can be transferred straight to you.",
      },
      {
        q: "How do I know if a 'virtual receptionist' service is actually AI?",
        a: "Ask who answers your phone, directly, and listen to the answer. The labels blur — some human services use AI for overflow, some AI services use human backup. It matters less than the terms: what is covered, at what hours, at what price, and what happens on a call the first line can't handle. Our own answer: Aspen, our AI assistant, answers — and she is never presented as a human.",
      },
    ],
  },
  {
    slug: "best-ai-receptionist-for-small-business",
    path: "/articles/best-ai-receptionist-for-small-business",
    headline: "Best AI Receptionist for Small Business: A Buyer's Checklist",
    seoTitle: "Best AI Receptionist for Small Business: A Buyer's Checklist | AI Hidden Leads",
    description:
      "There is no universal best AI receptionist — there is the one that passes your tests. The checklist: answer speed, business knowledge, booking, transfers, video presence and pricing traps, with published prices compared.",
    excerpt:
      "Skip the rankings list. The best AI receptionist is the one that passes your tests: a 9 PM call, your own prices, a real booking, a clean transfer. Here's the checklist, and the published prices.",
    image: "/articles/best-ai-receptionist-for-small-business.webp",
    imageAlt: "A small business owner at a desk, weighing his options beside a laptop and notebook",
    targetKeyword: "best ai receptionist for small business",
    datePublished: "2026-11-23",
    dateModified: "2026-11-23",
    body: [
      {
        type: "lead",
        text: "There is no universal 'best' AI receptionist — there is the one that passes your tests, on your calls, at your call volume. So instead of a ranking, here is the checklist small-business owners should run on any provider, us included: answer speed, real business knowledge, booking, transfers, website presence, and the pricing traps that only show up on the second invoice. Published prices from the main providers are compared along the way.",
      },
      { type: "h2", text: "The checklist: eight tests before you pay anyone" },
      {
        type: "list",
        items: [
          "Call it at the worst hour. Ring the provider's demo line at 9 PM on a Sunday. If it doesn't answer instantly then, it won't answer your customers then either — and after-hours is half the point.",
          "Ask it your own prices. A receptionist trained on your business answers from your services and price list. One that gives generic answers, or invents a number it shouldn't have, will do the same to your callers.",
          "Make it book. Have it schedule a real appointment against real availability, then check that the booking, the confirmation and the reminder actually exist.",
          "Make it hand off. Ask for a human mid-call. A good system transfers you cleanly, with a summary — it doesn't trap the caller in the bot to protect its statistics.",
          "Ask it something it shouldn't know. The honest answer is 'I don't know — let me take your number and have them call you.' A system that improvises facts about your business is a liability, not a feature.",
          "Check the website half. Does the same AI greet your website visitors by voice and chat — or is it phone-only while your site sits silent? Can visitors see it? A [live video avatar](/articles/ai-receptionist-with-video-avatar) changes how many visitors start a conversation at all.",
          "Read the pricing like a contract. Per-minute or per-customer? What is the overage rate? Which features are gated to higher tiers — booking and live transfers are the classic ones? Is there a setup fee, and is it waived?",
          "Run it on your own website before paying. A demo on the provider's polished sample site proves little. The honest test is your pages, your services, your prices.",
        ],
      },
      { type: "h2", text: "The shortlist, with published prices" },
      {
        type: "p",
        text: "The main small-business providers, at their published prices (checked November 2026 — confirm on each provider's site before buying):",
      },
      {
        type: "table",
        head: ["Provider", "Entry price", "What's included", "Pricing shape"],
        rows: [
          ["Rosie", "$49/mo", "250 minutes", "Per minute. Booking and live transfers start at the $149/mo tier (1,000 minutes)"],
          ["Goodcall", "$79/mo", "100 unique customers", "Per customer, not per minute — suits short calls"],
          ["Frontdesk", "$99/mo", "200 voice minutes", "Per minute; overage at $0.25/min"],
          ["AI Hidden Leads", "$99/mo", "400 voice minutes, website chat, up to 50 B2B prospects/mo", "Flat plan with minutes included; optional live video avatar add-on"],
        ],
      },
      {
        type: "p",
        text: "On raw per-minute math, Rosie's higher tiers run lower than ours — our [price guide](/articles/ai-receptionist-cost) shows the arithmetic and says so plainly. What differs is the bundle and the shape: whether the entry price already includes booking, whether the same system covers your website by voice and chat, whether a video avatar exists at all, and whether prospect generation is part of the plan. 'Best' depends on which of those your business actually uses.",
      },
      { type: "stats" },
      { type: "h2", text: "How to run the whole test in one afternoon" },
      {
        type: "list",
        items: [
          "Pick your real call volume first — calls per week, average length, how many arrive after hours. Every pricing shape looks good at the wrong volume.",
          "Shortlist two or three providers whose shape fits that volume, and run the eight tests on each. The after-hours call and the booking test eliminate most contenders.",
          "Do the per-minute math on the plan you would actually land on — including the tier where booking and transfers switch on — not the headline entry price.",
          "End with the demo on your own website. If a provider won't put its AI on your pages before you pay, that is information too.",
        ],
      },
      { type: "h2", text: "Where we honestly fit" },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included — booking and live transfers included, not gated to a higher tier — plus website voice and chat, and up to 50 B2B prospects a month (no specific count is guaranteed). The live video avatar is an optional add-on at $79/mo whose first month is free, and the standard setup fee is waived this month. If your calls are few and simple, a cheaper entry plan elsewhere may honestly serve you better; if your calls need human judgment, a [virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) or a [hire](/articles/ai-receptionist-vs-hiring-a-receptionist) is the right tool and no AI belongs on your phone. Where we are built to win is the bundle: phone and website, voice and video, answered instantly at any hour — tested, we hope, with the checklist above.",
      },
      {
        type: "p",
        text: "Start with test eight: the [free live demo](/demo) puts Aspen on your own website — your pages, your services — in about 2 minutes, nothing installed. Then run the other seven tests on her, and on anyone else you're considering, and buy whoever passes. New to the category itself? The [comparison with a traditional answering service](/articles/ai-receptionist-vs-answering-service) explains what an AI receptionist replaces — and what it doesn't. For three head-to-head pairings, see [AiHiddenLeads vs Smith.ai](/articles/aihiddenleads-vs-smith-ai), [AiHiddenLeads vs Rosie](/articles/aihiddenleads-vs-rosie), and [AiHiddenLeads vs Goodcall](/articles/aihiddenleads-vs-goodcall).",
      },
      {
        type: "p",
        text: "[Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — answered head-on.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "What is the best AI receptionist for a small business?",
        a: "The one that passes your tests: it answers instantly at any hour, answers questions from your own business's knowledge, books real appointments into your calendar, transfers cleanly to a human, and prices honestly at your call volume. Providers differ mostly in pricing shape and bundle — per-minute vs per-customer, whether booking is gated to a higher tier, and whether the same AI covers your website. AI Hidden Leads Premium is $99/mo with 400 voice minutes, booking and transfers included, and website voice and chat in the same plan.",
      },
      {
        q: "How much should a small business pay for an AI receptionist?",
        a: "Published small-business plans run $49–$299/mo. What matters is the plan you'd actually land on: minutes included, the overage rate, and whether booking and transfers are included at that tier or gated higher. Do the per-minute math at your real call volume — a $49 plan that meters your busiest month can cost more than a $99 flat plan with 400 minutes included.",
      },
      {
        q: "What should I test first when comparing AI receptionists?",
        a: "The after-hours call and the booking test. Call the demo line at 9 PM on a Sunday and see if it answers instantly — 82% of consumers say they would call a competitor if a business doesn't answer, so the after-hours answer is the product. Then make it book a real appointment and verify the booking, confirmation and reminder exist. Most contenders fail one of those two.",
      },
      {
        q: "Do I need a video avatar, or is voice enough?",
        a: "Voice covers your phone completely. The avatar is for your website: a live, lip-synced face visitors can talk to instead of a silent page and a form. At AI Hidden Leads it is an optional add-on at $79/mo whose first month is free, on any plan — so you can measure whether the face earns its keep on your site and keep it only if it does.",
      },
      {
        q: "Can I try an AI receptionist on my own website before paying?",
        a: "With us, yes — that is the free live demo: Aspen builds a simulation on a preview of your actual website in about 2 minutes, nothing installed, nothing on your site changed. Judge her on your own pages and prices, then run the same tests on any other provider you're considering. A provider that won't demo on your site is asking you to buy on faith.",
      },
    ],
  },
);

// Batch 3 (2026-11-27): article 7 of the 24-article program — the
// Smith.ai comparison, first of the three honest comparison pages
// queued in ~/workspace/seo/article-queue/. Same discipline: no
// competitor prices invented (Smith.ai's per-call tiers are pointed
// to their own site), their genuine human-layer strength conceded,
// the site's verified plan facts, and the two approved statistics.
ARTICLES.push(
  {
    slug: "aihiddenleads-vs-smith-ai",
    path: "/articles/aihiddenleads-vs-smith-ai",
    headline: "AiHiddenLeads vs Smith.ai: Which One Fits Your Business?",
    seoTitle: "AiHiddenLeads vs Smith.ai: Which One Fits Your Business? | AI Hidden Leads",
    description:
      "AiHiddenLeads vs Smith.ai compared honestly: AI-only with a video avatar vs AI-plus-human receptionists, pricing models, and who each one suits.",
    excerpt:
      "Smith.ai pairs AI with human receptionists and charges per call; AiHiddenLeads is AI-only, flat-priced, and adds a live video avatar for your website. The honest comparison.",
    image: "/articles/aihiddenleads-vs-smith-ai.webp",
    imageAlt: "Two screens face off across a seam of light: a crowded call-center answering operation on one side, a single friendly video-avatar receptionist on the other",
    targetKeyword: "aihiddenleads vs smith.ai",
    datePublished: "2026-11-27",
    dateModified: "2026-11-27",
    body: [
      {
        type: "lead",
        text: "Both services answer your business phone so callers never reach a dead end. The difference is who — or what — does the answering, and what else you get with it. Smith.ai built its name on a hybrid model: AI working alongside trained human receptionists. AiHiddenLeads is AI-only, and it adds something Smith.ai doesn't offer: the same AI that answers your phone also appears on your website as a live video avatar — a face your visitors can see and talk to, not just a voice or a chat box. Neither approach is automatically better; it depends on what your callers need and what you're paying for.",
      },
      { type: "h2", text: "What is the real difference between AiHiddenLeads and Smith.ai?" },
      {
        type: "p",
        text: "Smith.ai has a strong reputation for call handling, live chat, and intake — especially for law firms and professional practices that want a human in the loop. AiHiddenLeads covers both front doors with one system: Aspen learns your business once and answers both the phone and the website, where visitors can see her as a [live video avatar](/articles/ai-receptionist-with-video-avatar), speak with her, get their questions answered, and book an appointment. One system, one flat price, two places your customers reach you.",
      },
      { type: "h2", text: "How does the pricing compare?" },
      {
        type: "p",
        text: "Smith.ai prices by the call, with tiers that rise as your call volume grows, and human-staffed coverage costs more than AI-only handling — check their site for current per-call rates, because tiers and inclusions change. We won't put a number in their mouth here; their price page is the source.",
      },
      {
        type: "p",
        text: "AiHiddenLeads is a flat monthly price:",
      },
      {
        type: "list",
        items: [
          "Premium: $99/mo with 400 minutes included — about 25 cents a minute.",
          "Professional: $199/mo with 1,200 minutes, for heavier volume.",
          "Video avatar add-on: $79/mo — and for new customers this month, the avatar is free for the first month and the setup fee is waived, so you can start for $99 out of pocket and decide about the face later.",
        ],
      },
      {
        type: "p",
        text: "The honest way to compare: estimate your monthly call minutes. A business taking 30 short calls a day will burn through per-call tiers quickly; a business taking five complex intake calls a day may fit a per-call plan comfortably. Do your own math with your real call volume — and be suspicious of any comparison page, including this one, that skips that step. For the full breakdown of what answering coverage costs across every model, see our guide: [How much does an AI receptionist cost?](/articles/ai-receptionist-cost)",
      },
      { type: "h2", text: "What happens when a customer visits your website instead of calling?" },
      {
        type: "p",
        text: "This is where the two services genuinely part company. Smith.ai offers website chat — text-based, with AI and human agents. If your visitors are happy typing, that works.",
      },
      {
        type: "p",
        text: "AiHiddenLeads puts a live video spokesperson on your site. She greets visitors by sight, answers questions about your services, prices, and service area out loud, qualifies the lead, and books the appointment — the same conversation she would have on the phone. For businesses whose customers skew older, or who simply don't type into chat boxes, a face and a voice get engagement that a chat widget doesn't.",
      },
      {
        type: "p",
        text: "Why does that matter? Because the callers you're worried about missing are only half the picture. The other half never call at all — they land on your website after hours, look around, and leave. 78% of customers have abandoned a business after an unanswered attempt to reach it. A website visitor who gets no answer is an unanswered attempt.",
      },
      { type: "h2", text: "Which one learns your business better?" },
      {
        type: "p",
        text: "Both services are configured around your business rather than reading a generic script — that's table stakes in this category now, and you should test any provider on it before paying.",
      },
      {
        type: "p",
        text: "AiHiddenLeads learns your business by scanning your actual website: your services, your prices, your hours, your service area. When your site changes, she can be refreshed. During a call she answers from that knowledge, books into your calendar, and takes contact details for follow-up.",
      },
      {
        type: "p",
        text: "Smith.ai's strength is the human layer: trained receptionists who can handle nuance, judgment calls, and multi-step intake with a person on the line. If your calls routinely involve sensitive judgment — legal intake is the classic example — a human in the loop is a real advantage, and we won't pretend otherwise. That is the same reason the [comparison with a virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) and the [one with hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) both concede ground to humans where humans are better.",
      },
      {
        type: "p",
        text: "The trade-off is consistency and hours. An AI answers the same way at 2 p.m. and 2 a.m., never calls in sick, and never puts a caller on hold. 82% of consumers say they would call a competitor if a business doesn't answer — the most expensive call is the one nobody picks up, and both services exist to fix that. The question is which fix fits your callers.",
      },
      { type: "stats" },
      { type: "h2", text: "What about after hours and weekends?" },
      {
        type: "p",
        text: "Both cover 24/7 — that's the point of the category. AiHiddenLeads' coverage is the same AI, with the same knowledge, at every hour, included in the flat monthly price rather than billed as premium-time minutes. With hybrid services, confirm what after-hours coverage costs and whether a human or the AI answers at 11 p.m. on a Sunday; the answer varies by plan.",
      },
      { type: "h2", text: "So which should you choose?" },
      {
        type: "p",
        text: "Choose Smith.ai if your calls need human judgment on the line, your industry expects a staffed intake process, and per-call pricing fits your volume. Choose AiHiddenLeads if you want one flat price, 24/7 coverage without per-call math, and — the deciding factor for most of our customers — a receptionist your website visitors can actually see. If your website gets traffic your phone never hears about, the video avatar is the difference.",
      },
      {
        type: "p",
        text: "Still deciding between models rather than brands? Our [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) and [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) guides lay out the categories without a sales pitch, and the [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists the tests to run on any provider, us included. Comparing a phone-only AI instead? See [AiHiddenLeads vs Rosie](/articles/aihiddenleads-vs-rosie) and [AiHiddenLeads vs Goodcall](/articles/aihiddenleads-vs-goodcall).",
      },
      {
        type: "p",
        text: "And the simplest test of all: you can see and talk to our receptionist on your own website, free, before you pay anything — try the [free live demo](/demo) or call 1-877-862-4949.",
      },
      {
        type: "p",
        text: "[Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — answered head-on.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Is AiHiddenLeads a replacement for Smith.ai?",
        a: "For businesses whose main need is answered calls plus an answered website, yes — it covers both in one flat-price service: Premium is $99/mo with 400 minutes included. For businesses that specifically need human receptionists handling judgment-heavy intake, Smith.ai's hybrid model may fit better. The honest answer depends on your call types, which is why both offer ways to test before committing.",
      },
      {
        q: "Does Smith.ai have a video avatar?",
        a: "No. Smith.ai offers phone answering and website chat. AiHiddenLeads is the one with a live video avatar on your website — a face visitors can see and talk to, powered by the same AI that answers your phone.",
      },
      {
        q: "Which is cheaper, AiHiddenLeads or Smith.ai?",
        a: "It depends on your volume. AiHiddenLeads is flat: $99/mo with 400 minutes included on Premium, $199/mo on Professional. Smith.ai charges per call, so a low-volume business may pay less there, while a high-volume business usually finds flat pricing cheaper and predictable. Run your own call count against both price pages.",
      },
      {
        q: "Can I talk to AiHiddenLeads before buying?",
        a: "Yes — that's the point of the demo. Visit the demo page to see her working on your own website, or call 1-877-862-4949 and talk to her on the phone. No card is required for the demo.",
      },
    ],
  },
);

// Batch 4 (2026-11-28): article 8 of the 24-article program — the
// Rosie comparison, second of the three honest comparison pages
// queued in ~/workspace/seo/article-queue/. Same discipline: Rosie's
// published tiers ($49/250 min, $149/1,000 min) verified against
// heyrosie.com/pricing, their cheaper low-volume entry conceded,
// the site's verified plan facts, and the two approved statistics.
ARTICLES.push(
  {
    slug: "aihiddenleads-vs-rosie",
    path: "/articles/aihiddenleads-vs-rosie",
    headline: "AiHiddenLeads vs Rosie: An Honest Comparison",
    seoTitle: "AiHiddenLeads vs Rosie: An Honest Comparison | AI Hidden Leads",
    description:
      "AiHiddenLeads vs Rosie compared: minutes and pricing, phone-only vs phone plus a video avatar on your website, and which fits your business better.",
    excerpt:
      "Rosie answers your phone from $49 a month; AiHiddenLeads answers your phone and puts a live video avatar on your website for a flat $99. The honest comparison, including where Rosie wins.",
    image: "/articles/aihiddenleads-vs-rosie.webp",
    imageAlt: "A desk split by a seam of light: a lone desk telephone with sound rings in cool shadow on one side, a laptop showing a smiling video-avatar receptionist in warm sunlight on the other",
    targetKeyword: "aihiddenleads vs rosie",
    datePublished: "2026-11-28",
    dateModified: "2026-11-28",
    body: [
      {
        type: "lead",
        text: "Rosie is a well-known AI phone receptionist: it answers your business calls with an AI voice, takes messages, and handles basic booking. It's a phone product. AiHiddenLeads answers your phone the same way — and then does a second job Rosie doesn't do. If every customer reaches you by phone, that second job may not matter to you. If your website gets visitors who never call — and most do — it matters a lot. This page compares the two fairly, including where Rosie is the better buy.",
      },
      { type: "h2", text: "What is the real difference between AiHiddenLeads and Rosie?" },
      {
        type: "p",
        text: "The second job is this: the same AI that answers your phone also appears on your website as a live video avatar — a face your visitors can see, talk to out loud, ask about your services and prices, and book with — without ever picking up the phone. Rosie answers calls. AiHiddenLeads answers calls and covers the front door Rosie leaves open.",
      },
      { type: "h2", text: "How does the pricing compare?" },
      {
        type: "p",
        text: "Rosie's published pricing runs $49/month for 250 minutes and $149/month for 1,000 minutes (check their site for current tiers — prices in this category move). AiHiddenLeads is a flat monthly price:",
      },
      {
        type: "list",
        items: [
          "Premium: $99/mo with 400 minutes included — about 25 cents a minute.",
          "Professional: $199/mo with 1,200 minutes, for heavier volume.",
          "Video avatar add-on: $79/mo — and for new customers this month, the avatar is free for the first month and the setup fee is waived, so you can start for $99 out of pocket.",
        ],
      },
      {
        type: "p",
        text: "Do the per-minute math honestly: Rosie's entry plan is cheaper per month but smaller — 250 minutes suits a business taking a handful of short calls a day. At 400 minutes, AiHiddenLeads' $99 sits between Rosie's two tiers on price and includes the website avatar option, which Rosie doesn't sell at any tier. At high volume, compare Rosie's 1,000-minute tier against our Professional plan with your real call log in hand. Our full cost guide — including human receptionists and answering services — is here: [How Much Does an AI Receptionist Cost?](/articles/ai-receptionist-cost)",
      },
      { type: "h2", text: "What happens to the customer who never calls?" },
      {
        type: "p",
        text: "This is the question that decides it for most businesses, so let's be direct about it. A phone receptionist — Rosie, ours, anyone's — only helps people who dial. But a large share of your potential customers find you on Google, land on your website at 9 p.m., and decide there. If the site can't answer a question, they hit the back button and call the next listing. 78% of customers have abandoned a business after an unanswered attempt to reach it — and a silent website counts.",
      },
      {
        type: "p",
        text: "Rosie leaves that visitor with a contact form. AiHiddenLeads greets them with a face and a voice, answers from your real services and prices, qualifies them, and books the appointment on the spot. Same AI, same knowledge of your business, two front doors instead of one.",
      },
      {
        type: "p",
        text: "If you want the deeper explanation of how the avatar side works, read [What Is an AI Receptionist with a Video Avatar?](/articles/ai-receptionist-with-video-avatar)",
      },
      { type: "h2", text: "How do the two compare on the phone itself?" },
      {
        type: "p",
        text: "Both answer 24/7, both are trained on your business rather than reading a generic script, and both exist because of one brutal number: 82% of consumers say they would call a competitor if a business doesn't answer. Any working AI receptionist beats voicemail, an answering machine, or a phone that rings out — if that's your current setup, either service is a step up, and we'd rather you pick Rosie than pick nothing. The differences on the phone are about fit:",
      },
      {
        type: "list",
        items: [
          "Minutes model — Rosie sells smaller, cheaper buckets; we sell bigger buckets at a flat rate. Your call volume decides which is cheaper — measure it before you choose.",
          "One brain or two tools — with AiHiddenLeads, the phone AI and the website avatar are the same system, trained once on your business. With a phone-only service, your website still needs a separate answer — a chat widget, a form, or nothing.",
          "Seeing is believing — we let you watch her work on your own website before paying. Judge any provider by a live demo on your business, not by a polished recording of someone else's.",
        ],
      },
      {
        type: "p",
        text: "For the category-level view, our [Best AI Receptionist for Small Business: A Buyer's Checklist](/articles/best-ai-receptionist-for-small-business) walks through the questions to ask every vendor — including us.",
      },
      { type: "stats" },
      { type: "h2", text: "What about setup?" },
      {
        type: "p",
        text: "Both services are built for owners who don't have an IT department. AiHiddenLeads learns your business by scanning your website — your services, prices, hours, and service area — and the phone and website coverage are typically set up in about 20 to 30 minutes. Rosie is likewise configured through a dashboard with your business details. With either, the real work is the same: check what it learned, correct the gaps, and test it with the questions your customers actually ask.",
      },
      { type: "h2", text: "What should you check before choosing either one?" },
      {
        type: "p",
        text: "Three things, whichever way you lean. First, your real minutes: pull a month of call history and count them, because every pricing argument in this category collapses without that number. Second, your after-hours share: if a third of your calls arrive when you're closed, 24/7 coverage isn't a feature, it's the whole purchase. Third, your website traffic: if your site gets visitors your phone never hears from, a phone-only answer solves half your problem.",
      },
      { type: "h2", text: "So which should you choose?" },
      {
        type: "p",
        text: "Choose Rosie if your customers reach you by phone only, your call volume is low, and the $49 entry tier covers your minutes. It's a sensible, cheaper starting point for a phone-only problem.",
      },
      {
        type: "p",
        text: "Choose AiHiddenLeads if your website matters to your sales — if people find you online, browse after hours, and book (or don't) based on what the site does for them. The flat $99 plan covers your phone, and the avatar covers the front door Rosie leaves open.",
      },
      {
        type: "p",
        text: "Still deciding between models rather than brands? Our [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist), [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service), and [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) guides lay out the categories without a sales pitch, and [AiHiddenLeads vs Smith.ai](/articles/aihiddenleads-vs-smith-ai) and [AiHiddenLeads vs Goodcall](/articles/aihiddenleads-vs-goodcall) work through the other provider pairings.",
      },
      {
        type: "p",
        text: "Test ours free, on your own website, before you decide: [aihiddenleads.com/demo](/demo) — or call 1-877-862-4949 and talk to her yourself.",
      },
      {
        type: "p",
        text: "[Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — answered head-on.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Is Rosie cheaper than AiHiddenLeads?",
        a: "At the entry tier, yes: Rosie starts at $49/month for 250 minutes, while AiHiddenLeads Premium is $99/month for 400 minutes. Per minute, the two are close. The real difference is scope — AiHiddenLeads adds a live video avatar on your website, which Rosie doesn't offer at any price.",
      },
      {
        q: "Does Rosie work on my website?",
        a: "Rosie is a phone answering service. It doesn't put a spokesperson on your website. AiHiddenLeads' AI answers your phone and appears on your site as a live video avatar that talks with visitors and books appointments.",
      },
      {
        q: "Which one is better for after-hours calls?",
        a: "Both answer 24/7, and both beat voicemail — because 82% of consumers say they would call a competitor if a business doesn't answer. The difference is that AiHiddenLeads also covers the after-hours website visitor, who never dials at all.",
      },
      {
        q: "Can I try AiHiddenLeads before paying?",
        a: "Yes. The demo at aihiddenleads.com/demo shows her working on your own website, free. You can also call 1-877-862-4949. And for new customers this month, setup is waived and the video avatar is free for the first month.",
      },
    ],
  },
);

// Batch 5 (2026-11-29): article 9 of the 24-article program — the
// Goodcall comparison, third of the three honest comparison pages
// queued in ~/workspace/seo/article-queue/. Same discipline: Goodcall's
// published tiers ($79/100 unique customers, $129/500, $299/2,000;
// minutes never metered) verified against goodcall.com/pricing, their
// per-customer model's genuine strengths conceded, the site's verified
// plan facts, and the two approved statistics.
ARTICLES.push(
  {
    slug: "aihiddenleads-vs-goodcall",
    path: "/articles/aihiddenleads-vs-goodcall",
    headline: "AiHiddenLeads vs Goodcall: Per-Customer Pricing vs Flat Minutes",
    seoTitle: "AiHiddenLeads vs Goodcall: Per-Customer Pricing vs Flat Minutes | AI Hidden Leads",
    description:
      "AiHiddenLeads vs Goodcall compared honestly: per-customer pricing vs flat minutes, phone AI vs phone plus video avatar, and which model fits you.",
    excerpt:
      "Goodcall bills per customer helped and never meters minutes; AiHiddenLeads bills flat minutes and adds a live video avatar for your website. The honest comparison, including where Goodcall's model wins.",
    image: "/articles/aihiddenleads-vs-goodcall.webp",
    imageAlt: "A scene split by a seam of light: a crowd of callers around a lone desk telephone in cool shadow on one side, a smiling video-avatar receptionist on a laptop in warm sunlight on the other",
    targetKeyword: "aihiddenleads vs goodcall",
    datePublished: "2026-11-29",
    dateModified: "2026-11-29",
    body: [
      {
        type: "lead",
        text: "Goodcall is an AI phone agent built for small, busy businesses — it answers calls, takes messages, and handles routine requests, and it prices in an unusual way: per customer, meaning per unique caller helped, rather than per minute. AiHiddenLeads prices the conventional way — flat monthly minutes — and adds a second front door: the same AI that answers your phone also appears on your website as a live video avatar your visitors can see and talk to. Goodcall is a phone product; AiHiddenLeads is a phone and website product. Both are legitimate answers to the same problem, and this page compares the pricing models, the coverage, and the fit — including where Goodcall's model is genuinely smarter for some businesses.",
      },
      { type: "h2", text: "What is the real difference between AiHiddenLeads and Goodcall?" },
      {
        type: "p",
        text: "Goodcall answers people who dial your number, and it never meters minutes: a thirty-second call and a nine-minute booking cost the same, because the meter runs on distinct customers, not talk time. AiHiddenLeads answers the phone the same way — and then covers the visitor who never dials at all. She appears on your website as a [live video avatar](/articles/ai-receptionist-with-video-avatar), answers out loud from your real services, prices, and service area, qualifies the job, books the appointment, and captures the contact details — the same work she does on the phone, because she is the same AI, trained once on your business.",
      },
      { type: "h2", text: "How does the pricing actually compare?" },
      {
        type: "p",
        text: "Goodcall's published plans are Starter at $79/mo including 100 unique customers a month, Growth at $129/mo including 500, and Scale at $299/mo including 2,000 — one phone number counts once a month no matter how many times it calls, and extra customers bill at each plan's own per-customer rate (check their site for current tiers; this category reprices often). AiHiddenLeads is a flat monthly price:",
      },
      {
        type: "list",
        items: [
          "Premium: $99/mo with 400 minutes included — about 25 cents a minute.",
          "Professional: $199/mo with 1,200 minutes, for heavier volume.",
          "Video avatar add-on: $79/mo — and for new customers this month, the avatar is free for the first month and the setup fee is waived, so you can start for $99 out of pocket.",
        ],
      },
      {
        type: "p",
        text: "Neither model is cheaper in the abstract — it depends on your call pattern. Lots of long calls from a loyal base of repeat customers? Per-customer pricing never punishes talk time, and repeat calls in the same month add nothing. Lots of short calls from many different people? Your customer count climbs fast, while flat minutes stay predictable. The only honest method is to pull last month's phone bill, count calls, minutes, and distinct callers, and run both models against your real numbers — any comparison page that skips that step, this one included, is guessing. Our broader breakdown: [How Much Does an AI Receptionist Cost?](/articles/ai-receptionist-cost)",
      },
      { type: "h2", text: "What happens to the customer who finds you on Google instead of calling?" },
      {
        type: "p",
        text: "Here is the structural difference no pricing table shows. Goodcall answers people who dial your number; it does not stand on your website. The visitor who lands on your site at 9 p.m., wants to know whether you serve their area and what a job costs, gets your contact form — and 78% of customers have abandoned a business after an unanswered attempt to reach it. A form that replies tomorrow is, to that visitor, an unanswered attempt. AiHiddenLeads greets that visitor with a face, answers on the spot, and books the work while your competitors' sites are still showing a phone number.",
      },
      { type: "h2", text: "How do they compare on the phone itself?" },
      {
        type: "p",
        text: "Both answer 24/7. Both are configured on your business rather than reading a generic script. And both exist because of the number that built this whole category: 82% of consumers say they would call a competitor if a business doesn't answer. If your callers currently reach a machine, either service is a major upgrade — we would rather you choose Goodcall than choose nothing. Where they differ:",
      },
      {
        type: "list",
        items: [
          "Pricing risk — Goodcall's bill moves with your customer count; AiHiddenLeads' bill is fixed by the plan you pick. Seasonal businesses should model their busiest month, not their average one, on both.",
          "Website coverage — only AiHiddenLeads answers the website visitor, with a visible spokesperson. If your site is a brochure that ends in a phone number, Goodcall may be all you need. If your site is where customers decide, the avatar is the difference.",
          "Trying before buying — we put her live on your own website in the demo, free, so you judge her on your own services and prices, the only test that actually predicts anything.",
        ],
      },
      { type: "stats" },
      { type: "h2", text: "What should you check before choosing either one?" },
      {
        type: "p",
        text: "Pull one month of phone records and count three numbers: total calls, total minutes, and distinct callers. Those three figures tell you exactly what each pricing model would have cost you — no guessing, no sales math. Then check your website analytics for evening and weekend visits; if that traffic is real, weigh the website half of the comparison as heavily as the phone half. If you are still comparing models rather than brands, our [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) page runs the math against a human hire, and the [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists the questions every vendor should have to answer.",
      },
      { type: "h2", text: "So which should you choose?" },
      {
        type: "p",
        text: "Choose Goodcall if your business is phone-first, your callers are mostly distinct customers with long conversations, and per-customer pricing models out cheaper on your real call log. Choose AiHiddenLeads if you want a predictable flat bill, your website sends you customers who never dial, and you want one AI covering both front doors — phone and site — with a face your visitors can see.",
      },
      {
        type: "p",
        text: "Still deciding between models rather than brands? Our [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) and [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) guides lay out the categories without a sales pitch. Comparing other providers head to head? See [AiHiddenLeads vs Smith.ai](/articles/aihiddenleads-vs-smith-ai) and [AiHiddenLeads vs Rosie](/articles/aihiddenleads-vs-rosie). Either way, test before you commit: ours is free, on your own website — try the [free live demo](/demo) or call 1-877-862-4949 and hear her answer.",
      },
      {
        type: "p",
        text: "[Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — answered head-on.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Which is cheaper, AiHiddenLeads or Goodcall?",
        a: "It depends on your call pattern. Goodcall charges $79 to $299 a month priced per unique customer helped, with minutes never metered; AiHiddenLeads charges a flat $99/mo with 400 minutes included (Premium) or $199/mo on Professional. Businesses with long calls from few customers often model cheaper on per-customer pricing; businesses with many short calls usually model cheaper on flat minutes. Run your last phone bill against both.",
      },
      {
        q: "Does Goodcall put anything on my website?",
        a: "Goodcall is a phone answering product. AiHiddenLeads is the one that also appears on your website as a live video avatar — a spokesperson visitors can see, talk to, and book with, trained on the same knowledge as the phone AI.",
      },
      {
        q: "What does per-customer pricing mean in practice?",
        a: "You pay based on how many distinct customers the AI assists in a month, rather than the minutes those conversations take. Goodcall counts one phone number once a month, so the same person calling five times counts once, and spam and wrong numbers do not count. It rewards businesses whose customers have long, complex calls — but your bill rises as your customer count grows, so model your busiest month.",
      },
      {
        q: "Can I try AiHiddenLeads free?",
        a: "Yes. The demo at aihiddenleads.com/demo shows her working on your own website at no charge, and you can call 1-877-862-4949 to talk to her by phone. New customers this month also get the setup fee waived and the video avatar free for the first month.",
      },
    ],
  },
);


// Batch 6 (2026-11-30): article 10 of the 24-article program — the
// visitor-behavior question from the program report ("Do Customers
// Actually Talk to a Video Avatar?"). Same discipline: Q&A-led H2
// questions, the site's verified plan facts, the two approved
// statistics, a 4-question FAQ, and links to every live guide + demo.
ARTICLES.push(
  {
    slug: "do-customers-talk-to-a-video-avatar",
    path: "/articles/do-customers-talk-to-a-video-avatar",
    headline: "Do Customers Actually Talk to a Video Avatar?",
    seoTitle: "Do Customers Actually Talk to a Video Avatar? | AI Hidden Leads",
    description:
      "Do customers actually talk to a video avatar? Yes — when she answers real questions and books on the spot. What visitors ask, and what makes them stop.",
    excerpt:
      "The honest answer is yes — with conditions. Visitors talk when the avatar answers real questions, books on the spot, and hands off gracefully when a human is needed. Here is what they ask, and what makes them stop.",
    image: "/articles/do-customers-talk-to-a-video-avatar.webp",
    imageAlt: "A small business owner talking face to face with a smiling video-avatar receptionist on a laptop, while a visitor listens nearby",
    targetKeyword: "do customers talk to a video avatar",
    datePublished: "2026-11-30",
    dateModified: "2026-11-30",
    body: [
      {
        type: "lead",
        text: "Yes — and the honest version matters more. Customers talk to a video avatar when the conversation is useful: when she greets them within seconds, answers their question, and books the appointment on the spot. They stop when she is a decoration, a recorded pitch, or a maze that ends at 'please call us.' This page is about the difference, drawn from how visitors use Aspen, the [live video avatar](/articles/ai-receptionist-with-video-avatar) on our customers' websites.",
      },
      { type: "h2", text: "Do customers actually talk to a video avatar?" },
      {
        type: "p",
        text: "They do, for the same reason they talk to a person behind a counter: somebody greeted them. Most website visitors arrive with one question — do you serve my area, what does this cost, can I get in this week — and most websites make them hunt through pages and a contact form. A face that says hello and asks what they need turns that hunt into a conversation. The visitors who were never going to fill out a form are the ones who talk: asking out loud is easier than typing into a box and waiting for a reply.",
      },
      { type: "h2", text: "What do visitors actually ask her?" },
      {
        type: "p",
        text: "The questions are unglamorous, and that is the point. They are the questions your phone rings with all day:",
      },
      {
        type: "list",
        items: [
          "How much does this cost — and what does that price actually include?",
          "Do you serve my neighborhood, and how soon could you come out?",
          "Are you open on Saturday? Can I get an appointment this week?",
          "What is the difference between your two options — which one fits me?",
          "Can I talk to a real person about my specific situation?",
        ],
      },
      {
        type: "p",
        text: "Visitors do not care that she is an avatar; they care that their question got answered and their appointment got booked. She is trained on your business — your services, prices, hours and service area — so the answers are yours, not filler. When a question needs you, she says so and takes the visitor's details or transfers the call, instead of guessing.",
      },
      { type: "h2", text: "What makes visitors stop talking?" },
      {
        type: "p",
        text: "Three things kill the conversation, and every owner testing an avatar should watch for them:",
      },
      {
        type: "list",
        items: [
          "A pitch instead of an answer. If the first stretch is a sales monologue, visitors treat her like an ad and close her like one.",
          "Answers that dodge. 'It depends, please call us' in response to a price question teaches the visitor that talking gets them nothing typing would not.",
          "No way to finish. A conversation that cannot book, name the next step, or capture a number is a dead end with a face on it.",
        ],
      },
      {
        type: "p",
        text: "The standard we hold Aspen to is the counter standard: greet, answer the question, offer the booking, and get out of the way. It is the same discipline we describe in [what an AI receptionist with a video avatar is](/articles/ai-receptionist-with-video-avatar): the face earns the first ten seconds; the answers earn the rest.",
      },
      { type: "stats" },
      { type: "h2", text: "Is it a real conversation, or a video with buttons?" },
      {
        type: "p",
        text: "A real one. A recorded video cannot hear a follow-up question, and a chatbot decision tree cannot handle 'actually, I meant Thursday, and do you also do the bigger job?' Aspen's conversations are live: visitors can interrupt, change direction, and speak or type — both run in the browser, on a phone or a computer, with nothing to install. She is presented as your AI assistant, never as a human employee, and that honesty costs nothing: visitors judge the conversation by whether it helped, the same way they judge a phone call with our [AI receptionist](/articles/ai-receptionist-vs-answering-service) — who is also Aspen, answering your business line by voice.",
      },
      { type: "h2", text: "What about visitors who would rather call, or just read?" },
      {
        type: "p",
        text: "Talking to a face is an offer, not a toll booth: your pages, your prices and your phone number stay where they were. Some visitors type instead of speaking; some read and call; some book in ninety seconds. The avatar exists for the large middle group who would otherwise have left silently — the website version of the caller who reaches voicemail and never tries again. 82% of consumers say they would call a competitor if a business doesn't answer, and 78% of customers have abandoned a business after an unanswered attempt to reach it; a silent website exit is the same loss, uncounted. Covering it removes no other door — Aspen also answers the phone, which is why the [cost guide](/articles/ai-receptionist-cost) prices her as one receptionist, not two.",
      },
      { type: "h2", text: "How can you tell whether it will work on your website?" },
      {
        type: "p",
        text: "Do not take our word for it. Run the test your visitors will run:",
      },
      {
        type: "list",
        items: [
          "Open your own site as a stranger and ask the three questions your customers ask most. Does she answer them from your real information, or dodge?",
          "Try to book. A conversation that ends in a real calendar appointment is a receptionist; one that ends in 'we will be in touch' is a form wearing a face.",
          "Ask something she should not answer, and watch whether she hands off gracefully instead of inventing an answer.",
          "Time it. If getting an answer takes longer than finding the phone number used to, the face is decoration.",
        ],
      },
      {
        type: "p",
        text: "Our [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns those into eight tests for any provider. The questions owners ask alongside this one: [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) for the employee math, [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) for the remote-human option, and the head-to-heads — [AiHiddenLeads vs Smith.ai](/articles/aihiddenleads-vs-smith-ai), [AiHiddenLeads vs Rosie](/articles/aihiddenleads-vs-rosie), and [AiHiddenLeads vs Goodcall](/articles/aihiddenleads-vs-goodcall).",
      },
      { type: "h2", text: "What does it cost to find out?" },
      {
        type: "p",
        text: "Less than the argument about it. AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and the live video avatar is an optional add-on at $79/mo whose first month is free for new customers this month, with the setup fee waived — so the experiment is: put her on your site and keep the face only if the conversations earn it. The voice receptionist works without the avatar, at the same $99/mo, if you would rather start with the phones.",
      },
      {
        type: "p",
        text: "Then judge her as your visitors will: the [free live demo](/demo) puts Aspen on a preview of your website in about 2 minutes, nothing installed. Ask her your customers' questions out loud. That conversation is the answer to the title.",
      },
      {
        type: "p",
        text: "See also: an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website).",
      },
      {
        type: "p",
        text: "See also: [missed-call costs](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Do customers really talk to a video avatar, or do they just look at it?",
        a: "They talk — when the conversation is useful. Visitors ask the questions they would ask a person at a counter: prices, service area, hours, and booking. What they will not do is listen to a pitch or fight a decision tree; a useful answer in the first seconds is what turns a look into a conversation.",
      },
      {
        q: "What do visitors ask a video avatar most often?",
        a: "Prices and what they include, whether you serve their area, how soon they can get an appointment, and the difference between your options. Nobody asks about the technology. Aspen answers from your own business's information — your services, prices, hours and service area — because she is trained on your website and the details you give her.",
      },
      {
        q: "Do visitors know they are talking to an AI?",
        a: "Yes. Aspen is presented as your AI assistant, never as a human employee, and her identity is stated upfront in every session. Visitors judge the conversation the way they judge any call: by whether their question got answered and their appointment got booked.",
      },
      {
        q: "How much does it cost to try a video avatar on my website?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, and the standard setup fee is waived this month. The free live demo shows her on a preview of your website before you pay anything.",
      },
    ],
  },
);

// Batch 7 (2026-12-01): article 11 of the 24-article program — the
// face-on-the-website explainer from the program report ("AI
// Receptionist That Shows a Face on Your Website"). Same discipline:
// Q&A-led H2 questions, the site's verified plan facts, the two
// approved statistics, a 4-question FAQ, and links to every live
// guide + demo.
ARTICLES.push(
  {
    slug: "ai-receptionist-that-shows-a-face-on-your-website",
    path: "/articles/ai-receptionist-that-shows-a-face-on-your-website",
    headline: "AI Receptionist That Shows a Face on Your Website",
    seoTitle: "AI Receptionist That Shows a Face on Your Website | AI Hidden Leads",
    description:
      "An AI receptionist that shows a face on your website greets visitors out loud, answers from your own prices and hours, and books on the spot. How it works.",
    excerpt:
      "Most websites are silent brochures. An AI receptionist with a face greets each visitor, answers questions from your own business facts, and books the appointment in the same conversation — here is what that means in practice.",
    image: "/articles/ai-receptionist-that-shows-a-face-on-your-website.webp",
    imageAlt: "A smiling video-avatar receptionist on a laptop in warm sunlight, beside an unanswered ringing desk phone in cool shadow, split by a seam of light",
    targetKeyword: "ai receptionist that shows a face on your website",
    datePublished: "2026-12-01",
    dateModified: "2026-12-01",
    body: [
      {
        type: "lead",
        text: "An AI receptionist that shows a face on your website is a greeter, not a graphic: a live video avatar who appears on your pages, says hello out loud, answers questions from your services, prices and hours, and books the appointment before they leave. She is the website half of Aspen, our [AI receptionist with a video avatar](/articles/ai-receptionist-with-video-avatar) — the same assistant who answers your business phone by voice, so a customer gets one consistent receptionist on the screen and on the line.",
      },
      { type: "h2", text: "What is an AI receptionist that shows a face on your website?" },
      {
        type: "p",
        text: "Exactly what the name says: A face: a lip-synced video presence on the page, not a cartoon bubble. A receptionist: she is trained on your business — your services, your prices, your hours, your service area — and her job is the receptionist's job, greeting, answering, and booking. And live: the conversation happens in real time, in the visitor's browser, on a phone or a computer, with nothing to install. Visitors can speak or type, interrupt, and change their minds mid-sentence, the way they would with a person at a front desk.",
      },
      {
        type: "p",
        text: "Aspen is presented as your AI assistant, never as a human employee, and her identity is stated upfront in every session. Visitors do not mind — they judge the conversation the way they judge any call, by whether their question got answered. We looked at that behavior head-on in [do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar)",
      },
      { type: "h2", text: "Why does a face change what visitors do?" },
      {
        type: "p",
        text: "Because most websites are silent. A visitor lands, scans, and — if the answer to their question is not obvious in seconds — leaves. There is no ringing phone to notice, no voicemail to check; the lead never existed as far as you know. A face breaks that silence the way a person behind a counter does: somebody has greeted you, so asking becomes the next step. Speaking a question out loud is easier than typing it into a contact form and waiting a day for a reply, which is why the visitors who talk are often the ones who would never have filled out the form.",
      },
      {
        type: "p",
        text: "The phone taught businesses this lesson first. 82% of consumers say they would call a competitor if a business doesn't answer, and 78% of customers have abandoned a business after an unanswered attempt to reach it. A website that greets nobody is the same unanswered attempt, repeated all day — the face is how the website answers.",
      },
      { type: "stats" },
      { type: "h2", text: "What does she actually do on the page?" },
      {
        type: "p",
        text: "The receptionist's whole job, on the page where the visitor already is:",
      },
      {
        type: "list",
        items: [
          "Greets the visitor in the first seconds and asks what they need, in the language they picked on your site.",
          "Answers real questions — prices and what they include, service area, hours, how soon you can come out — from your own business facts, not generic filler.",
          "Books the appointment into your calendar during the conversation, instead of ending at 'we will be in touch.'",
          "Takes a name and number when a question needs you, or transfers to your phone, instead of guessing at an answer she should not give.",
          "Works around the clock — nights, weekends, and the lunch hour when the phones go unanswered too.",
        ],
      },
      {
        type: "p",
        text: "That point is why we price her as one receptionist rather than two products: the same Aspen who greets the website answers the business line, which the [cost guide](/articles/ai-receptionist-cost) lays out.",
      },
      { type: "h2", text: "How is this different from a chatbot or a recorded video?" },
      {
        type: "p",
        text: "A chatbot is a decision tree with a text box: fine for picking from menus, brittle the moment a visitor says 'actually, I meant Thursday, and do you also do the bigger job?' A recorded video cannot hear a follow-up question at all. A live avatar conversation handles both, because it is a conversation — she hears the correction, answers the new question, and keeps the booking moving. The face matters for a simpler reason: people talk to a face the way they talk at a counter, and read a chat widget the way they read a form. If you are weighing the text-and-voice options first, [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) covers how the categories differ.",
      },
      { type: "h2", text: "What does she need to know about your business?" },
      {
        type: "p",
        text: "What any receptionist learns in the first week: what you sell, what it costs, where you go, when you are open, and how you like appointments booked. Setup trains Aspen on your website and the details you give her, connects your calendar, and sets the handoff rules — which questions she answers, which ones she takes a message on, and when she transfers to you live. She never invents an answer outside that training; a graceful handoff beats a confident guess, every time.",
      },
      { type: "h2", text: "Does a face replace your phone, your pages, or your people?" },
      {
        type: "p",
        text: "No — it covers the gap none of them reach. Your pages stay where they were for visitors who would rather read; your phone number stays for visitors who would rather call; your people keep the work that needs a person. What changes is the silent middle: visitors who were leaving without asking anything now get greeted and answered. Owners comparing the human options will find the math in [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist), the provider tests in our [buyer's checklist](/articles/best-ai-receptionist-for-small-business), and the head-to-heads with [Smith.ai](/articles/aihiddenleads-vs-smith-ai), [Rosie](/articles/aihiddenleads-vs-rosie), and [Goodcall](/articles/aihiddenleads-vs-goodcall) — none of which put a live face on your website.",
      },
      { type: "h2", text: "What does it cost, and how do you try it?" },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes for busier phones. The live video avatar — the face on your website — is an optional add-on at $79/mo whose first month is free for new customers this month, with the standard setup fee waived. The voice receptionist works without the avatar at the same $99/mo, so you can start with the phones and add the face when you are ready.",
      },
      {
        type: "p",
        text: "The honest way to judge it is to stand where your visitors stand: the [free live demo](/demo) puts Aspen on a preview of your website — your pages, your services — in about 2 minutes, nothing installed. Ask her the questions your customers ask, out loud, and watch whether the conversation ends in a booking. That is what a face on your website is for.",
      },
      {
        type: "p",
        text: "See also: [missed-call costs](/articles/call-a-competitor-if-business-doesnt-answer).",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "What is an AI receptionist that shows a face on your website?",
        a: "A live video avatar who greets visitors on your pages, answers their questions from your own services, prices and hours, and books appointments during the conversation. At AI Hidden Leads she is Aspen — the same AI receptionist who answers your business phone by voice, presented openly as your AI assistant.",
      },
      {
        q: "Do visitors have to talk out loud to her?",
        a: "No. Visitors can speak or type — both run live in the browser, on a phone or a computer, with nothing to install. Your pages and your phone number stay where they were, so anyone who would rather read or call still can.",
      },
      {
        q: "Is she a recording, or a real conversation?",
        a: "A real conversation. A recording cannot hear a follow-up question; Aspen's sessions are live, so visitors can interrupt, correct themselves, and ask the next thing, and she answers from your business's own information — or hands off to you when a question needs a person.",
      },
      {
        q: "How much does it cost to put a face on my website?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, and the standard setup fee is waived this month. The free live demo shows her on a preview of your own website before you pay anything.",
      },
    ],
  },
);


ARTICLES.push(
  {
    slug: "call-a-competitor-if-business-doesnt-answer",
    path: "/articles/call-a-competitor-if-business-doesnt-answer",
    headline: "82% of Consumers Would Call a Competitor If a Business Doesn't Answer — What That Costs You",
    seoTitle: "82% of Consumers Would Call a Competitor If You Don't Answer | AI Hidden Leads",
    description:
      "82% of consumers say they would call a competitor if a business doesn't answer. What one missed call really costs — and how to stop losing them.",
    excerpt:
      "When a business doesn't answer, most callers don't wait — they call a competitor. The CallRail numbers, the plain-math cost per missed call, and the fixes that actually cover the phone.",
    image: "/articles/call-a-competitor-if-business-doesnt-answer.webp",
    imageAlt: "A customer walking out of a shop in cool shadow on the left, split by a seam of light from the same customer shaking hands with the smiling owner in warm sunlight on the right while the phone is answered",
    targetKeyword: "consumers call a competitor if a business doesn't answer",
    datePublished: "2026-12-02",
    dateModified: "2026-12-02",
    body: [
      {
        type: "lead",
        text: "The caller doesn't wait — they call the next business on the list. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer. The same survey found that 78% of customers have abandoned a business after an unanswered call. An unanswered phone is not a delayed sale; for most callers, it is the end of the relationship before it starts.",
      },
      { type: "h2", text: "What does the 82% number actually say?" },
      {
        type: "p",
        text: "It says the first business to answer usually wins the conversation. The survey asked consumers what they do when a business doesn't pick up, and the large majority said they would move on to a competitor rather than wait, leave a message, and hope. That is not a comment on your prices, your reviews, or your work — the caller never got far enough to judge any of those. They judged the one thing they experienced: nobody answered. Every comparison on this site starts from that fact, from the [cost guide](/articles/ai-receptionist-cost) to the [buyer's checklist](/articles/best-ai-receptionist-for-small-business).",
      },
      { type: "stats" },
      { type: "h2", text: "What does one unanswered call cost, in plain math?" },
      {
        type: "p",
        text: "Do the math with your own numbers, because yours are the ones that matter. Take your average job or sale — say a $300 service call, a $500 repair, or a $1,500 project. Now count the calls your business misses in a typical week: the ones that ring during a job, at lunch, after hours, or while you are already on the phone with someone else. If three of those callers each week would have booked an average job, that is three average jobs a week walking to the next name on the list — roughly twelve a month. You do not need a study to feel that number; you only need your missed-call log and your average ticket.",
      },
      {
        type: "p",
        text: "That is also why the honest comparison is never software versus software first. It is answered versus unanswered. [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) does the salary math, and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) covers the human remote option — both are really asking the same question: who picks up when you can't?",
      },
      { type: "h2", text: "When do calls actually go unanswered?" },
      {
        type: "list",
        items: [
          "During the work itself — you are on a roof, under a sink, in a treatment room, or across a showroom floor from the phone.",
          "At lunch, and in the hour before opening and after closing, when the phones are staffed by nobody.",
          "Evenings, weekends, and holidays — which is exactly when homeowners and patients have time to call.",
          "While you are already on a call, when the second caller gets a busy signal or voicemail instead of a person.",
          "On your website, silently: a visitor who can't get a question answered leaves without ever dialing at all.",
        ],
      },
      {
        type: "p",
        text: "That last one is the quiet leak. We wrote about it head-on in [do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) and in our explainer on an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) — the website version of the unanswered call happens all day, and nobody ever hears it ring.",
      },
      { type: "h2", text: "Why don't callers just leave a voicemail and wait?" },
      {
        type: "p",
        text: "Some do — and then they keep searching anyway, because their problem is still unsolved while they wait. The CallRail survey's second number is the sharper one: 78% of customers have abandoned a business after an unanswered call. Not complained, not negotiated — abandoned. A callback two hours later often reaches someone who has already booked the competitor who answered first. Speed is not a courtesy here; it is the whole contest, and it is why [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) is really a comparison about finishing the booking during the call, not just taking a message about it.",
      },
      { type: "h2", text: "What can a small business do about it?" },
      {
        type: "p",
        text: "Four honest options, in rising order of coverage. Answer it yourself, every time — free, and impossible past a certain volume. Return calls within minutes — better than hours, but the competitor who answered live is already ahead of you. Hire cover — a person answers during business hours, one call at a time, at a salary or contract price. Or use an answering service or an AI receptionist, which answer around the clock. We concede the strong versions of the alternatives in our head-to-heads with [Smith.ai](/articles/aihiddenleads-vs-smith-ai), [Rosie](/articles/aihiddenleads-vs-rosie), and [Goodcall](/articles/aihiddenleads-vs-goodcall) — each of them beats an unanswered phone, and we would rather you picked any of them than picked nothing.",
      },
      { type: "h2", text: "How does an AI receptionist change the math?" },
      {
        type: "p",
        text: "An AI receptionist answers on the first ring, at 2 p.m. and 2 a.m., and handles several calls at once — so the second caller never meets a busy signal. She answers questions from your own services and prices, books the appointment into your calendar during the call, and takes a proper message or transfers to you when a question needs a person. On the website, the same assistant appears as a live [video avatar](/articles/ai-receptionist-with-video-avatar), so the visitor who never dials gets answered too. That is the whole product: the call is answered, so the competitor conversation never happens.",
      },
      { type: "h2", text: "What does it cost to make sure every call gets answered?" },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes for busier phones. The live video avatar is an optional add-on at $79/mo whose first month is free for new customers this month, with the standard setup fee waived. Set that against the math above: for most businesses, one saved average job a month covers the plan several times over — and the callers you keep never learn your competitor's name.",
      },
      {
        type: "p",
        text: "The fastest way to see it is the [free live demo](/demo): Aspen answers on a preview of your own website in about 2 minutes, nothing installed. Try your own number problem the way your customers meet it — after hours, mid-job, second call at once — and watch what an answered call looks like from their side of the line.",
      },
      {
        type: "p",
        text: "See also: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours).",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "What does the 82% statistic mean?",
        a: "It comes from a CallRail survey of 1,000 U.S. consumers, published September 25, 2025: 82% of consumers say they would call a competitor if a business doesn't answer. In plain terms, most callers do not wait for a callback — they move to the next business on the list, so the first business to answer usually wins the job.",
      },
      {
        q: "What does an unanswered call cost a small business?",
        a: "Whatever your average job is worth, multiplied by the callers who would have booked. Count the calls you miss in a week, multiply by your average ticket, and that is the revenue walking to competitors. For a business with a $300 average job missing three bookable calls a week, the leak is roughly twelve average jobs a month.",
      },
      {
        q: "Do customers really give up after one unanswered call?",
        a: "Yes — the same CallRail survey found that 78% of customers have abandoned a business after an unanswered call. Some leave a message and keep searching anyway; a callback hours later often reaches someone who has already booked the competitor who answered first.",
      },
      {
        q: "How much does it cost to make sure every call is answered?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included; Professional is $199/mo with 1,200 minutes. Aspen answers 24/7, books into your calendar during the call, and the free live demo shows her working on a preview of your own website before you pay anything.",
      },
    ],
  },
);


// Batch 8 (2026-12-03): article 13 of the 24-article program — the
// after-hours question from the program report ("What Happens When a
// Customer Calls After Hours?"). Same discipline: Q&A-led H2 questions,
// the site's verified plan facts, the two approved CallRail statistics,
// a 4-question FAQ, and links to every live guide + demo.
ARTICLES.push(
  {
    slug: "what-happens-when-a-customer-calls-after-hours",
    path: "/articles/what-happens-when-a-customer-calls-after-hours",
    headline: "What Happens When a Customer Calls After Hours?",
    seoTitle: "What Happens When a Customer Calls After Hours? | AI Hidden Leads",
    description:
      "Your phone rings at 8:40 PM and nobody is there. What the caller does in the next ninety seconds — and what actually covers after-hours calls.",
    excerpt:
      "The shop is closed, the phone is ringing, and the caller is deciding. The after-hours call, minute by minute — and the coverage options that actually work.",
    image: "/articles/what-happens-when-a-customer-calls-after-hours.webp",
    imageAlt: "A quiet office after closing, dark except for a rotary desk phone lit by a warm lamp, a wall clock showing evening",
    targetKeyword: "customer calls after hours",
    datePublished: "2026-12-03",
    dateModified: "2026-12-03",
    body: [
      {
        type: "lead",
        text: "It is 8:40 on a Tuesday night. Your shop closed at six, your crew is home, and your phone is ringing on an empty desk. The caller found you on Google and needs help tonight or first thing tomorrow. Nobody answers. What happens in the next ninety seconds decides whether that customer is yours or your competitor's — and it follows a pattern researchers have measured: in a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer, and 78% of customers have abandoned a business after an unanswered call. Here is the after-hours call, minute by minute — and what actually fixes it.",
      },
      { type: "h2", text: "What happens in the first ninety seconds?" },
      {
        type: "p",
        text: "The phone rings four, five, six times. Then your voicemail greeting — the one that says you'll call back during business hours. The caller does a quick piece of math: leave a message and hope, or tap the next listing and talk to someone now. Most tap. Their problem is still unsolved, the next business on the list is one thumb-press away, and the moment costs more than it looks — we priced it in [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer). Nothing about your work, your prices, or your reviews entered the decision. The only thing the caller ever experienced was silence.",
      },
      { type: "h2", text: "Do callers leave a voicemail and wait?" },
      {
        type: "p",
        text: "Some do — and then they keep searching anyway, because the leak, the toothache, or the empty calendar slot is still there while they wait. The CallRail survey's second number is the one that should worry you: 78% of customers have abandoned a business after an unanswered call. Not complained about it — abandoned it. Your callback at 9 the next morning reaches a person who has already booked the business that answered at 8:40 the night before. Voicemail is not a queue; for most callers, it is the end of the conversation, and the booking went to whoever picked up.",
      },
      { type: "stats" },
      { type: "h2", text: "Why do customers call after hours at all?" },
      {
        type: "list",
        items: [
          "Because that is when they are free — people research and book around their own jobs, which means evenings and weekends, not your office hours.",
          "Because the problem happened then — a leak, a lockout, a breakdown, a pet that swallowed something. Emergencies do not keep office hours.",
          "Because tomorrow is already too late — the guests arrive Saturday, the flight leaves Friday, the listing closes this week. The caller is booking whoever can confirm tonight.",
          "Because your listing said you were open — search profiles and websites often show hours the phone doesn't keep, so the caller expected an answer.",
        ],
      },
      {
        type: "p",
        text: "After-hours calls are not edge-case traffic. For many trades and clinics they are the highest-intent calls of the day: the caller has a problem, a deadline, and a short list of businesses to try — in that order.",
      },
      { type: "h2", text: "What are the honest options for covering after-hours calls?" },
      {
        type: "p",
        text: "Five, in rising order of coverage. Voicemail plus fast callbacks: free, and it leaks every caller who won't wait. Forwarding the line to your own cell: works at very small volume — some owners do it for years — but the cost is your evenings, and a second simultaneous call still lands in voicemail. An answering service: real humans take a message around the clock, and the booking usually still waits for your callback; [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) is the honest side-by-side. Hiring: a receptionist covers business hours at a salary — [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) does that math — and a remote human service, covered in [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist), still answers one call at a time. And an AI receptionist: answers on the first ring at any hour, several callers at once, and finishes the booking during the call. Our head-to-heads with [Smith.ai](/articles/aihiddenleads-vs-smith-ai), [Rosie](/articles/aihiddenleads-vs-rosie), and [Goodcall](/articles/aihiddenleads-vs-goodcall) concede where each rival is stronger — every one of them beats an empty desk and a ringing phone.",
      },
      { type: "h2", text: "What should happen instead?" },
      {
        type: "p",
        text: "The call is answered on the first ring, by an assistant trained on your business. She answers the price and service questions from your own information, books the appointment into your calendar, sends the confirmation, and — for the genuinely urgent case — transfers the call to your phone under rules you set. You wake up to a booked job and a summary instead of a voicemail and a lost caller. The same coverage extends to your website, where the 10 PM visitor never dials at all: she meets a live [video avatar](/articles/ai-receptionist-with-video-avatar) instead of a silent page. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) — yes, when she can answer and book — and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) covers the exit nobody hears ring.",
      },
      { type: "h2", text: "How much does after-hours coverage cost?" },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included; Professional is $199/mo with 1,200 minutes for busier phones. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) breaks down how that compares with answering services and salaries, and the [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists the tests any provider — us included — should pass before you pay for after-hours cover.",
      },
      {
        type: "p",
        text: "Hear it from the caller's side: the [free live demo](/demo) puts Aspen on a preview of your own website in about 2 minutes, nothing installed. Or run the honest audit yourself tonight — call your own number after closing and listen to what your customers hear. That greeting is what stands between you and the next listing on Google.",
      },
      {
        type: "p",
        text: "See also: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call).",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "What happens when a customer calls my business after hours?",
        a: "In most small businesses, the phone rings out to voicemail. The caller then decides in seconds: leave a message and wait, or call the next business. In a CallRail survey of 1,000 U.S. consumers (September 25, 2025), 82% of consumers say they would call a competitor if a business doesn't answer — so the typical after-hours call ends with your competitor's phone ringing.",
      },
      {
        q: "Do callers really give up instead of waiting for a callback?",
        a: "Yes. The same CallRail survey found that 78% of customers have abandoned a business after an unanswered call. Some leave a message and keep searching anyway; by the time the callback comes, many have already booked the business that answered first.",
      },
      {
        q: "Can an AI receptionist really answer at 2 AM?",
        a: "Yes. Aspen answers on the first ring at any hour, including several callers at once. She answers questions from your services and prices, books into your calendar, and transfers genuinely urgent calls to your phone under rules you set. In the morning you get the summary and transcript of every call.",
      },
      {
        q: "How much does after-hours call coverage cost?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The free live demo shows Aspen working on a preview of your own website before you pay anything, and the video avatar add-on is free for the first month for new customers this month.",
      },
    ],
  },
  {
    slug: "the-real-cost-of-one-missed-call",
    path: "/articles/the-real-cost-of-one-missed-call",
    headline: "The Real Cost of One Missed Call",
    seoTitle: "The Real Cost of One Missed Call | AI Hidden Leads",
    description:
      "One missed call is not one lost ring. Do the worksheet math for your own business: job value, repeat work, referrals — and what stopping the leak costs.",
    excerpt:
      "A missed call costs more than the job you lost. The per-call economics, a three-number worksheet for your own business, and why callback speed decides the rest.",
    image: "/articles/the-real-cost-of-one-missed-call.webp",
    imageAlt: "An empty desk chair in cool shadow beside an invoice and calculator, while a desk phone rings in warm light on the other side of the desk",
    targetKeyword: "cost of a missed call",
    datePublished: "2026-12-04",
    dateModified: "2026-12-04",
    body: [
      {
        type: "lead",
        text: "Ask an owner what a missed call costs and most will shrug: one job, maybe. The honest answer is bigger, and you can work it out for your own business with three numbers you already know — what an average job is worth, how often a happy customer comes back, and how many people they tell. This is not the competitor story again; we told that in [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer), built on the CallRail survey of 1,000 U.S. consumers, published September 25, 2025, where 82% of consumers say they would call a competitor if a business doesn't answer. This article is the other half: the per-call economics, in your numbers, not anyone's averages.",
      },
      { type: "h2", text: "What is one missed call actually worth?" },
      {
        type: "p",
        text: "Start with the obvious layer: the job itself. If your average booked job is worth $350, a missed call that would have booked is $350 gone — not someday, but that day, to the business that answered. But most missed calls are not average jobs. People who phone instead of filling in a form usually have something urgent, specific, or expensive in mind: the repair that can't wait, the appointment that has to happen this week. And a caller who reaches you live converts far more often than a name on a callback list, because the conversation happens while the need is still hot. Price a missed call at your average job value and you are already understating it.",
      },
      { type: "h2", text: "How do you work out your own number?" },
      {
        type: "list",
        items: [
          "Your average job value — the typical invoice or first purchase a new customer makes. Call it A.",
          "Your repeat factor — how many times that customer buys again over the next few years if the first experience goes well. Call it R. Even a cautious 2 or 3 is common for services people need again.",
          "Your referral factor — how many new customers one happy customer sends you over time. Call it F. For most local businesses, 1 is a modest guess.",
        ],
      },
      {
        type: "p",
        text: "Now multiply: A × R × (1 + F). With an average job of $350, a repeat factor of 3, and one referral, one missed call is not $350 — it is $350 × 3 × 2, or $2,100 of lifetime work that walked to the next listing. Use your own figures; if yours are smaller, the point survives at almost any honest numbers. Then count how many calls a week ring out while you are on a job, with a customer, or closed — [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) walks through when those calls arrive. Five missed calls a week at even the plain $350 job value is $1,750 a week of first jobs alone, before repeat work and referrals enter it.",
      },
      { type: "stats" },
      { type: "h2", text: "Why does the cost multiply instead of stopping at one job?" },
      {
        type: "p",
        text: "Because a customer is an annuity, not a transaction. The first job is the smallest part of what a good first answer buys you: the repeat visits, the family members added, the neighbor who asks who fixed your problem. A missed call loses all of that at once, and it loses it silently — there is no complaint, no bad review, no record in your system that the caller ever existed. The CallRail survey's quieter number belongs here: 78% of customers have abandoned a business after an unanswered call. Abandoned means the repeat factor and the referral factor went to zero together, and the business rarely finds out why its phone-driven work thinned out.",
      },
      { type: "h2", text: "Why does callback speed change the math?" },
      {
        type: "p",
        text: "Because the caller's need does not pause while your voicemail sits unheard. In the first minutes after a missed call, a callback can still save the job — the caller is still holding the phone. An hour later they have spoken to someone else; by the next morning they have an appointment booked and your callback is an interruption, not a rescue. That is why the honest comparisons matter: [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) shows where a message-taking service still leaves the booking waiting on your callback, [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) prices the human option honestly, and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) covers the remote-human middle ground. Our head-to-heads with [Smith.ai](/articles/aihiddenleads-vs-smith-ai), [Rosie](/articles/aihiddenleads-vs-rosie), and [Goodcall](/articles/aihiddenleads-vs-goodcall) concede where each rival is stronger — any of them beats a callback race you keep losing.",
      },
      { type: "h2", text: "What about the calls that never reach your phone?" },
      {
        type: "p",
        text: "The worksheet so far only counts callers who dialed. Your website has the same leak in silence: a visitor who lands at 10 PM, can't ask a question, and leaves has cost you exactly the same lifetime value — you just never heard a ring. A live [video avatar](/articles/ai-receptionist-with-video-avatar) on the page answers and books that visitor instead. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) answers the skeptic's question head-on, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) explains how the same assistant covers both doors — phone and page — with one knowledge base about your business.",
      },
      { type: "h2", text: "What does stopping the leak cost?" },
      {
        type: "p",
        text: "Set the worksheet next to the fix. AI Hidden Leads Premium is $99/mo with 400 voice minutes included; Professional is $199/mo with 1,200 minutes for busier phones. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. If one saved call a month is worth even the plain first-job value in your worksheet, the service has paid for itself several times over — and the [cost guide](/articles/ai-receptionist-cost) shows how that compares with salaries and answering services, while the [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists the tests any provider, us included, should pass before you spend anything.",
      },
      {
        type: "p",
        text: "Run your own three numbers before you decide anything. Then hear what your callers hear: the [free live demo](/demo) puts Aspen on a preview of your own website in about 2 minutes, nothing installed — and you can phone the demo line and test the callback race from the caller's side of it. One missed call is never just one missed call. Now you know what yours costs.",
      },
      {
        type: "p",
        text: "See also: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments).",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "How much does one missed call cost a small business?",
        a: "It depends on your own numbers: multiply your average job value by how often a customer returns, then by one plus how many referrals a happy customer sends. For an average job of $350, three repeat purchases and one referral, one missed call is about $2,100 of lifetime work — far more than the single job most owners picture.",
      },
      {
        q: "Why is a missed call worth more than the first job?",
        a: "Because a new customer is repeat work and referrals, not one transaction. When a call goes unanswered, all of that goes at once — and silently. In a CallRail survey of 1,000 U.S. consumers (September 25, 2025), 78% of customers have abandoned a business after an unanswered call.",
      },
      {
        q: "Does calling back quickly fix a missed call?",
        a: "Sometimes, in the first minutes — while the caller is still looking. But 82% of consumers say they would call a competitor if a business doesn't answer, so by the time most callbacks happen, the caller has usually booked whoever picked up first. Answering on the first ring removes the race entirely.",
      },
      {
        q: "How much does it cost to stop missing calls?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — so one saved job a month typically covers the plan on its own.",
      },
    ],
  },
  {
    slug: "how-an-ai-receptionist-books-appointments",
    path: "/articles/how-an-ai-receptionist-books-appointments",
    headline: "How an AI Receptionist Books Appointments, Step by Step",
    seoTitle: "How an AI Receptionist Books Appointments, Step by Step | AI Hidden Leads",
    description:
      "From first ring to confirmed booking: the seven steps an AI receptionist follows — answer, qualify, collect, check the live calendar, confirm, remind.",
    excerpt:
      "The greeting, the questions, the live calendar check, the confirmation text: the seven steps between a ringing phone and a booked appointment, in order.",
    image: "/articles/how-an-ai-receptionist-books-appointments.webp",
    imageAlt: "A smiling caller holding a phone on one side, and a friendly AI receptionist on a laptop screen placing an appointment card into a wall calendar on the other",
    targetKeyword: "how does an ai receptionist book appointments",
    datePublished: "2026-12-05",
    dateModified: "2026-12-05",
    body: [
      {
        type: "lead",
        text: "Booking an appointment sounds simple until you watch it happen over the phone: the greeting, the questions, the calendar shuffle, the confirmation. A good human receptionist runs those steps so smoothly you never notice them. An AI receptionist follows the same steps — she just never misses the call that starts them. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer — [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer) does that math — so the booking process only matters if somebody picks up. Here is the whole sequence, step by step, from first ring to confirmed appointment.",
      },
      { type: "h2", text: "Step 1: She answers on the first ring — in your business's name" },
      {
        type: "p",
        text: "No ring-out, no voicemail greeting. The caller hears your business's name and a question that starts the booking: what do you need, and when? She is trained on your services, your prices, and your hours, so the conversation opens with your facts, not a script. And the hour doesn't matter: the 8:40 PM caller in [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) gets the same first ring as the 10 AM one.",
      },
      { type: "h2", text: "Step 2: She works out what the caller actually needs" },
      {
        type: "p",
        text: "People rarely call asking for the exact service name on your price list. She asks the questions you would ask — the ones that separate a quick fix from a full job, a first visit from a follow-up — and matches the caller to the right service and the right appointment length. If the call sounds urgent, your rules decide what happens: she can flag it, or transfer the caller straight to your phone while she has them on the line.",
      },
      { type: "h2", text: "Step 3: She collects the details a booking needs" },
      {
        type: "p",
        text: "A name, a callback number, and the specifics of the job. On the phone there is no form to fill in, so she takes the details by voice and reads them back — the name spelled out, the number repeated digit by digit — before anything is booked. That read-back is not politeness; it is the difference between a confirmed appointment and a no-show caused by one wrong digit in a phone number.",
      },
      { type: "h2", text: "Step 4: She checks your real calendar — not a copy of it" },
      {
        type: "p",
        text: "This is the step that separates booking from message-taking. She looks at your live availability, offers the caller the earliest slot that fits — or the time they asked for, if it's open — and holds it while the details are confirmed. Two callers at the same moment see the same live calendar, so a slot can never be promised twice. A service that only takes a message can't run this step at all; [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) shows exactly where that leaves the booking — waiting on your callback.",
      },
      { type: "stats" },
      { type: "h2", text: "Step 5: She confirms the booking back to the caller" },
      {
        type: "p",
        text: "Before the call ends, the caller hears the whole appointment read back plainly: the service, the day, the time, and where. If anything is wrong, this is the moment it gets fixed — while the caller is still on the line, not in a callback tomorrow. Only when the caller agrees does the booking land in your calendar.",
      },
      { type: "h2", text: "Step 6: The confirmation and the reminders go out on their own" },
      {
        type: "p",
        text: "The caller gets a confirmation with the appointment details, and a reminder before the day — the two messages that quietly decide whether people show up. You get the other half: a summary of the booking and the full record of the call, so the morning starts with a calendar that's already filled instead of a voicemail box that's already too late.",
      },
      { type: "h2", text: "Step 7: Reschedules and cancellations take the same path" },
      {
        type: "p",
        text: "When a caller phones back to move an appointment, she finds the existing booking, offers the new times, and moves it — applying your rules on notice periods the way you set them. Nothing falls through because the person who took the original booking is off today; the assistant who booked it is the same one who moves it, at any hour.",
      },
      { type: "h2", text: "Does the same booking flow work on your website?" },
      {
        type: "p",
        text: "Yes — the same assistant, the same calendar, the same seven steps, with a face. A live [video avatar](/articles/ai-receptionist-with-video-avatar) greets the visitor, answers from the same knowledge of your business, and books into the same calendar your phone callers reach. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) answers the skeptic honestly, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) walks through how one assistant covers both doors — phone and page — without a second system to keep in sync.",
      },
      { type: "h2", text: "How is this different from hiring or outsourcing the phones?" },
      {
        type: "p",
        text: "A hired receptionist runs these steps beautifully — inside business hours, one call at a time, at a salary; [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) does that math without flinching. A remote human service widens the hours but still answers one caller at a time, covered in [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist). Our head-to-heads with [Smith.ai](/articles/aihiddenleads-vs-smith-ai), [Rosie](/articles/aihiddenleads-vs-rosie), and [Goodcall](/articles/aihiddenleads-vs-goodcall) concede where each is stronger. Underneath all of it sits the same economics: [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call) — a booking process this smooth is worth nothing on the calls nobody answers, and 78% of customers have abandoned a business after an unanswered call.",
      },
      { type: "h2", text: "What does it cost to have every call end in a booking?" },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included; Professional is $199/mo with 1,200 minutes for busier phones. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries and answering services, and the [buyer's checklist](/articles/best-ai-receptionist-for-small-business) lists the booking tests any provider — us included — should pass before you pay for any of it.",
      },
      {
        type: "p",
        text: "Walk the steps as your own customer: the [free live demo](/demo) puts Aspen on a preview of your own website in about 2 minutes, nothing installed. Ask her to book you an appointment, change it, then change it back — and watch all seven steps happen in one short conversation.",
      },
      {
        type: "p",
        text: "See also: [can she answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business).",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Can an AI receptionist book into my actual calendar?",
        a: "Yes. She checks your live availability while the caller is on the line, offers real open slots, holds the chosen one during the call, and writes the confirmed booking into the same calendar you already use — so two callers can never be promised the same slot.",
      },
      {
        q: "What information does she collect before booking?",
        a: "The caller's name, a callback number, and the specifics of what they need — the service, the problem, the timing. She reads the details back, spelling the name and repeating the number digit by digit, so a booking never fails over one wrong digit.",
      },
      {
        q: "What happens if a caller would rather talk to a person?",
        a: "Your rules decide. Urgent cases can be transferred straight to your phone while the caller is on the line, and anything the caller insists on handling with a human gets passed to you with a summary — nobody is trapped talking to an assistant.",
      },
      {
        q: "How much does an AI receptionist that books appointments cost?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you test the whole booking flow before paying anything.",
      },
    ],
  },
);
ARTICLES.push(
  {
    slug: "can-an-ai-receptionist-answer-questions-about-my-business",
    path: "/articles/can-an-ai-receptionist-answer-questions-about-my-business",
    headline: "Can an AI Receptionist Answer Questions About MY Business?",
    seoTitle: "Can an AI Receptionist Answer Questions About My Business? | AI Hidden Leads",
    description:
      "How an AI receptionist learns your services, prices, hours and policies — and what she says when a caller asks something she doesn't know.",
    excerpt:
      "She learns your business from your website and your answers: services, prices, hours, policies. Here is what she can answer, and what she hands to you.",
    image: "/articles/can-an-ai-receptionist-answer-questions-about-my-business.webp",
    imageAlt: "A business owner handing his notes to a friendly AI receptionist on a laptop, while the receptionist answers a customer's phone call",
    targetKeyword: "can an ai receptionist answer questions about my business",
    datePublished: "2026-12-06",
    dateModified: "2026-12-06",
    body: [
      {
        type: "lead",
        text: "Yes — if she is trained on your business, and that training is the whole job. An AI receptionist does not answer from general knowledge of your industry; she answers from your website, your services, your prices, your hours and the policies you set. Ask her what YOU charge, when YOU open, and whether YOU offer a service, and she answers with your facts. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer — so the first win is picking up; the second is answering like she works there. [What an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer) does that math.",
      },
      { type: "h2", text: "Where does she learn about my business?" },
      {
        type: "p",
        text: "From the same places a new hire would. Setup starts with your website — your services, prices, service area, hours and the questions your pages already answer. Then comes the part a website never covers: the setup questions you answer about how you actually run things — what you charge for a first visit, what you never promise, which jobs you turn down, and who gets transferred to your phone. Those answers become her knowledge of your business, in your words.",
      },
      { type: "h2", text: "What kinds of questions can she answer?" },
      {
        type: "p",
        text: "The questions your customers actually ask, which are mostly the same twenty: What do you charge? Are you open Saturday? Do you serve my area? How long does it take? Do you offer estimates? What should I bring? She answers those instantly, in your business's name, and then moves the conversation forward — offering a booking, which [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments) walks through. That is the difference from a service that only takes a message: [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) shows where message-taking leaves the caller's real question — waiting on your callback.",
      },
      { type: "stats" },
      { type: "h2", text: "What happens when she doesn't know the answer?" },
      {
        type: "p",
        text: "She says so — plainly — and does the useful thing instead: takes the caller's name and number, passes you the question with a summary, or transfers the caller straight to your phone if your rules say so. What she never does is invent an answer. A made-up price or a promised date you can't keep costs more than an honest 'let me have the owner confirm that' — [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call) is about lost trust as much as lost calls. You also see every unanswered question in your call summaries, so each gap becomes a one-line addition to her knowledge.",
      },
      { type: "h2", text: "Can I control what she says — and what she never says?" },
      {
        type: "p",
        text: "Yes, and you should. You set the guardrails: never quote a firm price where yours depend on the job, never promise what an insurer will cover, never offer a service you don't provide, never claim to be human. Owners who have trained a person at the front desk will recognize the work — it is the same briefing, given once, and she remembers it on every call. A person you hire can still out-answer her on the odd, judgment-heavy question; [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) concedes that honestly, and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) covers the remote-human middle ground.",
      },
      { type: "h2", text: "Does she answer the same way on my website?" },
      {
        type: "p",
        text: "Yes — one knowledge base, two doors. The same training that answers your phone answers your website visitors, by voice and chat, and with the [live video avatar](/articles/ai-receptionist-with-video-avatar) she answers face to face. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) answers the skeptic, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) shows the two doors working as one system — so a price quoted on your site at noon is the price quoted on your phone at midnight.",
      },
      { type: "h2", text: "What about questions at 2 AM, or two callers at once?" },
      {
        type: "p",
        text: "Same answers, same patience. Her knowledge doesn't clock out: [what happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) follows the night caller minute by minute. And because she is software, a second caller doesn't get a busy signal or a shallower answer — each caller gets the full knowledge base. That consistency is the quiet advantage over every human arrangement: the answer never depends on who picked up, how busy the office is, or whether your best person is on lunch.",
      },
      { type: "h2", text: "How do the big answering services compare on business knowledge?" },
      {
        type: "p",
        text: "Human-backed services answer from a script you give them, and a good script covers the basics — but the operator answering your call tonight may be reading your business's facts for the first time. Our head-to-heads concede where each rival is stronger: [Smith.ai](/articles/aihiddenleads-vs-smith-ai) pairs AI with real people, [Rosie](/articles/aihiddenleads-vs-rosie) is a focused phone product, and [Goodcall](/articles/aihiddenleads-vs-goodcall) prices by caller. The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns this into tests: ask any provider — us included — your ten hardest customer questions before you pay, and score the answers.",
      },
      { type: "h2", text: "What does it cost to have your questions answered on every call?" },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included; Professional is $199/mo with 1,200 minutes for busier phones. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries and answering services. Setup includes the training itself — your website read, your setup questions answered, your guardrails set.",
      },
      {
        type: "p",
        text: "Test her knowledge the way a customer would: the [free live demo](/demo) puts Aspen on a preview of your own website in about 2 minutes, nothing installed. Ask her your prices, your hours, your trickiest policy question — then ask her something she shouldn't know, and watch her hand it back honestly instead of inventing an answer.",
      },
      {
        type: "p",
        text: "See also: [putting her on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes).",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Can an AI receptionist really answer questions about my specific business?",
        a: "Yes. She is trained on your website, your services, your prices, your hours and the policies you set during setup — so she answers with your facts, in your business's name, not with general industry information.",
      },
      {
        q: "What does she say when a caller asks something she doesn't know?",
        a: "She says so plainly, takes the caller's name and number, and passes you the question with a summary — or transfers the caller to your phone if your rules say so. She never invents a price, a date or a policy.",
      },
      {
        q: "How long does it take to train her on my business?",
        a: "Setup starts with a read of your website, then a short set of questions only you can answer — pricing rules, services you don't offer, who gets transferred. Most owners finish in one sitting, and you can add answers any time a new question shows up in your call summaries.",
      },
      {
        q: "How much does an AI receptionist that knows my business cost?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you test her on your own business questions first.",
      },
    ],
  },
  {
    slug: "how-to-put-an-ai-receptionist-on-your-website-in-30-minutes",
    path: "/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes",
    headline: "How to Put an AI Receptionist on Your Website in About 30 Minutes",
    seoTitle: "How to Put an AI Receptionist on Your Website in About 30 Minutes | AI Hidden Leads",
    description:
      "The five steps to put an AI receptionist on your website in about 30 minutes: demo her on your own site, teach her your business, connect phone and calendar.",
    excerpt:
      "Five steps, about 30 minutes of your time: see her on your own site first, teach her your facts, pick a voice, connect your phone, test her, go live.",
    image: "/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes.webp",
    imageAlt: "A business owner at his desk looking at a laptop where a smiling AI receptionist with a headset greets him on his website",
    targetKeyword: "how to put an ai receptionist on your website",
    datePublished: "2026-12-07",
    dateModified: "2026-12-07",
    body: [
      {
        type: "lead",
        text: "Yes — and most of the 30 minutes is you answering questions about your own business, not wrestling with technology. There is nothing to install before you start: you see her working on a preview of your own website first, teach her your services and prices, pick her voice, connect your phone, test her like a customer, and go live. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer — [what an unanswered call really costs you](/articles/call-a-competitor-if-business-doesnt-answer) is why owners do this in one sitting instead of someday.",
      },
      { type: "h2", text: "What do I need before I start?" },
      {
        type: "p",
        text: "Three things: your website address, the phone number you want urgent callers transferred to, and about 30 quiet minutes — a phone is fine, no computer required. If you book appointments, have your calendar handy too. That is the whole list. You do not need a developer, a new website, or a new phone number, and you do not pay anything to look: the first step is a free preview on your own site.",
      },
      { type: "h2", text: "Step one: what does she look like on MY website?" },
      {
        type: "p",
        text: "Start there, because it takes about 2 minutes and settles the biggest question — will visitors actually use her? The [free live demo](/demo) puts Aspen on a preview of your own website, with your business's name and facts, nothing installed on your real site. Talk to her the way your customers would. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) covers what visitors do, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) explains why the face changes the conversation. If the preview doesn't impress you, you have spent 2 minutes, not 30.",
      },
      { type: "h2", text: "Step two: how does she learn my business?" },
      {
        type: "p",
        text: "Setup reads your website — services, prices, service area, hours — then asks you the questions a website never answers: what you never promise, which jobs you turn down, who gets transferred to your phone. [Can an AI receptionist answer questions about my business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business) walks through exactly what she learns and what she refuses to invent. This step is most of your 30 minutes, and it is the same briefing you would give a new hire — given once, remembered on every call and every visit.",
      },
      { type: "stats" },
      { type: "h2", text: "Step three: do I pick her voice and face?" },
      {
        type: "p",
        text: "Yes. You choose her voice and, if you want the [live video avatar](/articles/ai-receptionist-with-video-avatar), her on-screen presenter, plus the greeting she opens with — your business's name, in your words. The avatar is an optional add-on, not a requirement: voice-only on your phone and website chat works from the same setup. Owners who skip the face usually come back for it after watching the demo, because a face holding a conversation is the thing callers and visitors remember.",
      },
      { type: "h2", text: "Step four: how do my phone and calendar connect?" },
      {
        type: "p",
        text: "Your existing number stays yours — calls forward to her when you can't pick up, and she transfers urgent callers straight back to your phone under rules you set. [What happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) follows that handoff at 2 AM. For bookings, she checks your calendar and holds a slot while the caller decides: [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments) shows the whole exchange, including the confirmation text the caller gets.",
      },
      { type: "h2", text: "Step five: how do I test her before she goes live?" },
      {
        type: "p",
        text: "The same way you would test a person: call her. Ask your prices, your hours, your trickiest policy question — then ask something she shouldn't know and confirm she hands it back honestly instead of inventing an answer. Fix any gap with a one-line addition and test again; most owners need one short round. Then she goes live on your website and your phone, and [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call) starts shrinking the same day — every call answered, every visitor greeted, around the clock.",
      },
      { type: "h2", text: "What if my website is old — or I barely have one?" },
      {
        type: "p",
        text: "She still works. The phone side needs no website at all, and a simple site gives her enough to learn from; the setup questions fill the gaps either way. Be honest about the trade-offs, though: a service that only takes messages is cheaper and shallower — [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) draws that line — and a human hire still wins on judgment-heavy conversations, which [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) concede plainly. The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns all of this into questions to ask any provider, us included.",
      },
      { type: "h2", text: "How do the alternatives handle setup?" },
      {
        type: "p",
        text: "Human-backed [Smith.ai](/articles/aihiddenleads-vs-smith-ai) onboards with scripts and real people behind the AI; [Rosie](/articles/aihiddenleads-vs-rosie) is a focused phone product with a quick start of its own; [Goodcall](/articles/aihiddenleads-vs-goodcall) prices by unique caller instead of minutes. Each is a legitimate choice for the right business. The difference here is the order of events: you watch her work on your own website before you commit to anything, and the same setup serves your phone, your website chat and your video avatar — one training, three doors.",
      },
      { type: "h2", text: "What does it cost to be live today?" },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included; Professional is $199/mo with 1,200 minutes for busier phones. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries, answering services and per-minute rivals. Your 30 minutes of setup time is included in the plan — the teaching, the voice pick and the testing above are the setup.",
      },
      {
        type: "p",
        text: "Start the clock the honest way: run the [free live demo](/demo) on your own website first — about 2 minutes, nothing installed, no card. If she handles your business the way the preview promises, the remaining steps in this guide are the rest of your half hour, and she can be greeting your visitors tonight.",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
{
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "How long does it really take to put an AI receptionist on my website?",
        a: "About 30 minutes of your time: roughly 2 minutes to preview her on your own site, most of the rest answering setup questions about your services, prices and rules, then a short test call before she goes live. There is nothing to install before you start.",
      },
      {
        q: "Do I need a developer or a new website?",
        a: "No. Setup starts from the website you already have — she learns from it, and the setup questions cover what it doesn't say. The phone side works even if your website is minimal, and you keep your existing phone number.",
      },
      {
        q: "What does she need to learn before she can answer visitors?",
        a: "Your services, prices, hours, service area and policies — read from your website, plus your answers on what you never promise, which jobs you turn down, and which callers get transferred to your phone. You can add answers any time a new question appears.",
      },
      {
        q: "How much does it cost to put an AI receptionist on my website?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you preview her on your own website first.",
      },
    ],
  },

);

ARTICLES.push(
  {
    slug: "ai-receptionist-for-real-estate-agents",
    path: "/articles/ai-receptionist-for-real-estate-agents",
    headline: "AI Receptionist for Real Estate Agents: Answer Every Buyer and Seller Call",
    seoTitle: "AI Receptionist for Real Estate Agents | AI Hidden Leads",
    description:
      "An AI receptionist for real estate agents answers every call, books showings, captures buyer and seller leads, and greets website visitors — 24/7.",
    excerpt:
      "Agents miss calls at showings, closings and open houses — exactly when buyers and sellers call. Here is how an AI receptionist answers, books showings and captures the lead instead.",
    image: "/articles/ai-receptionist-for-real-estate-agents.webp",
    imageAlt: "A real estate agent showing a sunny house to a couple, beside an office desk where a video receptionist on a laptop answers a ringing phone",
    targetKeyword: "ai receptionist for real estate agents",
    datePublished: "2026-12-08",
    dateModified: "2026-12-08",
    body: [
      {
        type: "lead",
        text: "Yes — real estate is one of the clearest fits for an AI receptionist, because an agent's work happens away from a desk while the calls keep coming. She answers every call in your name, answers listing questions from your own facts, books showings into your calendar, captures buyer and seller details, and transfers urgent callers straight to your phone. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer — and a buyer who cannot reach you has a phone full of other agents. [What that unanswered call costs](/articles/call-a-competitor-if-business-doesnt-answer) is the math behind this whole page.",
      },
      { type: "h2", text: "Why do agents miss calls at exactly the wrong moment?" },
      {
        type: "p",
        text: "Your day is showings, open houses, inspections, closings and the driving between them — with your phone on silent out of respect for the client in front of you. That is precisely when a new buyer sees your sign, a seller decides to interview agents, or a past client thinks of you for a referral. Voicemail feels safe, but the same CallRail survey found that 78% of customers have abandoned a business after an unanswered call. [What happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) is only half the story in real estate: your after-hours start at 10 AM, the moment you walk into a showing.",
      },
      { type: "h2", text: "What does she tell a buyer who calls about a listing?" },
      {
        type: "p",
        text: "She answers from the facts you give her: the listed price, beds and baths, open-house times, showing windows, parking, HOA basics and the neighborhood details you supply. [Can an AI receptionist answer questions about your business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business) explains how that knowledge is built from your website and your setup answers — and where it stops. If a caller asks something outside those facts — a price cut that has not posted, a repair history she does not have — she says so plainly, takes the caller's name and number, and flags the question for you instead of inventing an answer about someone else's largest purchase.",
      },
      { type: "stats" },
      { type: "h2", text: "Can she book a showing while you are with another client?" },
      {
        type: "p",
        text: "Yes. She checks your calendar, offers the showing windows you allow, holds a slot while the caller decides, and sends the confirmation text — the same flow [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments) walks through. She captures the details you want up front — name, mobile number, the listing they asked about, and whether they are pre-approved, if you ask her to ask. Reschedules and cancellations land in the same calendar, so you come out of your showing to a booked next one, not a voicemail and a callback race.",
      },
      { type: "h2", text: "How does she handle a seller who wants to know what their home is worth?" },
      {
        type: "p",
        text: "Carefully — and never by quoting a number. A valuation is your professional judgment, delivered by you. She captures the property address, the owner's timeline and reason for selling, and books the listing appointment or valuation call with you. A seller who sounds ready to move fast gets transferred to your phone under the rules you set, because that is the call no agent wants summarized after the fact. What she removes is the silence between the seller's first impulse and your first conversation — the gap where [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call) quietly becomes a listing signed with someone else.",
      },
      { type: "h2", text: "What happens on your website at 10 PM?" },
      {
        type: "p",
        text: "Buyers browse listings at night, and most agent websites answer them with a contact form. With the [live video avatar](/articles/ai-receptionist-with-video-avatar), a visitor is greeted face to face, can ask about a listing out loud, and can book a showing on the spot. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) covers what visitors really do, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) explains why the face holds attention a form never gets. It is one knowledge base behind both doors: update a listing fact once and your phone and your website say the same thing.",
      },
      { type: "h2", text: "What does she never do?" },
      {
        type: "p",
        text: "She never invents a price, a status or a showing time; never gives legal, contract or financing advice; never negotiates terms; and never promises a sale price or a timeline. Those guardrails are yours to set at setup, and honest work still belongs to you — negotiation, pricing judgment and the relationship itself. That is the same concession [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) make plainly: a good human beats software on judgment-heavy conversations. She exists so the judgment-heavy conversations actually reach you.",
      },
      { type: "h2", text: "How is this different from an answering service or an assistant?" },
      {
        type: "p",
        text: "An answering service takes a message and hands you a callback; [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) draws that line. A part-time assistant covers the hours they work, not your evenings and weekends. Among software, human-backed [Smith.ai](/articles/aihiddenleads-vs-smith-ai) puts real people behind its AI, [Rosie](/articles/aihiddenleads-vs-rosie) is a focused phone product, and [Goodcall](/articles/aihiddenleads-vs-goodcall) prices by unique caller — each a legitimate choice for the right practice. The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns the differences into questions to ask any provider, us included.",
      },
      { type: "h2", text: "What does it cost a solo agent or a small team?" },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included — enough for most solo agents — and Professional is $199/mo with 1,200 minutes for teams and heavy listing volume. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries, answering services and per-minute rivals. Setup takes [about 30 minutes on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes): teach her your listings, your areas and your transfer rules once, and she works every showing day after.",
      },
      {
        type: "p",
        text: "See her the way a buyer would: run the [free live demo](/demo) on your own website — about 2 minutes, nothing installed, no card. Ask her about one of your listings, try to book a showing, then ask her something she should not answer. If she handles your business the way the preview promises, every call you take from a showing comes back to a calendar that filled itself while you were working.",
      },
          {
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Can an AI receptionist really book showings?",
        a: "Yes. She checks your calendar, offers the showing windows you allow, holds a slot while the caller decides, books it and sends a confirmation text. She also captures the caller's name, mobile number and the listing they asked about, plus pre-approval status if you ask her to ask.",
      },
      {
        q: "Will she quote a price or a valuation for a home?",
        a: "No. She states listed prices and listing facts you have given her, and she never quotes a valuation, promises a sale price or gives legal, contract or financing advice. A seller asking what their home is worth gets a booked valuation appointment with you — or a transfer to your phone if you set that rule.",
      },
      {
        q: "What happens when a caller needs me personally?",
        a: "She transfers them to your phone under rules you set — for example, a ready-to-list seller or a caller asking for you by name. Everyone else gets their question answered or their showing booked, and you receive a summary of every call either way.",
      },
      {
        q: "How much does an AI receptionist cost for a real estate agent?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you preview her on your own website first.",
      },
    ],
  },
);


ARTICLES.push(
  {
    slug: "ai-receptionist-for-law-firms",
    path: "/articles/ai-receptionist-for-law-firms",
    headline: "AI Receptionist for Law Firms: Answer Every Client Call, Book Every Consultation",
    seoTitle: "AI Receptionist for Law Firms | AI Hidden Leads",
    description:
      "An AI receptionist for law firms answers every call, runs calm intake, books consultations and greets website visitors — 24/7, without giving legal advice.",
    excerpt:
      "Attorneys miss calls in court, depositions and client meetings — exactly when new clients call. Here is how an AI receptionist answers, runs intake and books the consultation instead.",
    image: "/articles/ai-receptionist-for-law-firms.webp",
    imageAlt: "An empty law office desk with a ringing phone in cool shadow, beside a warm sunlit desk where a video receptionist on a laptop greets a visitor",
    targetKeyword: "ai receptionist for law firms",
    datePublished: "2026-12-09",
    dateModified: "2026-12-09",
    body: [
      {
        type: "lead",
        text: "Yes — law firms are a strong fit for an AI receptionist, because an attorney's work happens in court, in depositions and behind a closed office door, while the calls keep coming. She answers every call in your firm's name, answers practice questions from your own facts, runs the intake questions you choose, books consultations into your calendar, and transfers urgent callers straight to your phone. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer — and a person with a legal problem usually has two or three firm names, not one. [What that unanswered call costs](/articles/call-a-competitor-if-business-doesnt-answer) is the math behind this whole page.",
      },
      { type: "h2", text: "Why do attorneys miss calls at exactly the wrong moment?" },
      {
        type: "p",
        text: "Your day is court appearances, depositions, mediations, client meetings and the focused drafting time between them — with your phone on silent, as it should be. That is precisely when a new client decides to call about an arrest, an accident, a custody problem or papers they were just served. Voicemail feels safe, but the same CallRail survey found that 78% of customers have abandoned a business after an unanswered call. [What happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) is only half the story in a law practice: your after-hours start the moment a judge calls the case.",
      },
      { type: "h2", text: "What does she tell a caller who asks about their problem?" },
      {
        type: "p",
        text: "She answers from the facts you give her: your practice areas, the kinds of matters you accept, your consultation process, whether the first consultation is free or paid, office hours, location and parking, and what a new client should bring. [Can an AI receptionist answer questions about your business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business) explains how that knowledge is built from your website and your setup answers — and where it stops. If a caller asks something outside those facts — whether their case is strong, what a settlement might look like — she says plainly that an attorney has to answer that, takes the caller's name and number, and flags the question for you instead of guessing about someone's legal future.",
      },
      { type: "stats" },
      { type: "h2", text: "Can she run intake and book a consultation while you are in court?" },
      {
        type: "p",
        text: "Yes. She asks the intake questions you set — name, mobile number, the type of matter, the other party's name so you can run a conflict check, and any date the caller says matters — then checks your calendar and books the consultation, the same flow [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments) walks through in full. She never runs the conflict check herself and never promises the firm will take the case; she collects the facts so your first look at the file is an informed one. You come out of court to a booked consultation and a clean intake note, not a voicemail and a callback race — and you avoid [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call) quietly becoming a client signed with the firm down the street.",
      },
      { type: "h2", text: "How does she handle a caller who says a deadline is close?" },
      {
        type: "p",
        text: "Carefully — and never by doing the math. She never calculates a filing deadline, never interprets a court date, and never tells a caller they have plenty of time. She records the date exactly as the caller states it, marks the intake urgent under the rules you set, and transfers the caller to your phone when your rules say to — for example, someone served with papers, or a caller asking for you by name. What she removes is the silence between a frightened person's first call and your first conversation with them.",
      },
      { type: "h2", text: "What happens on your website at 9 PM?" },
      {
        type: "p",
        text: "Legal problems do not keep office hours: people search for a lawyer at night, after an accident, an arrest in the family, or a letter they do not understand. Most firm websites answer them with a contact form. With the [live video avatar](/articles/ai-receptionist-with-video-avatar), a visitor is greeted face to face, can describe their matter out loud, and can book a consultation. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) covers what visitors really do, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) explains why the face holds attention a form never gets. It is one knowledge base behind both doors: update a practice fact once and your phone and your website say the same thing.",
      },
      { type: "h2", text: "What does she never do?" },
      {
        type: "p",
        text: "She never gives legal advice; never predicts an outcome, quotes a settlement or estimates what a case is worth; never calculates a deadline; and never tells a caller the firm will represent them — no attorney-client relationship forms on a receptionist call, hers included. Those guardrails are yours to set at setup, and the judgment work still belongs to you. That is the same concession [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) make: a good human beats software on judgment-heavy conversations. She exists so the judgment-heavy conversations actually reach you.",
      },
      { type: "h2", text: "How is this different from an answering service or a legal intake service?" },
      {
        type: "p",
        text: "An answering service takes a message and hands you a callback; [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) draws that line. Dedicated legal intake services put trained humans on the phone, which some firms prefer for sensitive matters — a genuine strength, priced accordingly. Among software, human-backed [Smith.ai](/articles/aihiddenleads-vs-smith-ai) puts real people behind its AI, [Rosie](/articles/aihiddenleads-vs-rosie) is a focused phone product, and [Goodcall](/articles/aihiddenleads-vs-goodcall) prices by unique caller — each a legitimate choice for the right practice. The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns the differences into questions to ask any provider, us included.",
      },
      { type: "h2", text: "What does it cost a solo practice or a small firm?" },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included — enough for most solo practices — and Professional is $199/mo with 1,200 minutes for firms with heavier call volume. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries, answering services and per-minute rivals. Setup takes [about 30 minutes on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes): teach her your practice areas, your intake questions and your transfer rules once, and she works every court day after.",
      },
      {
        type: "p",
        text: "See her the way a client would: run the [free live demo](/demo) on your website — about 2 minutes, nothing installed, no card. Ask her about a matter you accept, try to book a consultation, then ask her something she should not answer. If she handles your firm the way the preview promises, every call you take in court comes back to a calendar that filled itself while you were working.",
      },
      {
        type: "p",
        text: "See also: [for realtors](/articles/ai-receptionist-for-real-estate-agents).",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Can an AI receptionist really run legal intake?",
        a: "She runs the intake questions you set — the caller's name, mobile number, type of matter, the other party's name and any date the caller says matters — and books the consultation into your calendar. She never runs the conflict check herself, gives legal advice or promises the firm will take the case; those decisions stay with you.",
      },
      {
        q: "Will she give a caller legal advice or a case estimate?",
        a: "No. She never gives legal advice, predicts an outcome, quotes a settlement or calculates a filing deadline. A caller asking whether their case is strong is told plainly that an attorney has to answer that, and the question is flagged for you with their name and number.",
      },
      {
        q: "What happens when a caller needs me personally?",
        a: "She transfers them to your phone under rules you set — for example, a caller who was just served, or someone asking for you by name. Everyone else gets their question answered or their consultation booked, and you receive a summary of every call either way.",
      },
      {
        q: "How much does an AI receptionist cost for a law firm?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you preview her on your website first.",
      },
    ],
  },
  {
    slug: "ai-receptionist-for-plumbers-hvac-roofers",
    path: "/articles/ai-receptionist-for-plumbers-hvac-roofers",
    headline: "AI Receptionist for Plumbers, HVAC and Roofers: Never Miss an Emergency Call",
    seoTitle: "AI Receptionist for Plumbers, HVAC and Roofers | AI Hidden Leads",
    description:
      "An AI receptionist for plumbers, HVAC companies and roofers answers every call, sorts emergencies from routine jobs and books visits — 24/7.",
    excerpt:
      "Your crews are on roofs, under houses and inside mechanical rooms while the phone keeps ringing. Here is how an AI receptionist answers, sorts the emergency from the routine and books the job instead.",
    image: "/articles/ai-receptionist-for-plumbers-hvac-roofers.webp",
    imageAlt: "A dark empty office with a ringing desk phone at night, beside a smiling tradesman wearing a headset next to his service van in warm daylight",
    targetKeyword: "ai receptionist for plumbers",
    datePublished: "2026-12-10",
    dateModified: "2026-12-10",
    body: [
      {
        type: "lead",
        text: "Yes — home-services companies are a strong fit for an AI receptionist, because your crews are on roofs, under houses and inside mechanical rooms while the phone keeps ringing. She answers every call in your company's name, answers service questions from your facts, judges emergencies by your rules, books the visit into your calendar, and transfers urgent callers to your on-call phone. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer — and a homeowner with water pouring through a ceiling has two or three company names, not one. [What that unanswered call costs](/articles/call-a-competitor-if-business-doesnt-answer) is the math behind this page.",
      },
      {
        type: "h2",
        text: "Why do trade crews miss calls at exactly the wrong moment?",
      },
      {
        type: "p",
        text: "Your day is job sites, supply houses, inspections and drive time between calls — with gloves on, tools in hand, or a unit open in front of you. That is when a customer calls about a burst pipe, a dead air conditioner in August, or a roof leak in a storm. Voicemail feels safe, but the same CallRail survey found that 78% of customers have abandoned a business after an unanswered call. [What happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) is only half the story in the trades: your after-hours start the moment the first truck rolls out in the morning.",
      },
      {
        type: "h2",
        text: "What does she tell a caller who asks about a job?",
      },
      {
        type: "p",
        text: "She answers from the facts you give her: the services you offer, the areas you cover, your hours, any diagnostic or trip fee, how your estimates work, and what a customer should do until help arrives — like where to find a water shutoff, described the way you approved it. [Can an AI receptionist answer questions about your business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business) explains how that knowledge is built from your website and your setup answers — and where it stops. If a caller asks something outside those facts — what a repipe will cost, whether a compressor is worth replacing — she says a technician has to look, takes the caller's name and number, and flags the question for you instead of guessing.",
      },
      { type: "stats" },
      {
        type: "h2",
        text: "Can she sort an emergency from a routine call?",
      },
      {
        type: "p",
        text: "Yes — using the rules you set. You decide what counts as urgent for your company: no water, no heat, no cooling with a baby or an elderly person in the house, active leaking, a sparking panel, storm damage with a hole in the roof. She asks your chosen questions, and when a call matches your emergency rules she transfers it to your on-call phone immediately. Routine calls — a dripping faucet, a tune-up, a quote for a water heater — get booked into the next slot you would have offered, the same flow [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments) walks through. You finish the job in front of you to a booked visit and a clean note, not a voicemail and a callback race — and you avoid [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call) becoming a job on a competitor's board.",
      },
      {
        type: "h2",
        text: "How does she handle a caller who smells gas or sees sparking?",
      },
      {
        type: "p",
        text: "Safety first, and never by improvising. For the situations you name at setup — a gas smell, sparking or smoke from a panel, a sewage backup with someone ill — she uses the instruction you approved, such as leave the house and call 911 or the gas company first, and records it as urgent under your rules. She never diagnoses a cause, never talks a caller through a repair, and never tells anyone a dangerous situation can wait until morning. What she removes is the silence between a frightened homeowner's first call and your first conversation with them.",
      },
      {
        type: "h2",
        text: "What happens on your website at 9 PM?",
      },
      {
        type: "p",
        text: "Home emergencies do not keep office hours: people search for a plumber at night or during a heat wave. Most trade websites answer them with a contact form. With the [live video avatar](/articles/ai-receptionist-with-video-avatar), a visitor is greeted face to face, can describe the problem out loud, and can book a visit on the spot. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) covers what visitors really do, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) explains why the face holds attention a form never gets. It is one knowledge base behind both doors: update a service fact once and your phone and your website say the same thing.",
      },
      {
        type: "h2",
        text: "What does she never do?",
      },
      {
        type: "p",
        text: "She never quotes a firm price for a repair she has not seen, never promises a completion time, never diagnoses a fault, and never talks a caller through fixing anything themselves beyond the safety instructions you approved. Those guardrails are yours to set at setup, and the judgment work belongs to your technicians. That is the same concession [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) make: a good human dispatcher beats software on judgment-heavy conversations. She exists so the judgment-heavy conversations reach you.",
      },
      {
        type: "h2",
        text: "How is this different from an answering service?",
      },
      {
        type: "p",
        text: "An answering service takes a message and hands you a callback; [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) draws that line. Human-staffed services with trade experience are a genuine strength, priced accordingly. Among software, human-backed [Smith.ai](/articles/aihiddenleads-vs-smith-ai) puts real people behind its AI, [Rosie](/articles/aihiddenleads-vs-rosie) is a focused phone product, and [Goodcall](/articles/aihiddenleads-vs-goodcall) prices by unique caller — each a legitimate choice for the right company. The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns the differences into questions to ask any provider, us included.",
      },
      {
        type: "h2",
        text: "What does it cost a plumbing, HVAC or roofing company?",
      },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included — enough for many small crews — and Professional is $199/mo with 1,200 minutes for companies with heavier call volume. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries, answering services and per-minute rivals. Setup takes [about 30 minutes on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes): teach her your services, your service area, your emergency rules and your transfer rules once, and she works every day after. The same approach is already written up for [real estate agents](/articles/ai-receptionist-for-real-estate-agents) and [law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See her the way a customer would: run the [free live demo](/demo) on your website — about 2 minutes, nothing installed, no card. Ask her about a service you offer, try to book a visit, then describe an emergency and watch what she does. If she handles your company the way the preview promises, every call you take on a roof comes back to a calendar that filled itself while you were working.",
      },
      {
        type: "p",
        text: "See also: [for law firms](/articles/ai-receptionist-for-law-firms).",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Can an AI receptionist really tell an emergency from a routine job?",
        a: "She sorts calls by rules you set: you decide what counts as urgent — no water, no heat, active leaking, storm damage. Calls that match your emergency rules are transferred to your on-call phone immediately; routine jobs are booked into your calendar with the caller's name, number and problem noted.",
      },
      {
        q: "Will she quote a price or diagnose a problem on the phone?",
        a: "No. She never quotes a firm price for work nobody has seen, diagnoses a fault or promises a completion time. A caller asking what a repair will cost is told that a technician has to look first, and the question is flagged for you with their name and number.",
      },
      {
        q: "What happens when a caller needs my on-call tech personally?",
        a: "She transfers them to your on-call phone under rules you set — for example, an active leak, no cooling during a heat wave, or a caller asking for you by name. Everyone else gets their question answered or their visit booked, and you receive a summary of every call.",
      },
      {
        q: "How much does an AI receptionist cost for a home-services company?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you preview her on your website.",
      },
    ],
  },
  {
    slug: "ai-receptionist-for-dental-and-medical-practices",
    path: "/articles/ai-receptionist-for-dental-and-medical-practices",
    headline: "AI Receptionist for Dental and Medical Practices: Answer Every Patient Call",
    seoTitle: "AI Receptionist for Dental and Medical Practices | AI Hidden Leads",
    description:
      "An AI receptionist for dental and medical practices answers every patient call, books appointments and handles routine questions — 24/7, no clinical advice.",
    excerpt:
      "Your front desk is checking patients in and rooming them while the phone keeps ringing. Here is how an AI receptionist answers, books and reschedules — and the lines she never crosses with a patient.",
    image: "/articles/ai-receptionist-for-dental-and-medical-practices.webp",
    imageAlt: "Split illustration of a dental practice front desk at night with a phone ringing unanswered, and the same desk in warm daylight where a patient talks with a smiling video-avatar receptionist on a laptop beside a dental chair",
    targetKeyword: "ai receptionist for dental and medical practices",
    datePublished: "2026-12-11",
    dateModified: "2026-12-11",
    body: [
      {
        type: "lead",
        text: "Yes — dental and medical practices are a strong fit, because your front desk is checking patients in, rooming patients and answering the phone all at once, and the calls that slip through are rarely casual. A new patient with a throbbing tooth, a parent calling about a child's appointment, a patient rescheduling before a procedure — when nobody answers, they do not wait quietly. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer — and in healthcare, the practice down the street is usually in the same insurance directory. [What that unanswered call costs](/articles/call-a-competitor-if-business-doesnt-answer) is the math behind this page.",
      },
      {
        type: "h2",
        text: "Why do patient calls get missed in a busy practice?",
      },
      {
        type: "p",
        text: "Because the phone rings hardest exactly when your team is busiest: morning check-ins, the lunch-hour rush of patients calling on their break, and the end-of-day scramble. One receptionist cannot greet the patient standing at the desk, handle the caller on line one, and catch line two at the same time. Voicemail feels like a safety net, but the same CallRail survey found that 78% of customers have abandoned a business after an unanswered call. [What happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) matters even more in a practice: patients get sick, break teeth and run out of refills on nights and weekends, not on your schedule.",
      },
      {
        type: "h2",
        text: "What does she tell a patient who calls?",
      },
      {
        type: "p",
        text: "She answers from the facts you give her: your services, your providers, your office hours, your location and parking, which insurance plans you accept patients under — stated exactly the way you approved, with no promise that any plan will cover any treatment — and how to prepare for a visit in the general terms you set. [Can an AI receptionist answer questions about your business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business) explains how that knowledge is built from your website and your setup answers — and where it stops. If a patient asks something outside those facts, she says plainly that the clinical team has to answer that, takes the patient's name and number, and flags the question for your staff instead of guessing about anyone's health.",
      },
      { type: "stats" },
      {
        type: "h2",
        text: "Can she book, reschedule and confirm appointments?",
      },
      {
        type: "p",
        text: "Yes — that is the work she is best at. She offers the openings you would have offered, books the visit into your calendar, takes a reschedule without the phone tag, and notes the reason for the visit in the plain words the patient used, the same flow [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments) walks through in full. A patient who calls at 9 PM to move Thursday's cleaning gets it done in one call, and your front desk opens the next morning to a tidy schedule instead of a voicemail queue — and your practice avoids [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call) quietly becoming a new patient on another practice's schedule.",
      },
      {
        type: "h2",
        text: "What does she never do with a patient?",
      },
      {
        type: "p",
        text: "She never diagnoses, never suggests a treatment, never interprets symptoms, and never tells a caller whether something can wait. Those lines are absolute, not settings. For the urgent situations you name at setup — chest pain, trouble breathing, uncontrolled bleeding, a knocked-out tooth, the emergencies on your own list — she uses the exact instruction you approved, such as telling the caller to call 911 or go to urgent care or the emergency room now, and she flags the call as urgent under your rules. She also collects only what you approve her to collect — a name, a callback number and a brief reason for the visit — and never asks for Social Security numbers, full insurance member details or a medical history on an open call. Clinical judgment stays with your clinicians, completely.",
      },
      {
        type: "h2",
        text: "What happens on your website at 9 PM?",
      },
      {
        type: "p",
        text: "Patients research practices at night: a parent comparing pediatric dentists, a new resident looking for a primary-care office, a patient in pain searching for whoever answers first. Most practice websites answer them with a form and a promise to reply tomorrow. With the [live video avatar](/articles/ai-receptionist-with-video-avatar), a visitor is greeted face to face, can say out loud what they need, and can book on the spot. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) covers what visitors really do, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) explains why the face holds attention a form never gets. It is one knowledge base behind both doors: update an office fact once and your phone and your website say the same thing.",
      },
      {
        type: "h2",
        text: "How is this different from an answering service?",
      },
      {
        type: "p",
        text: "An answering service takes a message and hands you a callback; [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) draws that line in detail. Medical answering services with trained human operators are a genuine strength some practices prefer, priced accordingly — for a practice whose calls are mostly clinical triage, that human layer can be the right choice, and we say so. Among software, human-backed [Smith.ai](/articles/aihiddenleads-vs-smith-ai) puts real people behind its AI, [Rosie](/articles/aihiddenleads-vs-rosie) is a focused phone product, and [Goodcall](/articles/aihiddenleads-vs-goodcall) prices by unique caller. The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns the differences into questions to ask any provider. Ask every provider, us included, what the system may collect, where call records are stored, and what it is forbidden to say — in writing.",
      },
      {
        type: "h2",
        text: "What does it cost a dental or medical practice?",
      },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included — enough for many small practices — and Professional is $199/mo with 1,200 minutes for offices with heavier call volume. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries, answering services and per-minute rivals, and [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) make the staffing comparison. Setup takes [about 30 minutes on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes): teach her your services, your hours, your booking rules and your emergency instructions once, and she answers every day after. The same approach is already written up for [real estate agents](/articles/ai-receptionist-for-real-estate-agents), [law firms](/articles/ai-receptionist-for-law-firms) and [plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See her the way a patient would: run the [free live demo](/demo) on your own website — about 2 minutes, nothing installed, no card. Ask her about your hours, try to book a visit, then describe an urgent symptom and watch what she does. If she handles your practice the way the preview promises, every call your front desk cannot reach comes back as a booked patient instead of a lost one.",
      },
      {
        type: "p",
        text: "See also: [for plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers).",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Can an AI receptionist book and reschedule patient appointments?",
        a: "Yes. She offers the openings you approve, books and reschedules into your calendar, and notes the reason for the visit in the patient's own words. Your front desk opens to a tidy schedule instead of a voicemail queue, and patients can move an appointment at 9 PM in one call.",
      },
      {
        q: "Will she give medical or dental advice, or say whether something can wait?",
        a: "No — never. She does not diagnose, suggest treatment, interpret symptoms or judge urgency. For the emergencies you name at setup, she uses your approved instruction — such as telling the caller to call 911 or go to urgent care now — and flags the call as urgent for your team.",
      },
      {
        q: "What information does she collect from patients?",
        a: "Only what you approve: typically a name, a callback number and a brief reason for the visit. She never asks for Social Security numbers, full insurance member details or a medical history on an open call, and she never promises that an insurance plan will cover a treatment.",
      },
      {
        q: "How much does an AI receptionist cost for a dental or medical practice?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you preview her on your own website first.",
      },
    ],
  },
  {
    slug: "ai-receptionist-for-insurance-agencies",
    path: "/articles/ai-receptionist-for-insurance-agencies",
    headline: "AI Receptionist for Insurance Agencies: Answer Every Quote and Claims Call",
    seoTitle: "AI Receptionist for Insurance Agencies | AI Hidden Leads",
    description:
      "An AI receptionist for insurance agencies answers every quote and claims call, books appointments and routes urgent claims — 24/7, never quoting coverage.",
    excerpt:
      "Your phones spike at renewal season, storm season and Monday-morning accidents. Here is how an AI receptionist answers, books the quote appointment and routes the urgent claim — without ever quoting coverage.",
    image: "/articles/ai-receptionist-for-insurance-agencies.webp",
    imageAlt: "Split illustration of an insurance agency office at night with a phone ringing unanswered beside blank policy folders, and the same office in warm daylight where a client talks with a smiling video-avatar receptionist on a laptop",
    targetKeyword: "ai receptionist for insurance agencies",
    datePublished: "2026-12-12",
    dateModified: "2026-12-12",
    body: [
      {
        type: "lead",
        text: "Yes — insurance agencies are a strong fit, because your phones spike exactly when you can least afford to miss them: renewal season, storm season, Monday-morning accidents, and the lunch hour when every client calls at once. A shopper asking for a quote is comparing three agencies before dinner. A client beside a damaged car is not leaving a voicemail and waiting. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer — and the competitor is one search away. [What that unanswered call costs](/articles/call-a-competitor-if-business-doesnt-answer) is the math behind this page.",
      },
      {
        type: "h2",
        text: "Why do quote and claims calls get missed at an agency?",
      },
      {
        type: "p",
        text: "Because they arrive in bursts your front desk did not schedule. A storm rolls through on a Friday night and twenty clients call on Saturday morning. Your producers are out on appointments while the service line rings. One person cannot greet the client at the desk, work line one, and catch line two. Voicemail feels like a safety net, but the same CallRail survey found that 78% of customers have abandoned a business after an unanswered call. [What happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) is the rest of the story: accidents, burst pipes and break-ins happen at night, and the first call after a loss sets the tone for the whole claim.",
      },
      {
        type: "h2",
        text: "What does she tell a caller who asks about insurance?",
      },
      {
        type: "p",
        text: "She answers from the facts you give her: the lines you write — auto, home, life, commercial — your hours, your location and parking, the carriers you represent named as you approved, and how your agency handles quotes, renewals and service requests. [Can an AI receptionist answer questions about your business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business) explains how that knowledge is built from your website and setup answers — and where it stops. If a caller asks whether a loss is covered, what a policy would pay, or what a quote will cost, she says plainly that a licensed agent has to answer that, takes the caller's name and number, and flags the question instead of guessing about anyone's coverage.",
      },
      { type: "stats" },
      {
        type: "h2",
        text: "Can she take a quote request and book the appointment?",
      },
      {
        type: "p",
        text: "Yes — that intake work is what she is best at. She collects only the details you approve — a name, a callback number, the kind of insurance the caller is shopping for, and the timing that matters, such as a closing date or a renewal date — then books the caller straight into the right agent's calendar, the same flow [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments) walks through in full. A shopper who calls at 8 PM about a house closing next week leaves with an appointment, not a promise that someone will call back. Your producers open the next morning to booked quote appointments and a tidy list of service requests, instead of a voicemail queue — and your agency avoids [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call) becoming a policy written by the agency down the street.",
      },
      {
        type: "h2",
        text: "What does she never do with a caller?",
      },
      {
        type: "p",
        text: "She never quotes a premium, never binds or promises coverage, never says whether a claim will be paid, and never advises on limits or deductibles. Those lines are absolute, not settings — that advice belongs to your licensed agents. For the urgent situations you name at setup — a client at an accident scene, a home filling with water, a business that cannot open — she uses the exact instruction you approved, such as giving the carrier's claims number you supplied, transferring the caller to the agent on call, or flagging the call as urgent. She also collects only what you approve, and never asks for Social Security numbers, bank details or full policy numbers on an open call. Licensed judgment stays with your licensed people, completely.",
      },
      {
        type: "h2",
        text: "What happens on your website at 9 PM?",
      },
      {
        type: "p",
        text: "Insurance shoppers research at night: a family comparing auto quotes after dinner, a buyer who needs proof of insurance before a morning closing, a business owner whose lease requires a certificate. Most agency websites answer them with a form and a promise to reply tomorrow. With the [live video avatar](/articles/ai-receptionist-with-video-avatar), a visitor is greeted face to face, can say out loud what they need, and can book a quote appointment on the spot. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) covers what visitors really do, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) explains why the face holds attention a form never gets. One knowledge base sits behind both doors: update a fact once and both say the same thing.",
      },
      {
        type: "h2",
        text: "How is this different from an answering service?",
      },
      {
        type: "p",
        text: "An answering service takes a message and hands you a callback; [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) draws that line in detail. Human answering services are a genuine strength some agencies prefer for first notice of loss, priced accordingly — for an agency whose after-hours calls are mostly urgent claims conversations, that human layer can be the right choice, and we say so plainly. Among software, human-backed [Smith.ai](/articles/aihiddenleads-vs-smith-ai) puts real people behind its AI, [Rosie](/articles/aihiddenleads-vs-rosie) is a focused phone product, and [Goodcall](/articles/aihiddenleads-vs-goodcall) prices by unique caller. The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns the differences into questions to ask any provider. Ask every provider, us included, what the system may collect and what it is forbidden to say — in writing.",
      },
      {
        type: "h2",
        text: "What does it cost an insurance agency?",
      },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included — enough for many small agencies — and Professional is $199/mo with 1,200 minutes for offices with heavier call volume. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries, answering services and per-minute rivals, and [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) make the staffing comparison honestly. Setup takes [about 30 minutes on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes): teach her your lines of business, your hours, your booking rules and your urgent-claims instructions once, and she answers every day after. The same approach is already written up for [real estate agents](/articles/ai-receptionist-for-real-estate-agents), [law firms](/articles/ai-receptionist-for-law-firms), [plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers) and [dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See her the way a client would: run the [free live demo](/demo) on your own website — about 2 minutes, nothing installed, no card. Ask her about your hours, book a quote appointment, then describe a claim and watch what she does. If she handles your agency as promised, every call your team cannot reach comes back as a booked appointment or a properly routed claim instead of a lost client.",
      },
      {
        type: "p",
        text: "See also: [for dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices).",
      },
      {
        type: "p",
        text: "See also: [mortgage and finance](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Can an AI receptionist take a quote request and book it with an agent?",
        a: "Yes. She collects only the details you approve — name, callback number, the kind of insurance and any deadline — then books the caller into the right agent's calendar. Shoppers who call at 8 PM leave with an appointment, not a voicemail queue.",
      },
      {
        q: "Will she quote a premium, bind coverage or say whether a claim is covered?",
        a: "No — never. She does not quote prices, bind or promise coverage, judge whether a claim will be paid, or advise on limits and deductibles. She states your approved office facts, and anything beyond them goes to your licensed agents, with the caller's name and number flagged for follow-up.",
      },
      {
        q: "What happens when a client calls with an urgent claim after hours?",
        a: "She follows the exact instruction you approved at setup — for example, giving the carrier claims number you supplied, transferring the caller to the agent on call, or flagging the call as urgent under your rules. She never improvises claims advice, and urgent calls are marked so your team sees them first.",
      },
      {
        q: "How much does an AI receptionist cost for an insurance agency?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you preview her on your own website first.",
      },
    ],
  },
  {
    slug: "ai-receptionist-for-mortgage-brokers-and-financial-advisors",
    path: "/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors",
    headline: "AI Receptionist for Mortgage Brokers and Financial Advisors: Answer Every Borrower and Client Call",
    seoTitle: "AI Receptionist for Mortgage Brokers and Financial Advisors | AI Hidden Leads",
    description:
      "An AI receptionist for mortgage brokers and financial advisors answers borrower calls, books consultations and routes urgent closings — never quoting rates.",
    excerpt:
      "Your phones spike when rates move, in closing week and at tax season. Here is how an AI receptionist answers, books the consultation and routes the urgent closing — without ever quoting a rate.",
    image: "/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors.webp",
    imageAlt: "Split illustration of a mortgage office at night with a phone ringing unanswered beside blank loan folders and a small house model, and the same office in warm daylight where a home-buying couple talks with a smiling video-avatar receptionist on a laptop",
    targetKeyword: "ai receptionist for mortgage brokers and financial advisors",
    datePublished: "2026-12-13",
    dateModified: "2026-12-13",
    body: [
      {
        type: "lead",
        text: "Yes — mortgage and finance practices are a strong fit, because your phones spike exactly when you can least afford to miss them: the morning rates move, the week a purchase contract lands, tax season, and the lunch hour when every client calls. A borrower comparing lenders is talking to three of them. A client whose closing is tomorrow is not leaving a voicemail and waiting. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer — and the competitor is usually one search away. [What that unanswered call costs](/articles/call-a-competitor-if-business-doesnt-answer) is the math behind this page.",
      },
      {
        type: "h2",
        text: "Why do borrower and client calls get missed at a practice like yours?",
      },
      {
        type: "p",
        text: "Because they arrive in bursts your front desk did not schedule. Rates drop on a Tuesday and past clients call about refinancing before noon. Your advisors are in client meetings while the main line rings. One person cannot greet the client at the desk, work line one, and catch line two at the same time. Voicemail feels like a safety net, but the same CallRail survey found that 78% of customers have abandoned a business after an unanswered call. [What happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) is the rest of the story: purchase contracts get signed at night, closings are scheduled, and the first call about a deadline sets the tone for the relationship.",
      },
      {
        type: "h2",
        text: "What does she tell a caller who asks about loans or money?",
      },
      {
        type: "p",
        text: "She answers from the facts you give her: the loan programs and services you offer — purchases, refinances, planning — your hours, your location and parking, the lenders and custodians you work with named exactly as you approved, and how your practice handles applications and service requests. [Can an AI receptionist answer questions about your business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business) explains how that knowledge is built from your website and setup answers — and where it stops. If a caller asks what rate they would get, whether they will be approved, or what they should do with their money, she says that a licensed professional has to answer that, takes the caller's name and number, and flags the question instead of guessing about anyone's finances.",
      },
      { type: "stats" },
      {
        type: "h2",
        text: "Can she take a loan inquiry and book the consultation?",
      },
      {
        type: "p",
        text: "Yes — that intake work is what she is best at. She collects only the details you approve — a name, a callback number, whether the caller is buying, refinancing or planning, and the timing that matters, such as a closing date — then books the caller into the right advisor's calendar, the same flow [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments) walks through in full. A borrower who calls at 8 PM about a house under contract leaves with a consultation, not a promise that someone will call back. Your advisors open the next morning to booked consultations and a tidy request list, instead of a voicemail queue — and your practice avoids [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call) becoming a loan or a client relationship won by the office down the street.",
      },
      {
        type: "h2",
        text: "What does she never do with a caller?",
      },
      {
        type: "p",
        text: "She never quotes a rate or an annual percentage rate, never pre-approves a borrower or promises an approval, never recommends a loan product, an investment or a tax move, and never says what a property or a portfolio is worth. Those lines are absolute, not settings — that advice belongs to your licensed professionals. For the urgent situations you name at setup — a closing tomorrow morning, a client worried about a wire instruction, a borrower whose rate lock is expiring — she uses the exact instruction you approved, such as transferring the caller to the advisor on call or flagging the call as urgent. She also collects only what you approve, and never asks for Social Security numbers, bank logins or full account numbers. Licensed judgment stays with your licensed people.",
      },
      {
        type: "h2",
        text: "What happens on your website at 9 PM?",
      },
      {
        type: "p",
        text: "Borrowers and clients research at night: a couple running numbers after dinner, a buyer who needs a lender before a morning offer deadline, a business owner planning a refinance. Most practice websites answer them with a form and a promise to reply tomorrow. With the [live video avatar](/articles/ai-receptionist-with-video-avatar), a visitor is greeted face to face, can say out loud what they need, and can book a consultation on the spot. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) covers what visitors really do, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) explains why the face holds attention a form never gets. One knowledge base sits behind both doors: update a fact once and phone and website say the same thing.",
      },
      {
        type: "h2",
        text: "How is this different from an answering service?",
      },
      {
        type: "p",
        text: "An answering service takes a message and hands you a callback; [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) draws that line in detail. Human answering services are a genuine strength some practices prefer for sensitive client conversations, priced accordingly — for a practice whose after-hours calls are mostly urgent closing conversations, that human layer can be the right choice, and we say so plainly. Among software, human-backed [Smith.ai](/articles/aihiddenleads-vs-smith-ai) puts real people behind its AI, [Rosie](/articles/aihiddenleads-vs-rosie) is a focused phone product, and [Goodcall](/articles/aihiddenleads-vs-goodcall) prices by unique caller. The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns the differences into questions to ask any provider. Ask every provider, us included, what the system may collect and what it is forbidden to say — in writing.",
      },
      {
        type: "h2",
        text: "What does it cost a mortgage or financial practice?",
      },
      {
        type: "p",
        text: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included — enough for many small practices — and Professional is $199/mo with 1,200 minutes for offices with heavier call volume. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries, answering services and per-minute rivals, and [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) make the staffing comparison honestly. Setup takes [about 30 minutes on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes): teach her your services, hours, booking rules and urgent-closing instructions once, and she answers every day after. The same approach is already written up for [real estate agents](/articles/ai-receptionist-for-real-estate-agents), [law firms](/articles/ai-receptionist-for-law-firms), [plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers), [dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices) and [insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See her the way a client would: run the [free live demo](/demo) on your own website — about 2 minutes, nothing installed, no card. Ask her about your hours, book a consultation, then ask her for a rate and watch what she does. If she handles your practice as promised, every call your team cannot reach comes back as a booked consultation or a routed deadline instead of a lost client.",
      },
      {
        type: "p",
        text: "See also: [for insurance agencies](/articles/ai-receptionist-for-insurance-agencies).",
      },
      {
        type: "p",
        text: "See also: [for associations](/articles/ai-receptionist-for-associations).",
      },
    ],
    faq: [
      {
        q: "Can an AI receptionist take a loan inquiry and book it with an advisor?",
        a: "Yes. She collects only the details you approve — name, callback number, whether the caller is buying, refinancing or planning, and any deadline — then books the caller into the right advisor's calendar. Borrowers who call at 8 PM leave with a consultation, not a voicemail queue.",
      },
      {
        q: "Will she quote a rate, pre-approve a borrower or give financial advice?",
        a: "No — never. She does not quote rates, pre-approve or promise approvals, recommend products or investments, or advise on taxes. She states your approved office facts, and anything beyond them goes to your licensed professionals, with the caller's name and number flagged for follow-up.",
      },
      {
        q: "What happens when a client calls about an urgent closing after hours?",
        a: "She follows the exact instruction you approved at setup — for example, transferring the caller to the advisor on call or flagging the call as urgent under your rules. She never improvises financial advice, and urgent calls are marked so your team sees them first.",
      },
      {
        q: "How much does an AI receptionist cost for a mortgage or financial practice?",
        a: "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you preview her on your own website first.",
      },
    ],
  },
  {
    "slug": "ai-receptionist-for-associations",
    "path": "/articles/ai-receptionist-for-associations",
    "headline": "AI Receptionist for Associations and Member Organizations: Answer Every Member Call",
    "seoTitle": "AI Receptionist for Associations and Member Organizations | AI Hidden Leads",
    "description": "An AI receptionist for associations answers member calls, books event registrations and routes renewals — without giving advice members must get from staff.",
    "excerpt": "Your phones spike at renewal season, when event registration opens and at dues deadlines. Here is how an AI receptionist answers, books the call with staff and routes the urgent deadline — without ever waiving a fee or interpreting your bylaws.",
    "image": "/articles/ai-receptionist-for-associations.webp",
    "imageAlt": "Split illustration of an association office at night with a phone ringing unanswered beside blank membership folders and event chairs, and the same office in warm daylight where a member talks with a smiling video-avatar receptionist on a laptop",
    "targetKeyword": "ai receptionist for associations",
    "datePublished": "2026-12-14",
    "dateModified": "2026-12-14",
    "body": [
      {
        "type": "lead",
        "text": "Yes — associations and member organizations are a strong fit, because your phones spike exactly when your small staff can least afford to miss them: renewal season, the week registration opens for the annual conference, dues deadlines, and the lunch hour when every member calls at once. A prospective member comparing associations is talking to more than one. A member whose renewal is due this week is not leaving a voicemail and waiting. In a CallRail survey of 1,000 U.S. consumers, published September 25, 2025, 82% of consumers say they would call a competitor if a business doesn't answer. [What that unanswered call costs](/articles/call-a-competitor-if-business-doesnt-answer) is the math behind this page."
      },
      {
        "type": "h2",
        "text": "Why do member calls get missed at an organization like yours?"
      },
      {
        "type": "p",
        "text": "Because they arrive in bursts your staff did not schedule. Registration opens on a Monday and questions arrive before noon. Your team is running the event members are calling about, while the main line rings back at the office. One person cannot greet the member at the desk, work line one, and catch line two at the same time. Voicemail feels like a safety net, but the same CallRail survey found that 78% of customers have abandoned a business after an unanswered call. [What happens when a customer calls after hours](/articles/what-happens-when-a-customer-calls-after-hours) is the rest of the story: members work during the day too, so they call in the evening — about renewals, events, and deadlines that will not wait until morning."
      },
      {
        "type": "h2",
        "text": "What does she tell a caller who asks about membership or events?"
      },
      {
        "type": "p",
        "text": "She answers from the facts you give her: the membership types and benefits you offer, your dues schedule exactly as you approved it, your hours, your location and parking, your upcoming events and registration deadlines, and how your organization handles renewals, applications, and member requests. [Can an AI receptionist answer questions about your business?](/articles/can-an-ai-receptionist-answer-questions-about-my-business) explains how that knowledge is built from your website and setup answers — and where it stops. If a caller asks whether membership is worth it for their situation, whether they qualify for an exception, or how a policy applies to them, she says that a staff member has to answer that, takes the caller's name and number, and flags the question instead of guessing about anyone's membership."
      },
      {
        "type": "stats"
      },
      {
        "type": "h2",
        "text": "Can she take a registration and book a member in?"
      },
      {
        "type": "p",
        "text": "Yes — that intake work is what she is best at. She collects only the details you approve — a name, a callback number, whether the caller is joining, renewing, or registering for an event, and the timing that matters, such as a registration deadline — then books the caller into the right staff member's calendar or records the registration request, the same flow [how an AI receptionist books appointments, step by step](/articles/how-an-ai-receptionist-books-appointments) walks through in full. A prospective member who calls at 8 PM about joining leaves with a booked conversation, not a promise that someone will call back. Your staff open the next morning to booked calls and a tidy request list, instead of a voicemail queue — and your organization avoids [the real cost of one missed call](/articles/the-real-cost-of-one-missed-call)."
      },
      {
        "type": "h2",
        "text": "What does she never do with a caller?"
      },
      {
        "type": "p",
        "text": "She never promises that an application will be approved, never waives a fee or extends a deadline, never interprets your bylaws or policies for a member's specific situation, and never says what a membership will be worth to any one person. Those lines are absolute, not settings — that judgment belongs to your staff and your board. For the urgent situations you name at setup — a venue problem on event day, a member locked out of a registration that closes tonight, a sponsor who needs a person now — she uses the exact instruction you approved, such as transferring the caller to the staff member on call or flagging the call as urgent. She also collects only what you approve, and never asks for Social Security numbers, bank logins, or full account numbers. Your organization's judgment stays with your organization's people."
      },
      {
        "type": "h2",
        "text": "What happens on your website at 9 PM?"
      },
      {
        "type": "p",
        "text": "Members and prospects research at night: a professional weighing whether to join after dinner, a member checking an event date before a morning deadline, a sponsor comparing organizations. Most association websites answer them with a form. With the [live video avatar](/articles/ai-receptionist-with-video-avatar), a visitor is greeted face to face, can say out loud what they need, and can book a call with staff on the spot. [Do customers actually talk to a video avatar?](/articles/do-customers-talk-to-a-video-avatar) covers what visitors really do, and an [AI receptionist that shows a face on your website](/articles/ai-receptionist-that-shows-a-face-on-your-website) explains why the face holds attention a form never gets. One knowledge base sits behind both doors: update a fact once and phone and website say the same thing."
      },
      {
        "type": "h2",
        "text": "How is this different from an answering service?"
      },
      {
        "type": "p",
        "text": "An answering service takes a message and hands you a callback; [AI receptionist vs answering service](/articles/ai-receptionist-vs-answering-service) draws that line in detail. Human answering services are a genuine strength some organizations prefer for sensitive member conversations, priced accordingly — for an association whose after-hours calls are mostly urgent event-day conversations, that human layer can be the right choice, and we say so plainly. Among software, human-backed [Smith.ai](/articles/aihiddenleads-vs-smith-ai) puts real people behind its AI, [Rosie](/articles/aihiddenleads-vs-rosie) is a focused phone product, and [Goodcall](/articles/aihiddenleads-vs-goodcall) prices by unique caller. The [buyer's checklist](/articles/best-ai-receptionist-for-small-business) turns the differences into questions to ask any provider."
      },
      {
        "type": "h2",
        "text": "What does it cost an association or member organization?"
      },
      {
        "type": "p",
        "text": "AI Hidden Leads Premium is $99/mo with 400 voice minutes included — enough for many small organizations — and Professional is $199/mo with 1,200 minutes for associations with heavier call volume. The live video avatar is an optional add-on at $79/mo, free for the first month for new customers this month, with the standard setup fee waived. The [cost guide](/articles/ai-receptionist-cost) puts those numbers next to salaries, answering services, and per-minute rivals, and [AI receptionist vs hiring a receptionist](/articles/ai-receptionist-vs-hiring-a-receptionist) and [AI receptionist vs virtual receptionist](/articles/ai-receptionist-vs-virtual-receptionist) make the staffing comparison honestly. Setup takes [about 30 minutes on your website](/articles/how-to-put-an-ai-receptionist-on-your-website-in-30-minutes): teach her your membership types, hours, booking rules, and urgent-event instructions once, and she answers every day after. The same approach is already written up for [real estate agents](/articles/ai-receptionist-for-real-estate-agents), [law firms](/articles/ai-receptionist-for-law-firms), [plumbers, HVAC and roofers](/articles/ai-receptionist-for-plumbers-hvac-roofers), [dental and medical practices](/articles/ai-receptionist-for-dental-and-medical-practices), [insurance agencies](/articles/ai-receptionist-for-insurance-agencies), and [mortgage brokers and financial advisors](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors)."
      },
      {
        "type": "p",
        "text": "See her the way a member would: run the [free live demo](/demo) on your own website — about 2 minutes, nothing installed, no card. Ask her about your hours, book a call, then ask her to waive a deadline and watch what she does. If she handles your organization as promised, every call your team cannot reach comes back as a booked conversation or a routed deadline instead of a lapsed membership."
      },
      {
        "type": "p",
        "text": "See also: [for mortgage brokers and financial advisors](/articles/ai-receptionist-for-mortgage-brokers-and-financial-advisors)."
      }
    ],
    "faq": [
      {
        "q": "Can an AI receptionist take a membership inquiry and book it with staff?",
        "a": "Yes. She collects only the details you approve — name, callback number, whether the caller is joining, renewing, or registering, and any deadline — then books the caller into the right staff member's calendar. Prospective members who call at 8 PM leave with a booked conversation, not a voicemail queue."
      },
      {
        "q": "Will she approve an application, waive a fee, or interpret our bylaws?",
        "a": "No — never. She does not approve applications, waive fees, extend deadlines, or interpret bylaws or policies for a specific situation. She states your approved facts, and anything beyond them goes to your staff, with the caller's name and number flagged for follow-up."
      },
      {
        "q": "What happens when a member calls about an urgent event problem after hours?",
        "a": "She follows the exact instruction you approved at setup — for example, transferring the caller to the staff member on call or flagging the call as urgent under your rules. She never improvises policy decisions, and urgent calls are marked so your team sees them first."
      },
      {
        "q": "How much does an AI receptionist cost for an association?",
        "a": "AI Hidden Leads Premium is $99/mo with 400 voice minutes included, and Professional is $199/mo with 1,200 minutes. The video avatar add-on is $79/mo and free for the first month for new customers this month, with setup waived — and the free live demo lets you preview her on your own website first."
      }
    ]
  },
);

export function articleForSlug(slug) {
  return ARTICLES.find((a) => a.slug === slug) || null;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-11-23" → "November 23, 2026" (shared by the fallback + client). */
export function formatArticleDate(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return `${MONTH_NAMES[(m || 1) - 1]} ${d}, ${y}`;
}

/** Rough reading time for the byline, from the article's own words. */
export function articleWordCount(article) {
  const textOf = (block) => {
    if (block.type === "table") return [...block.head, ...block.rows.flat()].join(" ");
    if (block.type === "list") return block.items.join(" ");
    return block.text || "";
  };
  const words = [
    article.headline,
    ...article.body.map(textOf),
    ...article.faq.flatMap((f) => [f.q, f.a]),
  ]
    .join(" ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .split(/\s+/)
    .filter(Boolean).length;
  return words;
}
