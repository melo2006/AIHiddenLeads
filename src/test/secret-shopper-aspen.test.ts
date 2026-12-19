// @vitest-environment node
// Aspen on the Secret Shopper page (Ron's phone find, 2026-12-19:
// "Where is our Aspen chat on this new page? She needs to be there
// to explain and greet the visitors and try to sell the service.").
//
// Root cause coverage:
//  - the Aspen widget is mounted PER PAGE, not globally: Index.tsx
//    mounts <GeminiAgentWidget floating /> and SecretShopper.tsx
//    (PR #246) never did — these tests pin the mount and the hero
//    launcher so the page can never silently lose her again.
//  - the sales role is the SECRET SHOPPER LANDING STAMP, the
//    assembly-time pattern of the realtor stamp: greeting rotation +
//    conversation layer, decided by resolved slug + campaign
//    entryPath, never stacked, absent from unstamped sessions.
//  - the content discipline: approved pricing word-for-word, the
//    guardrails, and the sourced statistics set only — the banned
//    62% / 85% / 67% figures never appear in any Secret Shopper
//    string Aspen can say.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  HOMEPAGE_GREETING,
  HOMEPAGE_KNOWLEDGE,
  HOMEPAGE_SALES_PROMPT,
  SECRET_SHOPPER_CONVERSATION_LAYER,
  SECRET_SHOPPER_FACTS,
  SECRET_SHOPPER_GREETING,
  SECRET_SHOPPER_GREETING_VARIANTS,
  secretShopperLandingApplies,
  stampSecretShopperLanding,
} from '../../supabase/functions/_shared/homepage-knowledge';
import { PUBLIC_PATHS } from '../../supabase/functions/_shared/report-context';
import { PUBLIC_CAMPAIGN_PATHS } from '@/lib/campaignTracking';
import { isPublicPagePath, pageLabel, sanitizePageContext } from '../../supabase/functions/_shared/page-context';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
const occurrences = (haystack: string, needle: string) => haystack.split(needle).length - 1;

const snapshotConfig = () => ({
  name: 'Aspen',
  businessName: 'AI Hidden Leads',
  systemPrompt: HOMEPAGE_SALES_PROMPT,
  greeting: HOMEPAGE_GREETING,
  greetings: [HOMEPAGE_GREETING],
  knowledge: HOMEPAGE_KNOWLEDGE,
  homepageSales: true,
});

describe('the page mounts Aspen — the 2026-12-19 root cause', () => {
  const page = read('src/pages/SecretShopper.tsx');
  it('mounts the floating widget inside the error boundary, exactly like the homepage', () => {
    expect(page).toContain('import GeminiAgentWidget from "@/components/GeminiAgentWidget"');
    expect(page).toContain('<AssistantErrorBoundary><GeminiAgentWidget floating /></AssistantErrorBoundary>');
  });
  it('the homepage mount it mirrors is still there', () => {
    expect(read('src/pages/Index.tsx')).toContain('<GeminiAgentWidget floating />');
  });
  it('has a hero launcher that fires the open-homepage-aspen event the widget listens for', () => {
    expect(page).toContain('open-homepage-aspen');
    expect(page).toContain('Talk to Aspen about Secret Shopper');
  });
});

describe('the stamp can actually fire for this page', () => {
  it('/secret-shopper is in both campaign path sets, in lockstep', () => {
    expect(PUBLIC_PATHS).toContain('/secret-shopper');
    expect(PUBLIC_CAMPAIGN_PATHS).toContain('/secret-shopper');
    expect([...PUBLIC_CAMPAIGN_PATHS]).toEqual([...PUBLIC_PATHS]);
  });
  it('page awareness recognizes the page and labels it as the Secret Shopper page', () => {
    expect(isPublicPagePath('/secret-shopper')).toBe(true);
    expect(sanitizePageContext({ path: '/secret-shopper' })).toEqual({ path: '/secret-shopper' });
    expect(pageLabel({ path: '/secret-shopper' })).toContain('Secret Shopper page');
  });
  it('the predicate requires the homepage slug and the secret-shopper entry path', () => {
    expect(secretShopperLandingApplies('aspen-homepage', { entryPath: '/secret-shopper' })).toBe(true);
    expect(secretShopperLandingApplies('aspen-homepage', { entryPath: '/' })).toBe(false);
    expect(secretShopperLandingApplies('aspen-homepage', { entryPath: '/agents/realtors' })).toBe(false);
    expect(secretShopperLandingApplies('some-tenant', { entryPath: '/secret-shopper' })).toBe(false);
    expect(secretShopperLandingApplies('aspen-homepage', null)).toBe(false);
    expect(secretShopperLandingApplies('aspen-homepage', undefined)).toBe(false);
  });
  it('gemini-session applies the stamp under the predicate and excludes the page from the demo-offer stamp', () => {
    const src = read('supabase/functions/gemini-session/index.ts');
    expect(src).toContain('if(secretShopperLandingApplies(agent.slug, b.campaign))');
    expect(src).toContain('stampSecretShopperLanding(config)');
    expect(src).toContain("b.campaign?.entryPath!=='/secret-shopper'");
  });
});

