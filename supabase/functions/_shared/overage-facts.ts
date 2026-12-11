// Minutes and overage facts (originally the Handoff improvement batch,
// 2026-11-12; REWRITTEN 2026-12-11 for the pricing published on
// 2026-12-10 in PR #160).
//
// History: in Ron's live session d6f353f7 (2026-11-12) Aspen first
// quoted "20 cents per minute" for browser voice minutes, then —
// pressed — contradicted herself. At that time the 20¢ figure was
// scoped to additional VIDEO AVATAR minutes and no browser voice
// overage rate existed; Ron then decided a quotable browser rate
// (20¢) on 2026-11-12, and this pin stated it, with the video rate
// kept as a separate fact on a separate allowance.
//
// On 2026-12-10 Ron approved and published the single-rate model
// (PR #160, live on the plans page): minutes beyond the included
// amount cost ONE rate per plan — Premium 20¢/min, Professional
// 15¢/min, Platinum 10¢/min — with the video avatar INCLUDED in that
// same rate, never a separate or stacked voice-plus-video charge.
// The two-allowance model is retired: there is no longer a distinct
// video overage price. Rollover is Ron-approved (2026-11-08) and
// pinned in PLAN_FACTS_EXACT; it is restated here so the overage
// answer is complete in one place. The proxy appends this pin to
// homepage-sales sessions only (every other session's prompt stays
// byte-identical).
//
// Why the constant lives here and not in a plans/pricing module: no
// module is shared as the quotable-sales-facts source across the edge
// functions and the site — payment-rules.ts is Stripe billing
// plumbing (legacy plan ids, charge amounts), src/lib/
// telephonyPricing.ts is per-second PHONE/SMS pricing in the client
// tree (unreachable from Deno functions at deploy time), and
// PLAN_FACTS_EXACT is a frozen verbatim string. This module is the
// dedicated overage source of truth the proxy consumes.

/** Minutes beyond the included amount, per plan — ONE single rate
 *  with the video avatar included, never stacked.
 *  Source: pricing published 2026-12-10 (PR #160, PricingSection). */
export const PLAN_OVERAGE_CENTS_PER_MINUTE = {
  Premium: 20,
  Professional: 15,
  Platinum: 10,
} as const;

export const BROWSER_MINUTES_OVERAGE_POLICY = `MINUTES AND OVERAGE — ANSWER CONSISTENTLY: The included browser voice minutes are 400 a month on Premium, 1,200 on Professional and 2,500 on Platinum (about 100, 300 and 625 typical calls at ~4 minutes each), and they roll over month to month while the subscription stays active (banked minutes expire after 90 days, and unused minutes are forfeited if the subscription ends). If a visitor asks what happens when they go over the included minutes, give the same answer every time: minutes beyond the included amount cost ONE single rate for that plan — ${PLAN_OVERAGE_CENTS_PER_MINUTE.Premium} cents per minute on Premium, ${PLAN_OVERAGE_CENTS_PER_MINUTE.Professional} cents per minute on Professional, ${PLAN_OVERAGE_CENTS_PER_MINUTE.Platinum} cents per minute on Platinum — state that plainly, every time, without hedging, without saying you are not sure, and without deflecting to a sales specialist; these rates are published on the plans page and confirmed, and they are the exception to any general caution about quoting overage prices, which covers only details that are not confirmed. The single rate covers voice and the live video avatar together: the avatar is included in the same rate — never quote a separate video-allowance price, and never present the cost as a voice rate plus a video rate stacked together. During the video avatar's free first month there are no overage charges at all: if the included video minutes run out, the avatar pauses to voice-only for the rest of that month. Keep telephone usage separate and never mix it into the per-plan rate: telephone usage is a separate allowance, billed at 5 cents/minute.`;
