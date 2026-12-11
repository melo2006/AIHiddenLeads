// @vitest-environment node
// Minutes and overage pin (originally the Handoff improvement batch,
// 2026-11-12; REWRITTEN 2026-12-11 for the single-rate pricing
// published 2026-12-10 in PR #160).
//
// History: in Ron's live session d6f353f7 (2026-11-12) Aspen quoted
// "20 cents per minute" for browser voice minutes, then hedged. At
// that time the 20¢ figure was scoped to additional VIDEO AVATAR
// minutes and no browser voice overage rate existed; Ron decided a
// quotable browser rate (20¢, 2026-11-12) and the pin kept the video
// rate as a separate fact on a separate allowance. On 2026-12-10 Ron
// approved and published the single-rate model (PR #160): ONE rate
// per plan — Premium 20¢, Professional 15¢, Platinum 10¢ — with the
// video avatar INCLUDED in that rate, never stacked. These tests pin
// the published model and the retirement of the two-allowance split.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BROWSER_MINUTES_OVERAGE_POLICY,
  PLAN_OVERAGE_CENTS_PER_MINUTE,
} from '../../supabase/functions/_shared/overage-facts';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

describe('BROWSER_MINUTES_OVERAGE_POLICY — the sourced facts', () => {
  it('states the included browser minutes per plan', () => {
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('400 a month on Premium');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('1,200 on Professional');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('2,500 on Platinum');
  });

  it('states the Ron-approved rollover policy (2026-11-08)', () => {
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('roll over month to month while the subscription stays active');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('banked minutes expire after 90 days');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('forfeited if the subscription ends');
  });

  it('carries the published per-plan single rates as sourced constants (PR #160, 2026-12-10)', () => {
    expect(PLAN_OVERAGE_CENTS_PER_MINUTE).toEqual({ Premium: 20, Professional: 15, Platinum: 10 });
    const facts = read('supabase/functions/_shared/overage-facts.ts');
    expect(facts).toContain('pricing published 2026-12-10 (PR #160, PricingSection)');
    // The policy's figures are interpolated from the constants, so the
    // numbers Aspen quotes can never drift from the source.
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain(
      `${PLAN_OVERAGE_CENTS_PER_MINUTE.Premium} cents per minute on Premium`,
    );
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain(
      `${PLAN_OVERAGE_CENTS_PER_MINUTE.Professional} cents per minute on Professional`,
    );
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain(
      `${PLAN_OVERAGE_CENTS_PER_MINUTE.Platinum} cents per minute on Platinum`,
    );
  });

  it('states the rates cold: same answer every time, no hedging, no specialist deflection', () => {
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('give the same answer every time');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('state that plainly, every time, without hedging');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('without deflecting to a sales specialist');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).not.toContain('no per-minute overage rate for browser voice minutes is published');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).not.toContain('never quote one');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).not.toContain('without first quoting a rate');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).not.toContain('sales specialist who can confirm it');
  });

  it('the avatar is included in the single rate — no separate video price, never stacked', () => {
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('ONE single rate');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('the avatar is included in the same rate');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('never quote a separate video-allowance price');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('never present the cost as a voice rate plus a video rate stacked together');
    // The retired two-allowance language is gone.
    expect(BROWSER_MINUTES_OVERAGE_POLICY).not.toContain('the same price, but a different allowance');
    expect(BROWSER_MINUTES_OVERAGE_POLICY).not.toContain('additional video avatar minutes beyond the included video minutes');
    // And the knowledge source no longer carries a separate video rate either.
    const knowledge = read('supabase/functions/_shared/homepage-knowledge.ts');
    expect(knowledge).not.toContain('additional video avatar minutes beyond the included amount cost 20 cents/minute');
    expect(knowledge).toContain('ONE single rate with the avatar included');
  });

  it('the avatar free month has no overage charges; the avatar pauses to voice-only', () => {
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain("During the video avatar's free first month there are no overage charges");
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('pauses to voice-only for the rest of that month');
  });

  it('keeps telephone usage distinct at 5 cents/minute', () => {
    expect(BROWSER_MINUTES_OVERAGE_POLICY).toContain('telephone usage is a separate allowance, billed at 5 cents/minute');
  });
});

describe('proxy wiring — homepage-sales sessions only', () => {
  const src = read('supabase/functions/gemini-live-proxy/index.ts');

  it('the block is gated on homepageSales and appended beside the transfer block', () => {
    expect(src).toContain("import { BROWSER_MINUTES_OVERAGE_POLICY } from '../_shared/overage-facts.ts'");
    expect(src).toContain('const overageBlock = config.homepageSales === true ? `\\n${BROWSER_MINUTES_OVERAGE_POLICY}` : \'\'');
    expect(src).toContain('${managerTransferBlock}${overageBlock}` }] }');
  });
});

describe('the wizard-close setup facts are no longer contradicted', () => {
  it('the sales action policy states self-service setup is live after a plan is chosen', () => {
    const demoSales = read('supabase/functions/_shared/demo-sales.ts');
    expect(demoSales).toContain('Self-service setup is live once a plan is chosen');
    expect(demoSales).toContain('6-step setup wizard');
    expect(demoSales).not.toContain('planned, not released');
  });

  it('the homepage closing guidance matches: wizard live, Alex guides, assisted setup offered', () => {
    const knowledge = read('supabase/functions/_shared/homepage-knowledge.ts');
    expect(knowledge).toContain('Guided self-service setup is live once a plan is chosen');
    expect(knowledge).not.toContain('planned, not released');
  });
});