describe('the stamp itself', () => {
  it('swaps the greeting rotation and appends the layer exactly once', () => {
    const cfg = snapshotConfig();
    stampSecretShopperLanding(cfg);
    expect((cfg as Record<string, unknown>).secretShopperLanding).toBe(true);
    expect(cfg.greeting).toBe(SECRET_SHOPPER_GREETING_VARIANTS[0]);
    expect(cfg.greetings).toEqual([...SECRET_SHOPPER_GREETING_VARIANTS]);
    expect(occurrences(cfg.systemPrompt, 'SECRET SHOPPER SESSION LAYER')).toBe(1);
    stampSecretShopperLanding(cfg);
    expect(occurrences(cfg.systemPrompt, 'SECRET SHOPPER SESSION LAYER')).toBe(1);
  });
  it('unstamped sessions carry no layer — the shared prompt constant stays clean', () => {
    expect(HOMEPAGE_SALES_PROMPT).not.toContain('SECRET SHOPPER SESSION LAYER');
    const cfg = snapshotConfig();
    expect(cfg.systemPrompt).not.toContain('SECRET SHOPPER SESSION LAYER');
  });
});

describe('the greeting — Ron\'s 45-second opening for this page (2026-12-19)', () => {
  it('is ONE canonical greeting, not a rotation of short openers', () => {
    expect(SECRET_SHOPPER_GREETING_VARIANTS).toHaveLength(1);
    expect(SECRET_SHOPPER_GREETING_VARIANTS[0]).toBe(SECRET_SHOPPER_GREETING);
  });
  it('runs about 45 seconds: 110–135 spoken words with placeholders rendered', () => {
    const rendered = SECRET_SHOPPER_GREETING
      .replace('{timeGreeting}', 'Good morning')
      .replace('{businessName}', 'AI Hidden Leads')
      .replace('{agentName}', 'Aspen');
    const words = rendered.split(/\s+/).filter(w => w !== '—' && w !== '–');
    expect(words.length).toBeGreaterThanOrEqual(110);
    expect(words.length).toBeLessThanOrEqual(135);
  });
  it('covers the points in Ron\'s order: who she is, what it is, the offer, the benefit, then the interaction', () => {
    const g = SECRET_SHOPPER_GREETING;
    const marks = [
      "I'm {agentName} with {businessName}",
      'Secret Shopper is our AI mystery caller, testing how your locations answer the phone — so you find out before your customers do',
      'at random times — mornings, lunch, evenings, after hours',
      'a different customer each time',
      '10-point scorecard',
      'Monday brings one report per location',
      'Your pilot week is free: 10 test calls per location',
      'Then $49 per location monthly; $99 for one location',
      'A human mystery call: $75. Ours: under $1',
      '78% of customers have abandoned a business after an unanswered call',
      'send callers to voicemail or never offer an appointment',
      "bookings you're losing without knowing",
      'So — how many locations do you run?',
    ];
    let at = -1;
    for (const m of marks) {
      const next = g.indexOf(m);
      expect(next, `missing or out of order: ${m}`).toBeGreaterThan(at);
      at = next;
    }
    expect(g.trim().endsWith('how many locations do you run?')).toBe(true);
  });
  it('carries exactly one statistic — the 78% — and no name ask (capture is end-ask on this page)', () => {
    expect(SECRET_SHOPPER_GREETING).toContain('78%');
    expect(SECRET_SHOPPER_GREETING).not.toContain('56%');
    expect(SECRET_SHOPPER_GREETING).not.toContain('82%');
    expect(SECRET_SHOPPER_GREETING).not.toContain('May I have your name');
  });
  it('the layer carries the delivery discipline: complete turn, interruptible, never resumed', () => {
    expect(SECRET_SHOPPER_CONVERSATION_LAYER).toContain('A COMPLETE 45-SECOND OPENING, NOT A SEGMENT');
    expect(SECRET_SHOPPER_CONVERSATION_LAYER).toContain('never resume the greeting');
  });
});

describe('content — pricing, guardrails, stats discipline', () => {
  const all = `${SECRET_SHOPPER_FACTS}\n${SECRET_SHOPPER_CONVERSATION_LAYER}\n${SECRET_SHOPPER_GREETING_VARIANTS.join('\n')}`;
  it('states the approved pricing exactly', () => {
    for (const s of ['$49 per location per month', '$99', '10 test calls per location', '$294', 'about $75', 'under $1']) {
      expect(all).toContain(s);
    }
    expect(SECRET_SHOPPER_FACTS).toContain('FREE');
  });
  it('states the guardrails', () => {
    for (const s of ['only', 'signed up', 'no competitor spying', 'recording-law', 'no fake bookings']) {
      expect(all.toLowerCase()).toContain(s.toLowerCase());
    }
  });
  it('never carries a banned statistic', () => {
    for (const banned of ['62%', '85%', '67%']) {
      expect(SECRET_SHOPPER_FACTS).not.toContain(banned);
      expect(SECRET_SHOPPER_GREETING_VARIANTS.join(' ')).not.toContain(banned);
      // The layer names the banned figures only inside its explicit
      // "never use" instruction, exactly like the homepage blocks do.
      const layer = SECRET_SHOPPER_CONVERSATION_LAYER;
      const idx = layer.indexOf('STATISTICS FOR THIS SESSION');
      expect(layer.slice(idx)).toContain('Never use any other missed-call percentage');
    }
  });
  it('the layer drives the page close: claim the free pilot week at the end, one ask', () => {
    expect(SECRET_SHOPPER_CONVERSATION_LAYER).toContain('THE CLOSE FOR THIS PAGE');
    expect(SECRET_SHOPPER_CONVERSATION_LAYER).toContain('Claim your free pilot week');
    expect(SECRET_SHOPPER_CONVERSATION_LAYER).toContain('our sales director');
    expect(SECRET_SHOPPER_CONVERSATION_LAYER).not.toContain('Ron');
  });
  it('the facts live in the general sales knowledge too', () => {
    expect(HOMEPAGE_KNOWLEDGE).toContain('AI SECRET SHOPPER — THE SERVICE');
    expect(HOMEPAGE_KNOWLEDGE).toContain('$49 per location per month');
  });
});
