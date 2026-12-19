const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { learningLinks } from '../_shared/website-learning.ts';
import { fetchFirecrawlScreenshot, markFirecrawlRequest } from '../_shared/firecrawl-screenshot.ts';
import { buildCookieConsentDismissalScript } from '../_shared/cookie-consent-dismissal.ts';
import {
  consentScanFlagsFromEvidence,
  extractConsentEvidenceFromFirecrawlPayload,
  looksLikeBotWall,
  mergeConsentBannerFlags,
  probeConsentBannerViaBrowserless,
  type ConsentBannerScanFlags,
} from '../_shared/consent-scan-probe.ts';
import { TEXT_MODEL } from '../_shared/text-models.ts';
import {
  shouldKeepStoredContent,
  type ContentOverwriteSignals,
} from '../_shared/content-overwrite-guard.ts';
import {
  guardedScreenshotValue,
  shouldKeepStoredScreenshot,
} from '../_shared/screenshot-banner-guard.ts';
import { rehostScreenshotUrlWith } from '../_shared/screenshot-rehost.ts';
import { detectContentLanguage } from '../_shared/content-language.ts';
import { REALTOR_EXAMPLE_PINNED_LEADS } from '../_shared/realtor-example-pinned-leads.ts';
import { B2B_EXAMPLE_PINNED_LEADS } from '../_shared/b2b-example-pinned-leads.ts';
import { extractVoiceIdentityFromCopy, formatVoiceIdentitySection } from '../_shared/voice-identity.ts';

const FIRECRAWL_BASE = 'https://api.firecrawl.dev/v1';
const GOOGLE_AI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const ALLOWED_NICHES = ['realtors', 'medspa', 'autodetail', 'veterinary', 'marine', 'general'] as const;
type AllowedNiche = (typeof ALLOWED_NICHES)[number];

const normalizeUrl = (value: string) => {
  const trimmed = value.trim();
  return trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`;
};

const TRACKING_PARAMS = ['fbclid', 'gclid', 'msclkid', 'igshid', 'mc_cid', 'mc_eid'];

/** Keep the exact page the user gave us (deep listing links included); only drop tracking params */
const toTargetUrl = (value: string) => {
  try {
    const url = new URL(normalizeUrl(value));
    TRACKING_PARAMS.forEach((param) => url.searchParams.delete(param));
    Array.from(url.searchParams.keys())
      .filter((key) => key.toLowerCase().startsWith('utm_'))
      .forEach((key) => url.searchParams.delete(key));
    url.hash = '';
    return url.toString().replace(/\?$/, '');
  } catch {
    return normalizeUrl(value);
  }
};

/** True when the URL points at a specific page rather than the site root */
const isDeepLink = (value: string) => {
  try {
    const url = new URL(normalizeUrl(value));
    return url.pathname.replace(/\/+$/, '') !== '';
  } catch {
    return false;
  }
};


/** Extract phone numbers from text content */
const extractPhones = (text: string): string[] => {
  const phoneRegex = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;
  const matches = text.match(phoneRegex) || [];
  return unique(matches.map((p) => p.replace(/[^\d+]/g, '').replace(/^1(\d{10})$/, '$1')).filter((p) => p.length >= 10)).slice(0, 5);
};

/** Extract email addresses from text content */
const extractEmails = (text: string): string[] => {
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const excluded = /example\.com|test\.com|email\.com|domain\.com|sentry|google|facebook|twitter|recaptcha/i;
  const matches = text.match(emailRegex) || [];
  return unique(matches.filter((e) => !excluded.test(e)).map((e) => e.toLowerCase())).slice(0, 5);
};

const unwrapFirecrawlPayload = (payload: any) => payload?.data?.data ?? payload?.data ?? payload ?? {};

const cleanText = (value?: string | null) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

const truncate = (value: string, max: number) => value.slice(0, max);

const unique = (items: string[]) => Array.from(new Set(items.filter(Boolean)));

const parseJsonContent = (value: string) => {
  const cleaned = value
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  return JSON.parse(cleaned);
};

const getHost = (value: string) => {
  try {
    return new URL(value).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

const mapDetectedNiche = (value?: string | null, fallback?: string | null): AllowedNiche => {
  const normalized = cleanText(value).toLowerCase();
  const candidate = normalized || cleanText(fallback).toLowerCase();

  if (/realtor|real estate|property/.test(candidate)) return 'realtors';
  if (/medspa|med spa|aesthetic|injectable|botox|facial|skin/.test(candidate)) return 'medspa';
  if (/detail|detailing|ceramic|paint correction|car wash|vehicle/.test(candidate)) return 'autodetail';
  if (/vet|veterinar|animal hospital|pet clinic|pet care/.test(candidate)) return 'veterinary';
  if (/marine|boat|yacht|dock|outboard|inboard|haul/.test(candidate)) return 'marine';
  return 'general';
};

const inferNicheFromKeywords = (value: string, fallback?: string | null): AllowedNiche => mapDetectedNiche(value, fallback);

const pickRelevantLinks = (links: string[], rootUrl: string) => {
  const rootHost = getHost(rootUrl);
  const excluded = /(privacy|terms|login|signin|signup|cart|checkout|wp-admin|feed|tag\/|category\/|author\/)/i;
  // High-priority pages: pricing, services, products, FAQ — generic across all industries
  const highPriority = /(pric|cost|rate|fee|menu|package|plan|product|special|deal|offer|discount|promotion|shop|catalog|faq|question|support|help)/i;
  const preferred = /(about|service|services|treatment|pricing|faq|contact|location|locations|team|gallery|reviews|testimonial|book|appointment|schedule|quote|estimate|menu|packages|plans|rates|fees|costs|offerings|product|shop|catalog|inventory|portfolio|project|work|before-after|showroom|staff|our-team|how-it-works|process|why-us|blog|news|resources|careers)/i;

  const filtered = unique(
    links
      .map((link) => cleanText(link))
      .filter(Boolean)
      .filter((link) => /^https?:\/\//i.test(link))
      .filter((link) => getHost(link) === rootHost)
      .filter((link) => !excluded.test(link))
  ).filter((link) => link !== rootUrl);

  // Sort: high-priority (pricing/products) first, then preferred, then the rest
  filtered.sort((a, b) => {
    const aHigh = Number(highPriority.test(a));
    const bHigh = Number(highPriority.test(b));
    if (aHigh !== bHigh) return bHigh - aHigh;
    return Number(preferred.test(b)) - Number(preferred.test(a));
  });

  return filtered.slice(0, 6);
};

/**
 * For deep links (e.g. a single listing page), pick sibling/child pages that live under the
 * same path branch so we learn about that specific agent/section — never the whole parent site.
 */
const pickDeepLinkChildren = (links: string[], targetUrl: string, limit: number) => {
  let target: URL;
  try {
    target = new URL(targetUrl);
  } catch {
    return [];
  }
  const segments = target.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  const branch = `/${segments.slice(0, Math.max(1, segments.length - 1)).join('/')}`;
  const excluded = /(privacy|terms|login|signin|signup|cart|checkout|wp-admin|feed)/i;

  return unique(
    links
      .map((link) => cleanText(link))
      .filter((link) => /^https?:\/\//i.test(link))
      .filter((link) => getHost(link) === getHost(targetUrl))
      .filter((link) => !excluded.test(link))
      .filter((link) => {
        try {
          const path = new URL(link).pathname.replace(/\/+$/, '');
          return path !== target.pathname.replace(/\/+$/, '') && (branch === '/' ? true : path.startsWith(branch));
        } catch {
          return false;
        }
      }),
  ).slice(0, limit);
};

type ViewportConfig = {
  width: number;
  height: number;
  deviceScaleFactor: number;
  suffix: string;
  startDelayMs?: number;
  /**
   * Capture the whole page height instead of one viewport. Desktop only:
   * the demo's primary backdrop is the desktop shot, and it is the one
   * visitors scroll through on every device class. Tablet/mobile stay
   * viewport-height captures — they are alternate backdrops, and tripling
   * the tall-capture cost for them buys nothing the demo shows.
   */
  fullPage?: boolean;
};

/**
 * Cap on the full-page capture height, in CSS pixels (before the viewport's
 * deviceScaleFactor). 12000 CSS px ≈ 11 desktop viewports of content —
 * deeper than any homepage a demo visitor will scroll — while keeping the
 * PNG bounded: at 1920 wide × DSF 2 the uncapped worst cases (infinite
 * scroll feeds, parallax stacks) produce 30k–100k px monsters that blow
 * past the 8 MB storage bound and decode slowly on phones. The in-page
 * prep script measures the page, shrinks it to fit this cap when needed,
 * and pins html/body height to the measured value, so the fullPage stitch
 * stops exactly at the captured height.
 */
export const FULL_PAGE_MAX_HEIGHT = 12000;

const VIEWPORT_CONFIGS: ViewportConfig[] = [
  { width: 1920, height: 1080, deviceScaleFactor: 2, suffix: 'desktop', startDelayMs: 0, fullPage: true },
  { width: 768, height: 1024, deviceScaleFactor: 2, suffix: 'tablet', startDelayMs: 900 },
  { width: 390, height: 844, deviceScaleFactor: 3, suffix: 'mobile', startDelayMs: 1800 },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function browserlessScreenshotSingle(
  url: string,
  apiKey: string,
  leadId: string,
  supabaseUrl: string,
  supabaseServiceKey: string,
  viewport: ViewportConfig,
): Promise<string | null> {
  try {
    if (viewport.startDelayMs) {
      await sleep(viewport.startDelayMs);
    }

    console.log(`[Browserless] Taking ${viewport.suffix} screenshot of:`, url);
    let buffer: ArrayBuffer | null = null;

    // Full-page flow is TWO requests (desktop only): a cheap /content pass
    // whose injected script ends by parking the measured content height on
    // window.__fullPageHeightPx (serialized into the returned HTML), then
    // the /screenshot pass with the clip height set to that measurement.
    // A single /screenshot call cannot learn the height first — its clip
    // is fixed before anything runs. Tablet/mobile skip this entirely.
    let measuredFullPageHeight: number | null = null;
    if (viewport.fullPage === true) {
      try {
        const probe = await fetch(`https://production-sfo.browserless.io/content?token=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url,
            gotoOptions: { waitUntil: 'networkidle2', timeout: 30000 },
            addScriptTag: [{
              content: `
                (() => {
                  const capped = Math.min(
                    Math.max(document.body?.scrollHeight || 0, document.documentElement?.scrollHeight || 0, window.innerHeight || 0),
                    ${FULL_PAGE_MAX_HEIGHT},
                  );
                  window.__fullPageHeightPx = capped;
                  const marker = document.createElement('meta');
                  marker.setAttribute('name', 'x-fullpage-height');
                  marker.setAttribute('content', String(capped));
                  document.head.appendChild(marker);
                })();
              `,
            }],
          }),
        });
        if (probe.ok) {
          const html = await probe.text();
          const found = /x-fullpage-height" content="(\d+)"/.exec(html);
          const parsed = found ? Number(found[1]) : NaN;
          if (Number.isFinite(parsed) && parsed >= viewport.height && parsed <= FULL_PAGE_MAX_HEIGHT) {
            measuredFullPageHeight = parsed;
          }
        } else {
          console.warn('[Browserless] full-page measure probe failed:', probe.status);
        }
      } catch (e) {
        console.warn('[Browserless] full-page measure probe error:', e);
      }
    }
    const fullPageHeightPx = measuredFullPageHeight ?? viewport.height;

    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await fetch(`https://production-sfo.browserless.io/screenshot?token=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          options: {
            // Only the desktop capture goes full-page (see ViewportConfig);
            // the Browserless option must reflect the CONFIG, not a blanket
            // true. Clip height = the measured content height (fallback:
            // the viewport height, i.e. today's behavior).
            fullPage: viewport.fullPage === true,
            ...(viewport.fullPage === true ? { clip: { x: 0, y: 0, width: viewport.width, height: fullPageHeightPx, scale: 1 } } : {}),
            type: 'png',
          },
          viewport: {
            width: viewport.width,
            height: viewport.height,
            deviceScaleFactor: viewport.deviceScaleFactor,
          },
          waitForTimeout: 14000,
          gotoOptions: {
            waitUntil: 'networkidle2',
            timeout: 45000,
          },
          waitForSelector: { selector: 'body', timeout: 8000 },
          addScriptTag: [{
            // Cookie-consent dismissal FIRST (demo surfaces must not show the
            // site's privacy banner): prefers Reject/Decline, falls back to
            // Accept only when no refusal exists, and keeps watching for
            // late banners while the overlay script below runs. See
            // _shared/cookie-consent-dismissal.ts (unit-tested).
            content: buildCookieConsentDismissalScript({ observeMs: 20000 }),
          }, {
            content: `
              (async () => {
                const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
                // Full-page captures are bounded (see FULL_PAGE_MAX_HEIGHT
                // in the function source — the value is baked in below).
                // Puppeteer's fullPage screenshot resizes the viewport to
                // the content height it measures from the layout — and
                // sites that constrain html/body (height:100%, overflow
                // clipping, inner scroll containers) REPORT a
                // viewport-sized height, so their "full page" comes back
                // as a single viewport. The measure below reads every
                // common height signal INCLUDING inner scrollers, and
                // the pin forces the reported height to the real content
                // height (capped) — the stitch then covers the whole
                // page, footer included.
                const FULL_PAGE_MAX_HEIGHT = ${FULL_PAGE_MAX_HEIGHT};
                const measureAndPinPageHeight = () => {
                  try {
                    const reportedPageHeight = () => {
                      let h = Math.max(
                        document.body?.scrollHeight || 0,
                        document.documentElement?.scrollHeight || 0,
                        window.innerHeight || 0,
                      );
                      document.querySelectorAll('body *').forEach((el) => {
                        if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 4) {
                          h = Math.max(h, el.scrollHeight);
                        }
                      });
                      return h;
                    };
                    let height = reportedPageHeight();
                    if (height > FULL_PAGE_MAX_HEIGHT) {
                      // Shrink the page to the cap from the bottom up:
                      // trailing non-content blocks go first; sections
                      // carrying headings are never eaten. If the page
                      // cannot shrink enough, capture it unpinned rather
                      // than mutilating it.
                      let remaining = height - FULL_PAGE_MAX_HEIGHT;
                      const children = Array.from(document.body?.children || []);
                      for (let i = children.length - 1; i >= 0 && remaining > 0; i--) {
                        const el = children[i];
                        if (!(el instanceof HTMLElement)) continue;
                        if (el.querySelector('h1, h2')) continue;
                        const rect = el.getBoundingClientRect();
                        const cut = Math.min(Math.max(rect.height - 48, 0), remaining);
                        if (cut <= 0) continue;
                        el.style.height = (rect.height - cut) + 'px';
                        el.style.maxHeight = (rect.height - cut) + 'px';
                        el.style.overflow = 'hidden';
                        remaining -= cut;
                      }
                      height = reportedPageHeight();
                      if (height > FULL_PAGE_MAX_HEIGHT) return;
                    }
                    // Force html/body to REPORT the full content height:
                    // with the scrollbar parked at the layout edge, the
                    // fullPage stitch measures exactly this height — one
                    // viewport for tablet/mobile configs, the whole
                    // (capped) page for desktop.
                    document.documentElement.style.setProperty('height', '100000px', 'important');
                    if (document.body) document.body.style.setProperty('height', '100000px', 'important');
                    return Math.min(reportedPageHeight(), FULL_PAGE_MAX_HEIGHT);
                  } catch (e) { /* best effort — capture proceeds unpinned */ }
                };

                const closeOverlays = () => {
                  // Phase 1: Click all dismiss/close/accept buttons we can find
                  const clickSelectors = [
                    // Cookie consent is NOT handled here: the dedicated
                    // dismissal script (injected before this one) owns it and
                    // prefers Reject — this list must never click accept-style
                    // consent buttons indiscriminately again.
                    // Generic close buttons
                    '[class*="popup"] [class*="close"]', '[class*="popup"] button[class*="dismiss"]',
                    '[class*="modal"] [class*="close"]', '[class*="modal"] button[class*="dismiss"]',
                    '[class*="overlay"] [class*="close"]', '[class*="overlay"] button[class*="dismiss"]',
                    '[class*="banner"] [class*="close"]', '[class*="banner"] button[class*="dismiss"]',
                    '[class*="dialog"] [class*="close"]', '[class*="dialog"] button[class*="dismiss"]',
                    '[class*="lightbox"] [class*="close"]',
                    '[aria-label*="close" i]', '[aria-label*="dismiss" i]',
                    '[title*="close" i]', '[title*="dismiss" i]',
                    'button[class*="close"]', 'button[id*="close"]',
                    // Newsletter / signup popups
                    '[class*="newsletter"] [class*="close"]', '[class*="signup"] [class*="close"]',
                    '[class*="subscribe"] [class*="close"]', '[class*="sign-up"] [class*="close"]',
                    '[class*="email-capture"] [class*="close"]', '[class*="lead-capture"] [class*="close"]',
                    '[class*="promo"] [class*="close"]', '[class*="offer"] [class*="close"]',
                    // Common framework patterns
                    '.modal .close', '.modal-close', '.popup-close',
                    '[data-dismiss="modal"]', '[data-close]', '[data-action="close"]',
                    'button.close-button', 'button.btn-close', '.btn-close',
                    // X icon buttons (SVG close icons)
                    'button:has(svg[class*="close"])', 'button:has(svg[class*="x"])',
                  ];
                  const clicked = new Set();
                  for (const sel of clickSelectors) {
                    try {
                      document.querySelectorAll(sel).forEach((el) => {
                        if (el instanceof HTMLElement && !clicked.has(el)) {
                          clicked.add(el);
                          el.click();
                        }
                      });
                    } catch {}
                  }

                  // Phase 2: Force-hide any remaining fixed/absolute overlays that cover the viewport
                  document.querySelectorAll('div, section, aside, [role="dialog"], [role="alertdialog"]').forEach((el) => {
                    if (!(el instanceof HTMLElement)) return;
                    const style = window.getComputedStyle(el);
                    const pos = style.position;
                    if (pos !== 'fixed' && pos !== 'absolute') return;
                    const z = parseInt(style.zIndex || '0', 10);
                    if (z < 100) return;
                    const rect = el.getBoundingClientRect();
                    const coversViewport = rect.width > window.innerWidth * 0.4 && rect.height > window.innerHeight * 0.3;
                    const isBackdrop = style.backgroundColor?.includes('rgba') || parseFloat(style.opacity || '1') < 0.95;
                    if (coversViewport || isBackdrop) {
                      el.style.display = 'none';
                    }
                  });

                  // Phase 3: Remove common overlay/backdrop classes entirely
                  document.querySelectorAll('.modal-backdrop, .overlay-backdrop, [class*="backdrop"], [class*="overlay-bg"]').forEach((el) => {
                    if (el instanceof HTMLElement) el.style.display = 'none';
                  });

                  // Phase 4: Restore body scroll (many popups add overflow:hidden)
                  document.body.style.overflow = '';
                  document.body.style.overflowY = '';
                  document.documentElement.style.overflow = '';
                  document.documentElement.style.overflowY = '';
                };

                const makeMediaEager = () => {
                  document.querySelectorAll('img, iframe, video source').forEach((node) => {
                    if (!(node instanceof HTMLElement)) return;
                    node.setAttribute('loading', 'eager');
                    node.setAttribute('fetchpriority', 'high');
                  });

                  document.querySelectorAll('img').forEach((img) => {
                    const dataSrc = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original');
                    const dataSrcset = img.getAttribute('data-srcset') || img.getAttribute('data-lazy-srcset');
                    if ((!img.getAttribute('src') || img.getAttribute('src') === '') && dataSrc) img.setAttribute('src', dataSrc);
                    if ((!img.getAttribute('srcset') || img.getAttribute('srcset') === '') && dataSrcset) img.setAttribute('srcset', dataSrcset);
                    img.removeAttribute('loading');
                  });

                  // Replace video elements with their poster or first frame
                  document.querySelectorAll('video').forEach((video) => {
                    try {
                      // If poster exists, replace video with an img
                      if (video.poster) {
                        const img = document.createElement('img');
                        img.src = video.poster;
                        img.style.cssText = window.getComputedStyle(video).cssText;
                        img.style.width = video.offsetWidth + 'px';
                        img.style.height = video.offsetHeight + 'px';
                        img.style.objectFit = 'cover';
                        video.parentNode?.replaceChild(img, video);
                        return;
                      }
                      // Try to capture the first frame via canvas
                      if (video.readyState >= 2 && video.videoWidth > 0) {
                        const canvas = document.createElement('canvas');
                        canvas.width = video.videoWidth;
                        canvas.height = video.videoHeight;
                        const ctx = canvas.getContext('2d');
                        if (ctx) {
                          ctx.drawImage(video, 0, 0);
                          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
                          if (dataUrl && dataUrl.length > 100) {
                            const img = document.createElement('img');
                            img.src = dataUrl;
                            img.style.cssText = window.getComputedStyle(video).cssText;
                            img.style.width = video.offsetWidth + 'px';
                            img.style.height = video.offsetHeight + 'px';
                            img.style.objectFit = 'cover';
                            video.parentNode?.replaceChild(img, video);
                            return;
                          }
                        }
                      }
                      // Fallback: pause and show first frame in place
                      video.pause();
                      video.currentTime = 0;
                    } catch (e) { /* cross-origin or other error, skip */ }
                  });
                };

                const decodeImages = async () => {
                  const images = Array.from(document.images || []);
                  await Promise.allSettled(images.map((img) => {
                    if (img.complete) return Promise.resolve();
                    if (typeof img.decode === 'function') {
                      return img.decode().catch(() => undefined);
                    }
                    return new Promise((resolve) => {
                      img.addEventListener('load', () => resolve(undefined), { once: true });
                      img.addEventListener('error', () => resolve(undefined), { once: true });
                    });
                  }));
                };

                closeOverlays();
                makeMediaEager();
                await wait(1200);

                const maxScroll = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, window.innerHeight);
                const viewport = Math.max(window.innerHeight, 1);
                for (let y = 0; y < maxScroll; y += Math.max(320, Math.round(viewport * 0.8))) {
                  window.scrollTo({ top: y, behavior: 'auto' });
                  makeMediaEager();
                  closeOverlays();
                  await wait(350);
                }

                await decodeImages();
                await wait(1200);
                window.scrollTo({ top: 0, behavior: 'auto' });
                closeOverlays();
                window.__fullPageHeightPx = measureAndPinPageHeight();
              })();
            `
          }],
        }),
      });

      if (response.ok) {
        buffer = await response.arrayBuffer();
        break;
      }

      const errText = await response.text();
      const isRetryableRateLimit = response.status === 429 && attempt < 1;
      console.error(`[Browserless] ${viewport.suffix} screenshot failed:`, response.status, errText);

      if (!isRetryableRateLimit) {
        return null;
      }

      console.log(`[Browserless] Retrying ${viewport.suffix} screenshot after rate limit...`);
      await sleep(2000);
    }

    if (!buffer) {
      return null;
    }

    console.log(`[Browserless] ${viewport.suffix} screenshot captured, size:`, buffer.byteLength);

    // The stored object name follows the actual bytes: a desktop capture
    // that had to be JPEG-capped lands as .jpg (see capScreenshotBytes).
    const capped = await capScreenshotBytes(buffer);
    const uploadBytes = capped.bytes;
    const uploadType = capped.type;
    if (capped.wasConverted) {
      console.log(`[Browserless] ${viewport.suffix} screenshot JPEG-capped to ${uploadBytes.byteLength} bytes`);
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const filePath = viewport.suffix === 'desktop'
      ? `${leadId}.${capped.extension}`
      : `${leadId}-${viewport.suffix}.${capped.extension}`;
    const { error: uploadError } = await supabase.storage
      .from('website-screenshots')
      .upload(filePath, uploadBytes, {
        contentType: uploadType,
        upsert: true,
      });

    if (uploadError) {
      console.error(`[Browserless] ${viewport.suffix} upload error:`, uploadError);
      return null;
    }

    const { data: publicUrlData } = supabase.storage
      .from('website-screenshots')
      .getPublicUrl(filePath);

    console.log(`[Browserless] ${viewport.suffix} screenshot uploaded:`, publicUrlData.publicUrl);
    return publicUrlData.publicUrl;
  } catch (err) {
    console.error(`[Browserless] ${viewport.suffix} screenshot error:`, err);
    return null;
  }
}

/** Capture screenshots for all viewports (desktop, tablet, mobile) in parallel */
async function browserlessMultiScreenshot(
  url: string,
  apiKey: string,
  leadId: string,
  supabaseUrl: string,
  supabaseServiceKey: string,
): Promise<{ desktop: string | null; tablet: string | null; mobile: string | null }> {
  const results = await Promise.allSettled(
    VIEWPORT_CONFIGS.map((vp) =>
      browserlessScreenshotSingle(url, apiKey, leadId, supabaseUrl, supabaseServiceKey, vp)
    )
  );

  return {
    desktop: results[0].status === 'fulfilled' ? results[0].value : null,
    tablet: results[1].status === 'fulfilled' ? results[1].value : null,
    mobile: results[2].status === 'fulfilled' ? results[2].value : null,
  };
}

/** Use Browserless headless Chrome to read page content when Firecrawl is blocked */
async function browserlessReadContent(url: string, apiKey: string): Promise<{ markdown: string; title: string; description: string } | null> {
  try {
    console.log('[Browserless] Reading content from:', url);
    const response = await fetch(`https://production-sfo.browserless.io/content?token=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        waitForTimeout: 5000,
        gotoOptions: {
          waitUntil: 'networkidle2',
          timeout: 30000,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('[Browserless] Content read failed:', response.status, errText);
      return null;
    }

    const html = await response.text();
    if (!html || html.length < 100) {
      console.warn('[Browserless] Content too short, likely blocked');
      return null;
    }

    // Extract title
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';

    // Extract meta description
    const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["']/i);
    const description = descMatch ? descMatch[1].replace(/\s+/g, ' ').trim() : '';

    // Strip scripts, styles, nav, footer, header tags and extract text
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<nav[\s\S]*?<\/nav>/gi, '')
      .replace(/<footer[\s\S]*?<\/footer>/gi, '')
      .replace(/<header[\s\S]*?<\/header>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length < 50) {
      console.warn('[Browserless] Extracted text too short after cleanup');
      return null;
    }

    console.log('[Browserless] Content extracted, length:', cleaned.length);
    return {
      markdown: truncate(cleaned, 30000),
      title,
      description,
    };
  } catch (err) {
    console.error('[Browserless] Content read error:', err);
    return null;
  }
}

async function firecrawlRequest(path: string, apiKey: string, body: Record<string, unknown>, retries = 1): Promise<any> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const requestBody = { ...body };
    if (attempt > 0) {
      requestBody.timeout = 45000;
      if (Array.isArray(requestBody.formats)) {
        requestBody.formats = (requestBody.formats as string[]).filter(
          (f: string) => !f.startsWith('screenshot')
        );
      }
      console.log(`Firecrawl retry ${attempt} for ${path} (simplified)`);
    }

    // Stamp the shared Firecrawl pacing clock so the v2 screenshot leg can
    // hold off briefly instead of bursting into a free-tier 429.
    markFirecrawlRequest();
    const response = await fetch(`${FIRECRAWL_BASE}${path}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    const data = await response.json().catch(() => null);

    if (response.ok) return data;

    lastError = new Error(`Firecrawl error [${response.status}]: ${JSON.stringify(data)}`);

    const isRetryable = response.status === 408 || response.status >= 500;
    if (!isRetryable || attempt === retries) break;

    await new Promise((r) => setTimeout(r, 1000));
  }

  throw lastError!;
}

async function scrapeMarkdownPage(url: string, apiKey: string) {
  const response = await firecrawlRequest('/scrape', apiKey, {
    url,
    formats: ['markdown', 'summary'],
    onlyMainContent: true,
    waitFor: 1500,
    timeout: 12000,
  }, 0);

  const data = unwrapFirecrawlPayload(response);
  return {
    url,
    title: cleanText(data.metadata?.title),
    summary: cleanText(data.summary),
    markdown: truncate(cleanText(data.markdown), 12000),
  };
}

async function scrapeScreenshotFallback(url: string, apiKey: string) {
  try {
    // v2 /scrape via the shared client: the v1 endpoint rejects the old
    // v1-style screenshot options key (400, live logs 2026-11-13). The
    // shared call carries the pacing + bounded 429 retry; the returned
    // Firecrawl URL still expires in 24h, so the caller re-hosts it.
    // The consent dismissal runs as Firecrawl actions before the capture;
    // the shared client retries without actions if they are rejected.
    const response = await fetchFirecrawlScreenshot(url, apiKey, {
      consentDismissalScript: buildCookieConsentDismissalScript({ observeMs: 3000 }),
    });

    // Consent RECORDING (Publish #49 follow-up + witness repair): the
    // dismissal actions end with read-backs of the script's live report
    // AND the independent text/CMP witness, which Firecrawl returns in
    // actions.javascriptReturns when the tier supports it. Extracted
    // from the RAW payload (the unwrap below drops actions); absent on
    // tiers that discard action values — the Browserless probe remains
    // the primary recorder. An absent/empty read-back is UNRECORDED
    // (null evidence), never a witnessed false.
    const consentEvidence = extractConsentEvidenceFromFirecrawlPayload(response);

    const data = unwrapFirecrawlPayload(response);
    const screenshotUrl = typeof data?.screenshot === 'string' && data.screenshot ? data.screenshot : null;
    if (!screenshotUrl) return null;

    // Even with the longer wait, a screenshot snapped before the page
    // painted is a solid-color frame — worse than none, because the demo
    // displays it as the site's picture and a loaded blank image triggers
    // no further fallback. Drop likely-blank frames so the caller takes
    // the same no-screenshot path as a failed scrape.
    if (await isLikelyBlankScreenshot(screenshotUrl)) return null;

    return { screenshotUrl, consentEvidence };
  } catch (error) {
    console.warn('Fallback screenshot scrape failed:', error);
    return null;
  }
}

const REHOST_MAX_BYTES = 8 * 1024 * 1024;

/**
 * Preferred maximum bytes for a stored screenshot. Captures above this
 * target are JPEG-capped when conversion works, because smaller objects
 * load faster and cost less to serve. The target is NOT a permanence gate:
 * if conversion is unavailable or fails, the downloaded original bytes are
 * still stored (subject to the re-host download ceiling) rather than left
 * on a Firecrawl signed URL that expires and later 403s in the demo.
 */
export const SCREENSHOT_MAX_BYTES = REHOST_MAX_BYTES;

/**
 * JPEG-cap an oversized PNG screenshot IN THE CAPTURE BROWSER. The edge
 * runtime has no image codec, so the decode + re-encode happens through
 * the same Browserless API that took the picture: the PNG is POSTed back
 * as base64, drawn onto a canvas, and exported as JPEG (quality 0.85 —
 * screenshot text stays legible while photographic homepages shrink
 * 5–20×). Best-effort by design: ANY failure (no key, HTTP error,
 * undecodable bytes, or the JPEG somehow still over the bound) returns
 * the original PNG bytes — the caller stores what it has rather than
 * nothing. Only ever called on the oversized path; in-bounds captures
 * are untouched.
 */
export async function shrinkScreenshotViaBrowser(
  apiKey: string,
  pngBase64: string,
  quality = 0.85,
  fetcher: typeof fetch = fetch,
): Promise<ArrayBuffer | null> {
  try {
    const response = await fetcher(`https://production-sfo.browserless.io/function?token=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: `export default async function ({ page }) {
          const dataUrl = await page.evaluate(async (src) => {
            const img = new Image();
            img.src = src;
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
            return canvas.toDataURL('image/jpeg', ${quality});
          }, 'data:image/png;base64,' + ${JSON.stringify(pngBase64)});
          if (!dataUrl) return { data: null, type: 'application/json' };
          return { data: { b64: dataUrl.split(',')[1] }, type: 'application/json' };
        }`,
        context: {},
      }),
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    const b64 = typeof payload?.b64 === 'string' ? payload.b64 : null;
    if (!b64) return null;
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out.buffer;
  } catch {
    return null;
  }
}

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
};

/**
 * Decide what bytes actually get stored for a capture: in-bounds PNGs
 * pass through untouched; oversized PNGs are JPEG-capped via the capture
 * browser when a key is available. Exported for tests — the decision
 * (pass-through vs convert vs best-effort keep) is the contract.
 */
export async function capScreenshotBytesWith(
  buffer: ArrayBuffer,
  apiKey: string | null,
  shrinker: typeof shrinkScreenshotViaBrowser = shrinkScreenshotViaBrowser,
  maxBytes: number = SCREENSHOT_MAX_BYTES,
): Promise<{ bytes: ArrayBuffer; type: string; extension: string; wasConverted: boolean }> {
  const png = { bytes: buffer, type: 'image/png', extension: 'png', wasConverted: false };
  if (buffer.byteLength <= maxBytes) return png;
  if (!apiKey) return png;
  try {
    const jpeg = await shrinker(apiKey, arrayBufferToBase64(buffer));
    if (jpeg && jpeg.byteLength > 0 && jpeg.byteLength <= maxBytes) {
      return { bytes: jpeg, type: 'image/jpeg', extension: 'jpg', wasConverted: true };
    }
  } catch { /* fall through — keep the original capture */ }
  return png;
}

const BLANK_FRAME_MAX_BYTES = 15 * 1024;
const BLANK_FRAME_MIN_WIDTH = 1200;
const BLANK_FRAME_MIN_HEIGHT = 700;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Best-effort blank-frame detector for Firecrawl fallback screenshots.
 *
 * A solid-color PNG at full desktop size compresses to a few KB (the blank
 * greatgulf.com frame verified 2026-11-09 was ~8.5 KB at 1920×1080), while
 * real homepage screenshots are typically > 100 KB. So a PNG whose IHDR
 * dimensions are desktop-sized (>= 1200×700) yet whose total size is
 * < 15 KB is almost certainly a single solid color — the capture fired
 * before the page painted.
 *
 * Dependency-free by design: PNG width/height are plain big-endian uint32s
 * at bytes 16–23 (8-byte signature, then the IHDR chunk length + type), so
 * no image library is needed. Deliberately conservative — this NEVER throws
 * and NEVER rejects on doubt: non-PNG images (JPEG/WebP), small images,
 * failed or oversized downloads and any parse error all return false,
 * i.e. accept the screenshot exactly as before. The guard can only ever
 * turn a likely-blank screenshot into the existing no-screenshot path; it
 * must never fail or block the scan.
 *
 * Tall frames: since the desktop capture went full-page, the desktop
 * fallback can legitimately return very tall PNGs. The byte budget scales
 * with the pixel count (see blankFrameBudgetBytes), so a tall REAL page
 * keeps its proportionally larger solid-color allowance and a tall BLANK
 * frame — solid color at any height — is still rejected.
 */
export function blankFrameBudgetBytes(width: number, height: number): number {
  const pixels = Math.max(0, width) * Math.max(0, height);
  const budget = Math.floor(pixels * (BLANK_FRAME_MAX_BYTES / (BLANK_FRAME_MIN_WIDTH * BLANK_FRAME_MIN_HEIGHT)));
  // Never below the historic flat budget, never above the storage bound.
  return Math.min(REHOST_MAX_BYTES, Math.max(BLANK_FRAME_MAX_BYTES, budget));
}

/** Pure blank-frame decision over raw bytes (tests drive this directly). */
export function isLikelyBlankPng(bytes: Uint8Array): boolean {
  if (bytes.byteLength === 0 || bytes.byteLength > REHOST_MAX_BYTES) return false;
  // PNG signature check — the size heuristic is only calibrated for PNG.
  if (bytes.byteLength < 24) return false;
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (width < BLANK_FRAME_MIN_WIDTH || height < BLANK_FRAME_MIN_HEIGHT) return false;
  if (bytes.byteLength >= blankFrameBudgetBytes(width, height)) return false;
  return true;
}

export async function isLikelyBlankScreenshot(
  screenshotUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  try {
    if (screenshotUrl.startsWith('data:')) return false;

    const response = await fetcher(screenshotUrl, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) return false;

    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > REHOST_MAX_BYTES) return false;

    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (!isLikelyBlankPng(bytes)) return false;

    const view = new DataView(buffer);
    console.warn(
      `[Screenshot] Rejected likely-blank frame (${bytes.byteLength} bytes at ${view.getUint32(16)}x${view.getUint32(20)}): ${screenshotUrl}`,
    );
    return true;
  } catch (error) {
    console.warn('[Screenshot] Blank-frame check failed, accepting screenshot:', error);
    return false;
  }
}

// Hard sanity ceiling on the re-host DOWNLOAD only: past ~32 MB the bytes
// are not worth hauling into the function. Between the preferred storage
// bound and this ceiling, the capture is downloaded and JPEG-capped — or,
// if capping fails, stored as the original bytes (see the shared helper).
const REHOST_DOWNLOAD_CEILING = 32 * 1024 * 1024;

/**
 * Adapt the dependency-injected re-host helper to this function's Supabase
 * storage bucket. The helper owns the permanence policy: conversion is
 * attempted for oversized captures, but a failed/still-oversized conversion
 * uploads the downloaded original bytes instead of keeping Firecrawl's
 * expiring signed URL. Only download/upload failures keep the provider URL.
 */
async function rehostScreenshotUrl(
  screenshotUrl: string,
  leadId: string,
  supabaseUrl: string,
  supabaseServiceKey: string,
  suffix = 'desktop',
  browserlessApiKey?: string | null,
): Promise<string> {
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  return rehostScreenshotUrlWith(screenshotUrl, {
    capBytes: (buffer) => capScreenshotBytesWith(buffer, browserlessApiKey ?? null),
    preferredMaxBytes: REHOST_MAX_BYTES,
    downloadCeiling: REHOST_DOWNLOAD_CEILING,
    upload: async ({ bytes, contentType, extension }) => {
      const filePath = `demo-screenshots/${leadId}-${suffix}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from('email-assets')
        .upload(filePath, bytes, {
          contentType,
          upsert: true,
        });

      if (uploadError) {
        console.error('[Rehost] Screenshot upload error, keeping original URL:', uploadError);
        return null;
      }

      const { data: publicUrlData } = supabase.storage
        .from('email-assets')
        .getPublicUrl(filePath);
      return publicUrlData.publicUrl;
    },
  });
}

const escapeSvgText = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const splitTextIntoLines = (value: string, maxLineLength: number, maxLines: number) => {
  const words = cleanText(value).split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxLineLength) {
      current = next;
      continue;
    }

    if (current) lines.push(current);
    current = word;

    if (lines.length >= maxLines - 1) break;
  }

  if (lines.length < maxLines && current) lines.push(current);

  if (lines.length === maxLines) {
    lines[maxLines - 1] = truncate(lines[maxLines - 1], Math.max(0, maxLineLength - 1)).trimEnd() + '…';
  }

  return lines.slice(0, maxLines);
};

const buildGeneratedFallbackScreenshot = ({
  businessName,
  websiteUrl,
  description,
  niche,
  serviceArea,
  highlights = [],
}: {
  businessName?: string | null;
  websiteUrl: string;
  description?: string | null;
  niche?: string | null;
  serviceArea?: string | null;
  highlights?: string[];
}) => {
  const title = truncate(cleanText(businessName) || getHost(websiteUrl) || 'Website preview', 42);
  const host = truncate(getHost(websiteUrl) || cleanText(websiteUrl), 54);
  const summary = cleanText(description) || `We captured the business details for ${title}, but a live screenshot was unavailable.`;
  const summaryLines = splitTextIntoLines(summary, 42, 5);
  const detailLines = unique([
    serviceArea ? `Service area: ${serviceArea}` : '',
    niche ? `Niche: ${niche.replace(/-/g, ' ')}` : '',
    ...highlights.map((item) => cleanText(item)).filter(Boolean).slice(0, 3),
  ]).slice(0, 5);

  const summaryMarkup = summaryLines
    .map((line, index) => `<tspan x="110" dy="${index === 0 ? 0 : 42}">${escapeSvgText(line)}</tspan>`)
    .join('');
  const detailMarkup = detailLines
    .map((line, index) => `<tspan x="1035" dy="${index === 0 ? 0 : 38}">${escapeSvgText(line)}</tspan>`)
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" fill="none">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1600" y2="900" gradientUnits="userSpaceOnUse">
        <stop stop-color="#07111E"/>
        <stop offset="0.55" stop-color="#0E2035"/>
        <stop offset="1" stop-color="#091725"/>
      </linearGradient>
      <linearGradient id="panel" x1="56" y1="56" x2="1544" y2="844" gradientUnits="userSpaceOnUse">
        <stop stop-color="#13253B"/>
        <stop offset="1" stop-color="#0E1B2C"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bg)"/>
    <circle cx="1320" cy="148" r="180" fill="#25D0FF" fill-opacity="0.12"/>
    <circle cx="260" cy="760" r="220" fill="#6EE7B7" fill-opacity="0.10"/>
    <rect x="56" y="56" width="1488" height="788" rx="40" fill="url(#panel)" stroke="#2A415D"/>
    <rect x="96" y="96" width="1408" height="52" rx="26" fill="#16283D"/>
    <circle cx="126" cy="122" r="8" fill="#F87171"/>
    <circle cx="154" cy="122" r="8" fill="#FBBF24"/>
    <circle cx="182" cy="122" r="8" fill="#34D399"/>
    <text x="220" y="128" fill="#9FB2C9" font-family="Arial, Helvetica, sans-serif" font-size="20">Scan-based preview</text>
    <text x="110" y="208" fill="#73D0FF" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="2">CAPTURED WEBSITE SUMMARY</text>
    <text x="110" y="300" fill="#F8FBFF" font-family="Arial, Helvetica, sans-serif" font-size="58" font-weight="700">${escapeSvgText(title)}</text>
    <text x="110" y="346" fill="#9FB2C9" font-family="Arial, Helvetica, sans-serif" font-size="26">${escapeSvgText(host)}</text>
    <text x="110" y="456" fill="#E6EEF9" font-family="Arial, Helvetica, sans-serif" font-size="34">${summaryMarkup}</text>
    <rect x="980" y="214" width="430" height="428" rx="30" fill="#15263B" stroke="#2A415D"/>
    <text x="1035" y="276" fill="#F8FBFF" font-family="Arial, Helvetica, sans-serif" font-size="28" font-weight="700">Captured details</text>
    <text x="1035" y="336" fill="#C8D5E6" font-family="Arial, Helvetica, sans-serif" font-size="28">${detailMarkup}</text>
    <rect x="980" y="674" width="430" height="108" rx="26" fill="#0E1C2D" stroke="#2A415D"/>
    <text x="1035" y="724" fill="#73D0FF" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700" letter-spacing="1.6">LIVE SITE UNAVAILABLE</text>
    <text x="1035" y="760" fill="#C8D5E6" font-family="Arial, Helvetica, sans-serif" font-size="24">The demo can still use the scanned business info.</text>
  </svg>`;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

async function webResearch(firecrawlKey: string, queries: string[]): Promise<string[]> {
  const results: string[] = [];
  for (const query of queries) {
    try {
      const response = await fetch(`${FIRECRAWL_BASE}/search`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${firecrawlKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query, limit: 3 }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok && Array.isArray(data?.data)) {
        for (const item of data.data) {
          const snippet = [
            item.title ? `**${item.title}**` : '',
            item.description || '',
            item.markdown ? truncate(cleanText(item.markdown), 1000) : '',
          ].filter(Boolean).join('\n');
          if (snippet.length > 10) results.push(snippet);
        }
      }
    } catch (err) {
      console.warn(`Web research failed for "${query}":`, err);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return results;
}

async function analyzeBusinessProfile({
  googleApiKey,
  websiteUrl,
  providedBusinessName,
  initialNiche,
  title,
  description,
  homepageMarkdown,
  combinedContent,
}: {
  googleApiKey?: string | null;
  websiteUrl: string;
  providedBusinessName?: string | null;
  initialNiche?: string | null;
  title?: string | null;
  description?: string | null;
  homepageMarkdown: string;
  combinedContent: string;
}) {
  const fallbackNiche = inferNicheFromKeywords(`${title ?? ''}\n${description ?? ''}\n${combinedContent}`, initialNiche);
  const fallbackName = cleanText(providedBusinessName) || cleanText(title) || getHost(websiteUrl) || 'This business';
  const fallbackSummary = cleanText(description) || `Modern, clearer positioning for ${fallbackName}.`;

  if (!googleApiKey) {
    return {
      businessName: fallbackName,
      detectedNiche: fallbackNiche,
      summary: fallbackSummary,
      serviceArea: '',
      serviceHighlights: [],
      trustSignals: [],
      faqs: [],
      toneKeywords: ['friendly', 'helpful', 'clear'],
      audience: '',
      callGoals: ['Answer questions clearly', 'Guide the caller to the next step'],
      pricing: [],
      competitors: [],
      reviews: [],
    };
  }

  const source = truncate(
    [
      `Website URL: ${websiteUrl}`,
      providedBusinessName ? `Business name from form: ${providedBusinessName}` : '',
      title ? `Title: ${title}` : '',
      description ? `Description: ${description}` : '',
      homepageMarkdown ? `Homepage content:\n${homepageMarkdown}` : '',
      combinedContent ? `Additional website content:\n${combinedContent}` : '',
      initialNiche ? `Initial niche hint from the form: ${initialNiche}` : '',
    ].filter(Boolean).join('\n\n'),
    16000,
  );

  try {
    const response = await fetch(GOOGLE_AI_BASE, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${googleApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: TEXT_MODEL,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Extract a comprehensive business profile from website content. Return strict JSON with these keys only: businessName (string), detectedNiche (string), summary (string), serviceArea (string with city/region/state), serviceHighlights (array of up to 10 short strings describing specific services offered), trustSignals (array of up to 6 short strings), faqs (array of up to 10 question-and-answer pairs as strings — include every FAQ found on the website verbatim), toneKeywords (array of up to 5 short strings), audience (string describing target customers), callGoals (array of up to 4 short strings), pricing (array of up to 12 strings with ANY and ALL pricing info found — include every single price point, package name, and tier from lowest to highest), competitors (array of up to 3 competitor company names if mentioned). detectedNiche must be one of: realtors, medspa, autodetail, veterinary, marine, general. Use the form niche only as a weak hint. If the website contradicts it, override it. Never default to realtors unless the content clearly indicates real estate. For serviceArea, extract the specific city, region, or metro area they serve. For pricing, be EXHAUSTIVE — extract every price mentioned on every page. For faqs, capture EVERY FAQ from the website including both the question and answer. If no pricing is on the site, return an empty array — do NOT make up prices.',
          },
          { role: 'user', content: source },
        ],
      }),
    });

    const completion = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`AI profile failed [${response.status}]`);

    const content = completion?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('AI profile response was empty');

    const parsed = parseJsonContent(content);

    return {
      businessName: cleanText(parsed.businessName) || fallbackName,
      detectedNiche: mapDetectedNiche(parsed.detectedNiche, fallbackNiche),
      summary: cleanText(parsed.summary) || fallbackSummary,
      serviceArea: cleanText(parsed.serviceArea),
      serviceHighlights: Array.isArray(parsed.serviceHighlights) ? unique(parsed.serviceHighlights.map((s: string) => cleanText(s))).slice(0, 10) : [],
      trustSignals: Array.isArray(parsed.trustSignals) ? unique(parsed.trustSignals.map((s: string) => cleanText(s))).slice(0, 6) : [],
      faqs: Array.isArray(parsed.faqs) ? unique(parsed.faqs.map((s: string) => cleanText(s))).slice(0, 6) : [],
      toneKeywords: Array.isArray(parsed.toneKeywords) ? unique(parsed.toneKeywords.map((s: string) => cleanText(s))).slice(0, 5) : ['friendly', 'helpful', 'clear'],
      audience: cleanText(parsed.audience),
      callGoals: Array.isArray(parsed.callGoals) ? unique(parsed.callGoals.map((s: string) => cleanText(s))).slice(0, 4) : ['Answer questions clearly', 'Guide the caller to the next step'],
      pricing: Array.isArray(parsed.pricing) ? unique(parsed.pricing.map((s: string) => cleanText(s))).slice(0, 12) : [],
      competitors: Array.isArray(parsed.competitors) ? unique(parsed.competitors.map((s: string) => cleanText(s))).slice(0, 3) : [],
      reviews: [] as string[],
    };
  } catch (error) {
    console.warn('AI business profile failed, using fallback:', error);
    return {
      businessName: fallbackName,
      detectedNiche: fallbackNiche,
      summary: fallbackSummary,
      serviceArea: '',
      serviceHighlights: [],
      trustSignals: [],
      faqs: [],
      toneKeywords: ['friendly', 'helpful', 'clear'],
      audience: '',
      callGoals: ['Answer questions clearly', 'Guide the caller to the next step'],
      pricing: [],
      competitors: [],
      reviews: [],
    };
  }
}

const NICHE_FALLBACK_KNOWLEDGE: Record<AllowedNiche, { services: string[]; trust: string[]; faqs: string[] }> = {
  realtors: {
    services: ['Buyer and seller representation', 'Listing strategy and market pricing', 'Showings and offer coordination'],
    trust: ['Fast response to inbound leads', 'Neighborhood and market expertise', 'Transparent communication from first contact to closing'],
    faqs: ['How quickly can I book a showing?', 'Can you help me price my home?', 'What neighborhoods fit my budget?'],
  },
  medspa: {
    services: ['Consultations and treatment planning', 'Injectables and skincare programs', 'Follow-up care guidance'],
    trust: ['Licensed, experienced providers', 'Comfort-first appointment experience', 'Clear aftercare and results expectations'],
    faqs: ['Which treatment is best for my goals?', 'How long is recovery?', 'Do you offer consultations?'],
  },
  autodetail: {
    services: ['Interior and exterior detailing', 'Paint correction and ceramic coating', 'Protection packages and maintenance plans'],
    trust: ['Consistent quality and turnaround', 'Clear package recommendations', 'Protection-focused service approach'],
    faqs: ['What package do you recommend?', 'How long does service take?', 'Do you offer ceramic coating?'],
  },
  veterinary: {
    services: ['Wellness and preventive care', 'Vaccinations and diagnostics', 'Urgent pet concerns triage'],
    trust: ['Compassionate pet-first communication', 'Clear care plans and follow-up', 'Responsive scheduling support'],
    faqs: ['Do you accept new patients?', 'What should I do for urgent symptoms?', 'How do I schedule a visit?'],
  },
  marine: {
    services: ['Routine boat maintenance', 'Engine diagnostics and repair', 'Seasonal prep and service scheduling'],
    trust: ['Marine-specific technical expertise', 'Reliable turnaround windows', 'Clear recommendations and next steps'],
    faqs: ['Can you service my engine type?', 'Do you offer seasonal packages?', 'How soon can I get on the schedule?'],
  },
  general: {
    services: ['Consultation and needs assessment', 'Service recommendations by goal', 'Fast support and next-step guidance'],
    trust: ['Prompt customer communication', 'Clear pricing and process expectations', 'Professional service delivery'],
    faqs: ['What services do you offer?', 'How quickly can I get started?', 'What is your process?'],
  },
};

const buildStructuredKnowledge = ({
  websiteUrl,
  profile,
  homepageSummary,
  pageSummaries,
  webResearchContent,
  voiceSourceText,
  voiceHeadlineText,
}: {
  websiteUrl: string;
  profile: Awaited<ReturnType<typeof analyzeBusinessProfile>>;
  homepageSummary: string;
  pageSummaries: string[];
  webResearchContent?: string;
  /** The raw scraped copy of the business's own pages, when the
   *  caller has it: the voice-identity extraction reads the
   *  business's own stated line, self-descriptions, signature
   *  phrases and customer terms from it (evidence only — nothing
   *  is generated). Absent → no VOICE IDENTITY section is stored;
   *  session composition still extracts at mint time. */
  voiceSourceText?: string;
  /** The homepage's own raw copy, when the caller has it
   *  separately: the stated line is read from the front door only,
   *  never from a sub-page's title. */
  voiceHeadlineText?: string;
}) => {
  const nicheFallback = NICHE_FALLBACK_KNOWLEDGE[profile.detectedNiche] || NICHE_FALLBACK_KNOWLEDGE.general;
  const services = profile.serviceHighlights.length > 0 ? profile.serviceHighlights : nicheFallback.services;
  const trust = profile.trustSignals.length > 0 ? profile.trustSignals : nicheFallback.trust;
  const faqs = profile.faqs.length > 0 ? profile.faqs : nicheFallback.faqs;
  // PER-BUSINESS VOICE IDENTITY (2026-11-27): the business's own
  // voice, lifted verbatim from its own copy, stored as its own
  // structured section so the KB distiller carries it verbatim and
  // session composition can parse it back. '' when the site states
  // nothing usable — an honest scan stores nothing.
  const voiceIdentityBlock = voiceSourceText
    ? formatVoiceIdentitySection(extractVoiceIdentityFromCopy(voiceSourceText, profile.businessName, profile.toneKeywords, voiceHeadlineText))
    : '';

  const sections = [
    `BUSINESS NAME: ${profile.businessName}`,
    `DETECTED NICHE: ${profile.detectedNiche}`,
    profile.serviceArea ? `SERVICE AREA: ${profile.serviceArea}` : '',
    `SUMMARY: ${profile.summary}`,
    homepageSummary ? `HOMEPAGE SUMMARY: ${homepageSummary}` : '',
    profile.audience ? `TARGET AUDIENCE: ${profile.audience}` : '',
    `WEBSITE: ${websiteUrl}`,
    '',
    '=== SERVICES OFFERED ===',
    ...services.map((item) => `- ${item}`),
    '',
    profile.pricing.length > 0 ? '=== PRICING INFO ===' : '',
    ...profile.pricing.map((item) => `- ${item}`),
    '',
    '=== TRUST SIGNALS & DIFFERENTIATORS ===',
    ...trust.map((item) => `- ${item}`),
    '',
    '=== FREQUENTLY ASKED QUESTIONS ===',
    ...faqs.map((item) => `Q: ${item}`),
    '',
    '=== CALL GOALS ===',
    ...profile.callGoals.map((item) => `- ${item}`),
    '',
    '=== TONE ===',
    ...profile.toneKeywords.map((item) => `- ${item}`),
    '',
    ...(voiceIdentityBlock ? [voiceIdentityBlock, ''] : []),
    profile.competitors.length > 0 ? '=== KNOWN COMPETITORS ===' : '',
    ...profile.competitors.map((item) => `- ${item}`),
    '',
    profile.reviews.length > 0 ? '=== CUSTOMER REVIEWS & REPUTATION ===' : '',
    ...profile.reviews.map((item) => `- ${item}`),
    '',
    ...pageSummaries.map((item) => `- Detail: ${item}`),
    '',
    webResearchContent ? `\n=== INDUSTRY & COMPETITOR RESEARCH ===\n${webResearchContent}` : '',
  ];

  return sections.filter(Boolean).join('\n');
};

// Background enrichment — runs via EdgeRuntime.waitUntil() after the main response
async function backgroundEnrich(
  leadId: string,
  supabaseUrl: string,
  supabaseServiceKey: string,
  firecrawlKey: string,
  googleApiKey: string | undefined,
  profile: Awaited<ReturnType<typeof analyzeBusinessProfile>>,
  initialNiche: string | undefined,
  existingContent: string,
  homepageSummary: string,
  pageSummaries: string[],
  formattedUrl: string,
  contentGuardSignals: ContentOverwriteSignals,
) {
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const bizName = profile.businessName;
    const area = profile.serviceArea || '';
    const nicheLabel = profile.detectedNiche === 'general' ? (initialNiche || 'business') : profile.detectedNiche;

    const searchQueries: string[] = [];
    if (profile.serviceHighlights.length < 4) {
      searchQueries.push(`complete list of services ${nicheLabel} company offers typical pricing`);
    }
    if (area) {
      searchQueries.push(`best ${nicheLabel} companies in ${area} competitors reviews`);
    }
    searchQueries.push(`${bizName} reviews ratings ${area}`.trim());
    if (profile.pricing.length === 0) {
      searchQueries.push(`${nicheLabel} services average pricing cost ${area || 'USA'} 2024 2025`);
    }

    console.log('Background enrichment: starting web research');
    const researchResults = await webResearch(firecrawlKey, searchQueries);
    const webResearchContent = researchResults.length > 0 ? truncate(researchResults.join('\n\n---\n\n'), 12000) : '';
    console.log('Background enrichment: gathered', researchResults.length, 'snippets');

    // AI enrichment pass
    if (webResearchContent && googleApiKey) {
      try {
        const enrichResponse = await fetch(GOOGLE_AI_BASE, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${googleApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: TEXT_MODEL,
            temperature: 0.2,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: 'You are enriching a business profile with web research. Return strict JSON with: additionalServices (array of up to 8 services this type of business typically offers that are NOT already in the existing list), typicalPricing (array of up to 6 "service: $range" strings), competitorNames (array of up to 5 competitor business names in the area), reviewHighlights (array of up to 4 short reputation/review summary strings), industryFaqs (array of up to 5 common questions customers ask). Only include factual info from the research.',
              },
              {
                role: 'user',
                content: `Business: ${bizName}\nNiche: ${nicheLabel}\nArea: ${area}\nExisting services: ${profile.serviceHighlights.join(', ')}\n\nWeb research:\n${truncate(webResearchContent, 10000)}`,
              },
            ],
          }),
        });

        const enrichCompletion = await enrichResponse.json().catch(() => null);
        if (enrichResponse.ok) {
          const enrichContent = enrichCompletion?.choices?.[0]?.message?.content;
          if (typeof enrichContent === 'string') {
            const enriched = parseJsonContent(enrichContent);

            if (Array.isArray(enriched.additionalServices)) {
              profile.serviceHighlights = unique([...profile.serviceHighlights, ...enriched.additionalServices.map((s: string) => cleanText(s))]).slice(0, 12);
            }
            if (Array.isArray(enriched.typicalPricing) && profile.pricing.length === 0) {
              profile.pricing = enriched.typicalPricing.map((s: string) => cleanText(s)).filter(Boolean).slice(0, 6);
            }
            if (Array.isArray(enriched.competitorNames)) {
              profile.competitors = unique([...profile.competitors, ...enriched.competitorNames.map((s: string) => cleanText(s))]).slice(0, 5);
            }
            if (Array.isArray(enriched.reviewHighlights)) {
              profile.reviews = enriched.reviewHighlights.map((s: string) => cleanText(s)).filter(Boolean).slice(0, 4);
            }
            if (Array.isArray(enriched.industryFaqs)) {
              profile.faqs = unique([...profile.faqs, ...enriched.industryFaqs.map((s: string) => cleanText(s))]).slice(0, 8);
            }

            console.log('Background enrichment: profile enriched with AI');
          }
        }
      } catch (enrichErr) {
        console.warn('Background enrichment: AI enrichment failed:', enrichErr);
      }
    }

    // Rebuild knowledge with enriched profile
    const enrichedKnowledge = buildStructuredKnowledge({
      websiteUrl: formattedUrl,
      profile,
      homepageSummary,
      pageSummaries,
      webResearchContent,
      voiceSourceText: existingContent,
    });

    const fullContent = truncate(
      [existingContent || '', `\n\n=== GENERATED RESEARCH SUMMARY (verify against original sources) ===\n${enrichedKnowledge}`].join(''),
      160000,
    );

    // CONTENT-OVERWRITE GUARD (2026-11-14): this write is the one
    // that destroyed the Martinez lead's rich scrape — when the
    // scan starved, existingContent is empty and fullContent is
    // research-only, so landing it would replace substantial
    // stored knowledge with confabulated research. Read the row's
    // current content and keep it when the guard fires; the
    // scan_status transition to 'enriched' still happens exactly
    // as before, only the website_content field is held back.
    const { data: storedRow, error: storedRowError } = await supabase
      .from('leads')
      .select('website_content')
      .eq('id', leadId)
      .maybeSingle();
    if (storedRowError) {
      console.warn('Background enrichment: could not read stored website_content for the overwrite guard:', storedRowError.message);
    }
    const storedContent = storedRow?.website_content ?? null;

    if (shouldKeepStoredContent(storedContent, fullContent, contentGuardSignals)) {
      console.log(`[ContentGuard] kept stored content (${storedContent!.length} chars) over starved scan (${fullContent.length} chars) for lead ${leadId}`);
      await supabase.from('leads').update({
        scan_status: 'enriched',
      }).eq('id', leadId);
    } else {
      await supabase.from('leads').update({
        website_content: fullContent,
        scan_status: 'enriched',
      }).eq('id', leadId);
    }

    console.log('Background enrichment: completed for lead', leadId);
  } catch (err) {
    console.error('Background enrichment failed:', err);
    // Non-fatal — the basic scan data is already saved
  }
}

const HARD_DEADLINE_MS = 130_000; // Return before the 150s idle timeout

/** Runtime wiring for capScreenshotBytesWith (tests inject their own). */
const capScreenshotBytes = (buffer: ArrayBuffer, apiKey?: string | null) =>
  capScreenshotBytesWith(buffer, apiKey ?? Deno.env.get('BROWSERLESS_API_KEY') ?? null);

/**
 * Pinned demo-example leads (one-click examples on /agents/realtors
 * and the B2B example grids). A pinned lead's stored website_url must
 * remain the pinned map's value (the business's canonical domain):
 * the demo loader keys the pinned reveal off the leadId + that
 * stored URL, and gemini-session's example-pack lookup matches the
 * stored URL's canonical host — drifting the stored URL breaks the
 * presenter/listings stamps. So a rescan of a pinned lead refreshes
 * its CONTENT in place but never rewrites website_url: a scan can be
 * invoked with a non-map URL (e.g. a rescan started from a vanity-
 * domain entry link, martinezrealtorsfl.com instead of
 * michaelmartinezrealtor.com) and must not drag the row's URL along
 * with it. For these leads the stored URL is preserved; the scan
 * still crawls the URL it was invoked with, so content stays current.
 */
const PINNED_EXAMPLE_LEAD_IDS = new Set<string>([
  ...REALTOR_EXAMPLE_PINNED_LEADS.map((entry) => entry.leadId),
  ...B2B_EXAMPLE_PINNED_LEADS.map((entry) => entry.leadId),
]);

export const isPinnedExampleLeadId = (leadId: string) => PINNED_EXAMPLE_LEAD_IDS.has(leadId);

/** website_url write for a scan save: pinned example leads keep their stored URL. */
const websiteUrlWriteFor = (isPinnedExampleLead: boolean, formattedUrl: string) =>
  isPinnedExampleLead ? {} : { website_url: formattedUrl };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  let leadId = '';
  let supabase: ReturnType<typeof createClient> | null = null;
  const startTime = Date.now();
  const isOverBudget = () => Date.now() - startTime > HARD_DEADLINE_MS;

  try {
    const {
      leadId: incomingLeadId,
      websiteUrl,
      businessName,
      secondaryUrl,
      secondaryUrls,
      uploadedFiles,
      initialNiche,
      crawlDepth: rawCrawlDepth,
    } = await req.json();
    const crawlDepth = Number(rawCrawlDepth) === 2 ? 2 : 1;
    const extraUrls: string[] = unique(
      [secondaryUrl, ...(Array.isArray(secondaryUrls) ? secondaryUrls : [])]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v) => normalizeUrl(v.trim())),
    ).slice(0, 3);
    leadId = incomingLeadId;
    if (!leadId || !websiteUrl) {
      return new Response(
        JSON.stringify({ success: false, error: 'leadId and websiteUrl are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }
    // Pinned example lead: this scan refreshes content in place but
    // must preserve the row's stored website_url (see
    // PINNED_EXAMPLE_LEAD_IDS above).
    const isPinnedExampleLead = isPinnedExampleLeadId(leadId);

    const firecrawlKey = Deno.env.get('FIRECRAWL_API_KEY');
    if (!firecrawlKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'Firecrawl not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const browserlessKey = Deno.env.get('BROWSERLESS_API_KEY');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const googleApiKey = Deno.env.get('GOOGLE_API_KEY');

    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'Backend configuration is incomplete' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    supabase = createClient(supabaseUrl, supabaseServiceKey);
    await supabase.from('leads').update({ scan_status: 'scanning' }).eq('id', leadId);

    const formattedUrl = toTargetUrl(websiteUrl);
    const scanDeepLink = isDeepLink(websiteUrl);
    console.log('Scanning website page:', formattedUrl, '(original:', websiteUrl, ', deepLink:', scanDeepLink, ')');

    // === PHASE 0: SCAN-CACHE FAST PATH ===
    // A site that already has a completed, substantial scan on file
    // must not re-run the whole capture pipeline (Firecrawl scrape +
    // three Browserless viewport captures + up-to-20-page crawl +
    // Gemini profile + research): the run takes one to several
    // minutes, can outlive the platform wall-clock limit (which
    // leaves the lead stuck in 'scanning' and the visitor staring at
    // the staged 88% progress asymptote forever), and — for heavily
    // client-rendered sites like our own aihiddenleads.com — can
    // return near-empty content even when it "succeeds" (verified
    // 2026-12-18: a fresh scan of aihiddenleads.com harvested ~0 real
    // content and 1 page, while the 2026-11-21 scan on file holds
    // 71K chars of real knowledge). Ron's direction the same day:
    // our own site "should already be scanned... ready to load and
    // go." So: when a prior lead for the SAME host + path carries a
    // completed/enriched scan with substantial stored knowledge from
    // the last 45 days, copy its scan outputs onto this lead and
    // finish immediately. Deliberate-refresh requests stay on the
    // full pipeline: pinned example leads (their rescans are the
    // weekly refresh), explicit depth-2 crawls, and any submission
    // carrying secondary URLs or uploaded files (those change what
    // the presenter must learn). A donor must match host AND path —
    // aihiddenleads.com/palmetto/ (Palmetto's knowledge) must never
    // answer for aihiddenleads.com/ itself.
    const SCAN_CACHE_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;
    const SCAN_CACHE_MIN_CONTENT_CHARS = 4000;
    const scanPathOf = (value: string) => {
      try {
        return new URL(normalizeUrl(value)).pathname.replace(/\/+$/, '') || '/';
      } catch {
        return '/';
      }
    };
    const canUseScanCache =
      !isPinnedExampleLead &&
      crawlDepth !== 2 &&
      extraUrls.length === 0 &&
      !(Array.isArray(uploadedFiles) && uploadedFiles.length > 0);
    if (canUseScanCache) {
      try {
        const targetHost = getHost(formattedUrl);
        const targetPath = scanPathOf(formattedUrl);
        const sinceIso = new Date(Date.now() - SCAN_CACHE_WINDOW_MS).toISOString();
        const { data: donorRows, error: donorError } = await supabase
          .from('leads')
          .select('id, business_name, niche, website_url, website_content, website_title, website_description, website_screenshot, screenshot_tablet, screenshot_mobile, brand_colors, brand_logo, brand_fonts, screenshot_provider, consent_banner_seen, consent_banner_dismissed, website_language')
          .neq('id', leadId)
          .ilike('website_url', `%${targetHost}%`)
          .in('scan_status', ['completed', 'enriched'])
          .gte('updated_at', sinceIso)
          .order('updated_at', { ascending: false })
          .limit(10);
        if (donorError) {
          console.warn('Scan-cache donor lookup failed, continuing with full scan:', donorError.message);
        } else if (donorRows) {
          const donor = donorRows.find((row: any) =>
            getHost(cleanText(row.website_url)) === targetHost &&
            scanPathOf(cleanText(row.website_url)) === targetPath &&
            typeof row.website_content === 'string' &&
            row.website_content.length >= SCAN_CACHE_MIN_CONTENT_CHARS
          );
          if (donor) {
            // The provenance/flag columns ride in the SAME update as
            // the terminal scan_status: the demo stops polling the
            // moment it sees a terminal status, so the consent flags
            // and language must already be on the row by then (the
            // full flow's flag-before-terminal-save contract, kept
            // atomically here). Folding them in is safe because the
            // donor SELECT above already proved the columns exist —
            // had they not, the lookup would have errored into the
            // full scan instead.
            const cacheUpdate = await supabase.from('leads').update({
              business_name: cleanText(businessName) || donor.business_name,
              niche: donor.niche || cleanText(initialNiche) || 'general',
              ...websiteUrlWriteFor(isPinnedExampleLead, formattedUrl),
              website_content: donor.website_content,
              website_title: donor.website_title,
              website_description: donor.website_description,
              website_screenshot: donor.website_screenshot,
              screenshot_tablet: donor.screenshot_tablet,
              screenshot_mobile: donor.screenshot_mobile,
              brand_colors: donor.brand_colors,
              brand_logo: donor.brand_logo,
              brand_fonts: donor.brand_fonts,
              screenshot_provider: donor.screenshot_provider,
              consent_banner_seen: donor.consent_banner_seen,
              consent_banner_dismissed: donor.consent_banner_dismissed,
              website_language: donor.website_language,
              scan_status: 'completed',
            }).eq('id', leadId);
            if (cacheUpdate.error) {
              console.warn('Scan-cache copy failed, continuing with full scan:', cacheUpdate.error.message);
            } else {
              console.log(`Scan-cache fast path: lead ${leadId} reused the scan from lead ${donor.id} (${donor.website_content.length} chars, ${targetHost}${targetPath})`);
              return new Response(
                JSON.stringify({
                  success: true,
                  data: {
                    title: donor.website_title,
                    description: donor.website_description,
                    colors: donor.brand_colors,
                    logo: donor.brand_logo,
                    screenshot: Boolean(donor.website_screenshot),
                    screenshotProvider: donor.screenshot_provider,
                    pagesScraped: 0,
                    detectedNiche: donor.niche,
                    cached: true,
                    cachedFromLeadId: donor.id,
                  },
                }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
              );
            }
          }
        }
      } catch (cacheErr) {
        console.warn('Scan-cache fast path error, continuing with full scan:', cacheErr);
      }
    }


    // === PHASE 1: Homepage scrape + Browserless screenshot (parallel) ===
    
    // Start Browserless multi-viewport screenshots in parallel with Firecrawl scrape
    const browserlessPromise = browserlessKey
      ? browserlessMultiScreenshot(formattedUrl, browserlessKey, leadId, supabaseUrl, supabaseServiceKey)
      : Promise.resolve({ desktop: null, tablet: null, mobile: null });

    // Consent-banner RECORDING probe (Publish #49 follow-up): runs in
    // parallel with the captures, off the critical path. The capture
    // pipeline is where banner detection belongs — the Browserless /
    // Firecrawl browsers reach pages that bot-wall the plain fetches
    // check-iframe-embed relies on (Martinez: probe verdict
    // "unreachable", banner undetected, raw iframe shipped it). The
    // probe's dismissal evaluation witnesses whether a banner was
    // present; its flags are persisted just before the final save
    // (see below). Never rejects: failures resolve null = unrecorded.
    const consentProbePromise: Promise<ConsentBannerScanFlags | null> = browserlessKey
      ? probeConsentBannerViaBrowserless(formattedUrl, browserlessKey).catch(() => null)
      : Promise.resolve(null);

    // Firecrawl scrape — Browserless handles screenshots, so avoid extra screenshot work here.
    let homepageResponse: any = {};
    const firecrawlFormats = ['markdown', 'branding', 'links', 'summary'];

    try {
      homepageResponse = await firecrawlRequest('/scrape', firecrawlKey, {
        url: formattedUrl,
        formats: firecrawlFormats,
        onlyMainContent: false,
        waitFor: 3000,
        timeout: 15000,
      }, 0);
    } catch (screenshotErr) {
      console.warn('Scrape failed, retrying simplified:', screenshotErr);
      try {
        homepageResponse = await firecrawlRequest('/scrape', firecrawlKey, {
          url: formattedUrl,
          formats: ['markdown', 'links', 'summary'],
          onlyMainContent: true,
          waitFor: 2000,
          timeout: 12000,
        }, 0);
      } catch (finalScrapeErr) {
        console.warn('Simplified scrape also failed, continuing with Browserless-first fallback:', finalScrapeErr);
        homepageResponse = {};
      }
    }

    const homepage = unwrapFirecrawlPayload(homepageResponse);
    let homepageMarkdown = cleanText(homepage.markdown);
    let homepageSummary = cleanText(homepage.summary);
    const branding = homepage.branding || {};
    let metadata = homepage.metadata || {};

    // === BROWSERLESS CONTENT FALLBACK ===
    // If Firecrawl returned empty/blocked content, try reading via headless Chrome
    const isContentBlocked = homepageMarkdown.length < 100;
    if (isContentBlocked && browserlessKey) {
      console.log('[Fallback] Firecrawl content appears blocked (length:', homepageMarkdown.length, '), trying Browserless...');
      const browserlessContent = await browserlessReadContent(formattedUrl, browserlessKey);
      if (browserlessContent && browserlessContent.markdown.length > homepageMarkdown.length) {
        console.log('[Fallback] Browserless content succeeded, length:', browserlessContent.markdown.length);
        homepageMarkdown = browserlessContent.markdown;
        if (!homepageSummary && browserlessContent.description) {
          homepageSummary = browserlessContent.description;
        }
        if (!metadata.title && browserlessContent.title) {
          metadata = { ...metadata, title: browserlessContent.title };
        }
        if (!metadata.description && browserlessContent.description) {
          metadata = { ...metadata, description: browserlessContent.description };
        }
      } else {
        console.warn('[Fallback] Browserless content also failed or returned less content');
      }
    }

    // Await Browserless multi-viewport screenshots and recover with Firecrawl fallback if needed.
    // BOUNDED WAIT (2026-12-18): the captures run in parallel with the
    // scrape above, but a hung Browserless session (networkidle2 on a
    // page with persistent connections can burn its full 45s goto
    // timeout per viewport, and a queued provider can stall far
    // longer) must not hold the whole function hostage: past this cap
    // the scan continues without the pending captures and the
    // Firecrawl screenshot fallback below covers the preview. The
    // underlying captures may still land in storage afterwards —
    // harmless, the row simply keeps the fallback's URL.
    const BROWSERLESS_WAIT_CAP_MS = 55_000;
    const browserlessResults = await Promise.race([
      browserlessPromise,
      sleep(BROWSERLESS_WAIT_CAP_MS).then(() => {
        console.warn('[Browserless] Screenshot wait cap reached; continuing without pending captures');
        return { desktop: null, tablet: null, mobile: null };
      }),
    ]);
    const browserlessScreenshotResult = browserlessResults.desktop;
    const firecrawlFallback = !browserlessScreenshotResult
      ? await scrapeScreenshotFallback(formattedUrl, firecrawlKey)
      : null;
    let firecrawlScreenshotResult = firecrawlFallback?.screenshotUrl ?? null;

    // Re-host the Firecrawl screenshot into our own public bucket before it
    // is stored on the lead — the signed Firecrawl URL expires and would
    // leave the demo with a dead screenshot. Browserless screenshots are
    // already uploaded to storage above, so only the Firecrawl URL needs
    // this. On any re-host failure the original URL is kept.
    if (firecrawlScreenshotResult) {
      firecrawlScreenshotResult = await rehostScreenshotUrl(
        firecrawlScreenshotResult,
        leadId,
        supabaseUrl,
        supabaseServiceKey,
        'desktop',
        browserlessKey,
      );
    }

    // Use Browserless screenshot (higher quality), fall back to Firecrawl, then a generated preview image.
    const finalScreenshot = browserlessScreenshotResult || firecrawlScreenshotResult || null;

    const previewTitle = cleanText(metadata.title) || cleanText(businessName) || getHost(formattedUrl);
    const previewDescription = cleanText(metadata.description) || homepageSummary || null;
    const previewScreenshot = finalScreenshot || buildGeneratedFallbackScreenshot({
      businessName: previewTitle,
      websiteUrl: formattedUrl,
      description: previewDescription,
      niche: initialNiche,
    });
    const screenshotProvider = browserlessScreenshotResult ? 'browserless' : (firecrawlScreenshotResult ? 'firecrawl' : 'generated');
    console.log('Screenshot provider used:', screenshotProvider, '| tablet:', !!browserlessResults.tablet, '| mobile:', !!browserlessResults.mobile);

    // SCREENSHOT BANNER GUARD (Publish #63, 2026-11-15; see
    // _shared/screenshot-banner-guard.ts): a stored screenshot may
    // only be replaced by a capture taken AFTER a successful banner
    // dismissal. This scan's consent witness is settled HERE —
    // before the first screenshot write below — so the preview save
    // and the final save share one verdict: when the witness saw a
    // banner this scan did not dismiss, this scan's captures are
    // presumed to carry it, and the previously stored screenshots
    // are kept (the content-overwrite guard's keep-stored
    // philosophy, applied to screenshots). The 2026-11-15 Martinez
    // re-scan stored a banner-carrying screenshot over the clean
    // one precisely because nothing connected the witness to the
    // write. The probe promise never rejects; a null witness means
    // unrecorded, and every write proceeds exactly as before.
    const witnessedConsentFlags = (await Promise.race([
      consentProbePromise,
      // BOUNDED WAIT (2026-12-18): the probe is a witness, never a
      // gate — if it has not answered in 20s it counts as unrecorded
      // (null) instead of holding the scan's first save hostage.
      sleep(20_000).then(() => null),
    ])) ??
      consentScanFlagsFromEvidence(firecrawlFallback?.consentEvidence);
    const { data: storedScreenshotRow } = await supabase
      .from('leads')
      .select('website_screenshot, screenshot_tablet, screenshot_mobile')
      .eq('id', leadId)
      .maybeSingle();
    const storedScreenshots = {
      desktop: storedScreenshotRow?.website_screenshot ?? null,
      tablet: storedScreenshotRow?.screenshot_tablet ?? null,
      mobile: storedScreenshotRow?.screenshot_mobile ?? null,
    };
    const keepStoredScreenshots = shouldKeepStoredScreenshot({
      storedScreenshot: storedScreenshots.desktop,
      nextProvider: screenshotProvider,
      bannerSeen: witnessedConsentFlags?.seen,
      bannerDismissed: witnessedConsentFlags?.dismissed,
    });
    if (keepStoredScreenshots) {
      console.log(`[ScreenshotGuard] kept stored screenshots over a banner-carrying capture (banner seen, not dismissed) for lead ${leadId}`);
    }
    const guardedPreviewScreenshot = guardedScreenshotValue(storedScreenshots.desktop, previewScreenshot, keepStoredScreenshots);
    const guardedPreviewTablet = guardedScreenshotValue(storedScreenshots.tablet, browserlessResults.tablet || null, keepStoredScreenshots);
    const guardedPreviewMobile = guardedScreenshotValue(storedScreenshots.mobile, browserlessResults.mobile || null, keepStoredScreenshots);

    const previewUpdate = await supabase.from('leads').update({
      ...websiteUrlWriteFor(isPinnedExampleLead, formattedUrl),
      website_screenshot: guardedPreviewScreenshot,
      screenshot_tablet: guardedPreviewTablet,
      screenshot_mobile: guardedPreviewMobile,
      brand_colors: branding.colors || null,
      brand_logo: branding.images?.logo || branding.logo || null,
      brand_fonts: branding.fonts || branding.typography || null,
      website_title: previewTitle || null,
      website_description: previewDescription,
      scan_status: 'scanning',
    }).eq('id', leadId);

    if (previewUpdate.error) {
      console.warn('Could not save preview data early:', previewUpdate.error);
    }

    // Best-effort screenshot provenance, in its OWN update on purpose: the
    // screenshot_provider column lands via migration
    // 20261113170000_leads_screenshot_provider, which may not be applied
    // yet — a missing column must never break the scan, it just logs.
    // (Before this column, a generated placeholder was indistinguishable
    // from a real capture in the row itself.)
    // Skipped when the banner guard kept the stored screenshots:
    // their provenance is the earlier scan's provider, not this one's.
    if (!keepStoredScreenshots) {
      const providerPreviewWrite = await supabase.from('leads').update({
        screenshot_provider: screenshotProvider,
      }).eq('id', leadId);
      if (providerPreviewWrite.error) {
        console.warn('Could not save screenshot provider (column may not be applied yet):', providerPreviewWrite.error.message);
      }
    }

    // Best-effort DETECTED SITE LANGUAGE (Publish #66), in its OWN update
    // for the same reason as screenshot_provider above: the
    // website_language column lands via migration
    // 20261115120000_leads_website_language, which may not be applied yet —
    // a missing column must never break the scan, it just logs. Detected
    // from the homepage copy the scan already holds; the fuller all-pages
    // verdict is written again before the final save below and may refine
    // this one. A null verdict writes nothing (no stamp = English default).
    const earlyDetectedLanguage = detectContentLanguage(
      [previewTitle || '', previewDescription || '', homepageMarkdown].join('\n'),
    );
    if (earlyDetectedLanguage) {
      const languagePreviewWrite = await supabase.from('leads').update({
        website_language: earlyDetectedLanguage,
      }).eq('id', leadId);
      if (languagePreviewWrite.error) {
        console.warn('Could not save detected website language (column may not be applied yet):', languagePreviewWrite.error.message);
      }
    }

    // === PHASE 2: Sub-pages (skip if running out of time) ===
    // Learn directly linked menu/product pages; depth 2 adds links discovered on those pages.
    let successfulPages: { url: string; title: string; summary: string; markdown: string }[] = [];
    const shouldCrawlChildren = true;
    if (!isOverBudget() && shouldCrawlChildren) {
      const linkPool = new Set<string>();
      if (Array.isArray(homepage.links)) {
        homepage.links.forEach((link: string) => linkPool.add(cleanText(link)));
      }

      if (!isOverBudget() && linkPool.size === 0) {
        try {
          const mapResponse = await firecrawlRequest('/map', firecrawlKey, {
            url: formattedUrl,
            limit: crawlDepth >= 2 ? 60 : 30,
            includeSubdomains: false,
          }, 0);
          const links = Array.isArray(mapResponse.links) ? mapResponse.links : [];
          links.forEach((link: string) => linkPool.add(cleanText(link)));
        } catch (mapError) {
          console.warn('Map failed, using homepage links:', mapError);
        }
      }

      const pool = Array.from(linkPool);
      const candidateLinks = learningLinks(pool, formattedUrl, 20);
      console.log('Relevant links selected:', candidateLinks.length, 'depth:', crawlDepth, 'deepLink:', scanDeepLink);


      if (!isOverBudget()) {
        const pageResults = [];
        for (let i=0;i<candidateLinks.length && !isOverBudget();i+=5) {
          pageResults.push(...await Promise.allSettled(candidateLinks.slice(i,i+5).map((link) => scrapeMarkdownPage(link, firecrawlKey))));
        }
        successfulPages = pageResults
          .filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof scrapeMarkdownPage>>> => r.status === 'fulfilled')
          .map((r) => r.value)
          .filter((page) => page.markdown || page.summary);
        if (crawlDepth === 2 && !isOverBudget()) {
          const nestedLinks = successfulPages.flatMap(page => Array.from(page.markdown.matchAll(/\]\(([^\s)]+)\)/g),m=>{try{return new URL(m[1],page.url).toString()}catch{return ''}}));
          const visited = new Set([formattedUrl,...candidateLinks]);
          const secondLevel = learningLinks(nestedLinks,formattedUrl,60).filter(link=>!visited.has(link)).slice(0,20);
          for(let i=0;i<secondLevel.length && !isOverBudget();i+=5) {
            const results=await Promise.allSettled(secondLevel.slice(i,i+5).map(link=>scrapeMarkdownPage(link,firecrawlKey)));
            results.forEach(r=>{if(r.status==='fulfilled' && (r.value.markdown || r.value.summary)) successfulPages.push(r.value)});
          }
        }
      }
    } else {
      console.warn('Skipping sub-page scraping: time budget exceeded');
    }

    // Extra / secondary URLs (skip if over budget)
    let secondaryContent = '';
    if (!isOverBudget() && extraUrls.length > 0) {
      const extraResults = await Promise.allSettled(extraUrls.map((u) => scrapeMarkdownPage(u, firecrawlKey)));
      const extraPages = extraResults
        .filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof scrapeMarkdownPage>>> => r.status === 'fulfilled')
        .map((r) => r.value)
        .filter((p) => p.markdown || p.summary);

      // At depth 2, also learn the key sub-pages of each extra URL
      if (crawlDepth >= 2 && !isOverBudget()) {
        for (const extra of extraUrls) {
          if (isOverBudget()) break;
          try {
            const mapResponse = await firecrawlRequest('/map', firecrawlKey, { url: extra, limit: 30, includeSubdomains: false }, 0);
            const links = Array.isArray(mapResponse.links) ? mapResponse.links.map(cleanText) : [];
            const children = isDeepLink(extra)
              ? pickDeepLinkChildren(links, extra, 3)
              : pickRelevantLinks(links, extra).slice(0, 3);
            const childResults = await Promise.allSettled(children.map((link) => scrapeMarkdownPage(link, firecrawlKey)));
            childResults.forEach((r) => {
              if (r.status === 'fulfilled' && (r.value.markdown || r.value.summary)) extraPages.push(r.value);
            });
          } catch (e) {
            console.warn('Extra URL sub-crawl error:', e);
          }
        }
      }

      secondaryContent = extraPages
        .map((p) => [p.url ? `### ${p.url}` : '', p.title ? `## ${p.title}` : '', p.markdown].filter(Boolean).join('\n'))
        .join('\n\n')
        .slice(0, 30000);
    }

    // Uploaded files
    let filesContent = '';
    if (Array.isArray(uploadedFiles) && uploadedFiles.length > 0) {
      for (const filePath of uploadedFiles) {
        try {
          const { data: fileData, error: fileErr } = await supabase.storage.from('lead-uploads').download(filePath);
          if (fileErr || !fileData) continue;
          const ext = filePath.split('.').pop()?.toLowerCase();
          if (ext === 'txt' || ext === 'md' || ext === 'csv') {
            const text = await fileData.text();
            filesContent += `\n--- Uploaded file: ${filePath} ---\n${truncate(text, 8000)}\n`;
          } else if (ext === 'pdf') {
            // Firecrawl can parse PDFs from a URL — hand it a short-lived signed link
            let extracted = '';
            try {
              const { data: signed } = await supabase.storage.from('lead-uploads').createSignedUrl(filePath, 600);
              if (signed?.signedUrl) {
                const parsed = await scrapeMarkdownPage(signed.signedUrl, firecrawlKey);
                extracted = parsed.markdown || parsed.summary || '';
              }
            } catch (pdfErr) {
              console.warn('PDF parse error:', pdfErr);
            }
            filesContent += extracted
              ? `\n--- Uploaded PDF: ${filePath} ---\n${truncate(extracted, 12000)}\n`
              : `\n--- Uploaded PDF: ${filePath} (could not be parsed) ---\n`;
          } else {
            filesContent += `\n--- Uploaded file: ${filePath} (document provided) ---\n`;
          }
        } catch (e) {
          console.warn('File read error:', e);
        }
      }
    }

    const combinedPageContent = successfulPages
      .map((page) => [`SOURCE URL: ${page.url}`,page.title ? `## ${page.title}` : '', page.markdown.slice(0,Math.floor(100000/Math.max(successfulPages.length,1)))].filter(Boolean).join('\n'))
      .join('\n\n')
      .slice(0, 100000);

    // === PHASE 3: AI profile analysis ===
    const profile = await analyzeBusinessProfile({
      googleApiKey,
      websiteUrl: formattedUrl,
      providedBusinessName: cleanText(businessName),
      initialNiche,
      title: cleanText(metadata.title),
      description: cleanText(metadata.description),
      homepageMarkdown,
      combinedContent: [homepageMarkdown, combinedPageContent, secondaryContent, filesContent].filter(Boolean).join('\n\n'),
    });

    // PINNED SERVICE AREA (Martinez pins fix, 2026-11-14): for a
    // pinned example lead with a recorded serviceArea, the pin
    // replaces the model's free-text answer HERE — the single choke
    // point every downstream write reads (the initial knowledge, the
    // background enrichment's research queries and its rebuilt
    // knowledge, the fallback screenshot). Without this, each scan
    // re-derives the area from whatever content survived that day
    // and a starved scrape confabulates a same-named business's
    // city. Non-pinned leads and pins without a recorded area keep
    // the model's answer untouched.
    if (isPinnedExampleLead) {
      const pinnedServiceArea = REALTOR_EXAMPLE_PINNED_LEADS
        .find((entry) => entry.leadId === leadId)?.serviceArea;
      if (pinnedServiceArea) profile.serviceArea = pinnedServiceArea;
    }

    // Build initial knowledge (without web research)
    const initialKnowledge = buildStructuredKnowledge({
      websiteUrl: formattedUrl,
      profile,
      homepageSummary,
      pageSummaries: successfulPages.map((p) => p.summary).filter(Boolean).slice(0, 6),
      voiceSourceText: [homepageMarkdown, combinedPageContent, secondaryContent].filter(Boolean).join('\n\n'),
      voiceHeadlineText: homepageMarkdown,
    });

    const additionalContent = [
      homepageMarkdown ? `\n\n=== HOMEPAGE CONTENT ===\n${homepageMarkdown}` : '',
      combinedPageContent ? `\n\n=== ADDITIONAL WEBSITE CONTENT ===\n${combinedPageContent}` : '',
      secondaryContent ? `\n\n=== SECONDARY WEBSITE ===\n${secondaryContent}` : '',
      filesContent ? `\n\n=== UPLOADED DOCUMENTS ===\n${filesContent}` : '',
    ].join('');

    const initialContent = truncate([`LEARNING COVERAGE: depth ${crawlDepth}; ${successfulPages.length+1} primary website pages read; bounded by time and page limits, not the entire website.\n`, additionalContent, '\n\n=== GENERATED BUSINESS SUMMARY ===\n', initialKnowledge].join(''), 160000);

    const title = cleanText(metadata.title) || profile.businessName || getHost(formattedUrl);
    const description = cleanText(metadata.description) || profile.summary;
    const storedScreenshot = finalScreenshot || buildGeneratedFallbackScreenshot({
      businessName: title,
      websiteUrl: formattedUrl,
      description,
      niche: profile.detectedNiche,
      serviceArea: profile.serviceArea,
      highlights: profile.serviceHighlights,
    });

    // Extract phone and email from all scraped content
    const allTextForExtraction = [homepageMarkdown, combinedPageContent, secondaryContent, filesContent].join('\n');
    const extractedPhones = extractPhones(allTextForExtraction);
    const extractedEmails = extractEmails(allTextForExtraction);
    const primaryPhone = extractedPhones[0] || null;
    const primaryEmail = extractedEmails[0] || null;

    const { data: existingLead, error: existingLeadError } = await supabase
      .from('leads')
      .select('phone, email, website_content')
      .eq('id', leadId)
      .maybeSingle();

    if (existingLeadError) {
      console.warn('Could not read existing lead contact details:', existingLeadError);
    }

    const existingLeadPhone = cleanText(existingLead?.phone);
    const existingLeadEmail = cleanText(existingLead?.email);
    // Stored knowledge BEFORE this scan's saves (the preview writes
    // above never touch website_content) — the overwrite guard below
    // compares against it. Null when the read failed or the lead has
    // no stored content yet; the guard treats both as "nothing to
    // protect" and the save proceeds exactly as before.
    const storedWebsiteContent = existingLead?.website_content ?? null;

    console.log('Extracted contact info — phones:', extractedPhones, 'emails:', extractedEmails);

    // Consent-banner flags (Publish #49 follow-up + witness repair):
    // the dedicated Browserless probe is the primary witness; the
    // Firecrawl fallback's read-back evidence covers scans where
    // Browserless could not probe but Firecrawl captured. Written in
    // their OWN best-effort update (the screenshot_provider pattern)
    // and deliberately BEFORE the final save below: that save flips
    // scan_status to a terminal value, which stops the demo's record
    // polling — the flag must already be on the row when the terminal
    // record is pulled, so a new visitor's same-visit scan routes the
    // covered live view the moment the scan completes. A missing
    // column (migration 20261114120000_leads_consent_banner_flags not
    // yet applied) only logs; the scan proceeds exactly as before.
    // STICKY-TRUE: a banner is a property of the SITE — once any scan
    // has recorded one, a later scan whose capture didn't render it
    // must not erase the record, so the write merges against the
    // row's current flags (read best-effort, same warn-only pattern).
    // (witnessedConsentFlags was settled before the preview save
    // above — the screenshot banner guard needed the same verdict.)
    let consentFlags = witnessedConsentFlags;
    if (consentFlags) {
      const existingConsent = await supabase.from('leads')
        .select('consent_banner_seen, consent_banner_dismissed')
        .eq('id', leadId)
        .maybeSingle();
      if (existingConsent.error) {
        console.warn('Could not read existing consent banner flags (columns may not be applied yet):', existingConsent.error.message);
      } else if (existingConsent.data) {
        consentFlags = mergeConsentBannerFlags(
          {
            seen: existingConsent.data.consent_banner_seen,
            dismissed: existingConsent.data.consent_banner_dismissed,
          },
          consentFlags,
        ) ?? consentFlags;
      }
      // HONEST DISMISSAL STATE (Publish #63): `seen` is a property
      // of the site and stays sticky, but `dismissed` describes
      // THIS capture — when this scan witnessed a banner it did not
      // dismiss, the row must not keep claiming an earlier scan's
      // dismissal: the latest capture did not perform one (and the
      // screenshot guard above kept the stored screenshot for
      // exactly that reason).
      if (witnessedConsentFlags?.seen === true && witnessedConsentFlags?.dismissed !== true) {
        consentFlags = { ...consentFlags, dismissed: false };
      }
      console.log(
        'Consent banner at scan time — seen:', consentFlags.seen,
        '| dismissed:', consentFlags.dismissed,
        '| clicked:', consentFlags.clicked,
        '| via:', consentFlags.witnessVia,
      );
      const consentWrite = await supabase.from('leads').update({
        consent_banner_seen: consentFlags.seen,
        consent_banner_dismissed: consentFlags.dismissed,
      }).eq('id', leadId);
      if (consentWrite.error) {
        console.warn('Could not save consent banner flags (columns may not be applied yet):', consentWrite.error.message);
      }
    }

    // DETECTED SITE LANGUAGE, full-sample verdict (Publish #66): the
    // early write above classified the homepage alone; this one classifies
    // every page the scan read and may refine it. Best-effort in its OWN
    // update (the website_language column lands via migration
    // 20261115120000_leads_website_language, which may not be applied yet).
    // A null verdict writes nothing — it never erases an earlier verdict.
    const detectedLanguage = detectContentLanguage(allTextForExtraction);
    if (detectedLanguage) {
      const languageWrite = await supabase.from('leads').update({
        website_language: detectedLanguage,
      }).eq('id', leadId);
      if (languageWrite.error) {
        console.warn('Could not save detected website language (column may not be applied yet):', languageWrite.error.message);
      } else {
        console.log('Detected website language:', detectedLanguage, 'for lead', leadId);
      }
    }

    // CONTENT-OVERWRITE GUARD (2026-11-14, see
    // _shared/content-overwrite-guard.ts): a starved scan — the
    // capture bot-walled or the scrape returned ~nothing — must
    // never replace substantial stored knowledge with its thin
    // research-only output. The signals are this scan's own:
    // how much real website content it actually read, whether the
    // scraped homepage text is a bot-wall interstitial, and
    // whether any real screenshot capture happened. When the
    // guard fires, ONLY the website_content field is held back
    // from the save below; every other field writes as usual.
    const contentGuardSignals: ContentOverwriteSignals = {
      scrapeLength: homepageMarkdown.length + combinedPageContent.length + secondaryContent.length,
      botWall: looksLikeBotWall(homepageMarkdown),
      screenshotProvider,
    };
    const keepStoredContent = shouldKeepStoredContent(storedWebsiteContent, initialContent, contentGuardSignals);
    if (keepStoredContent) {
      console.log(`[ContentGuard] kept stored content (${storedWebsiteContent!.length} chars) over starved scan (${initialContent.length} chars) for lead ${leadId}`);
    }

    // Save initial results immediately so the demo can load
    const updateResult = await supabase.from('leads').update({
      business_name: profile.businessName,
      niche: profile.detectedNiche,
      ...websiteUrlWriteFor(isPinnedExampleLead, formattedUrl),
      brand_colors: branding.colors || null,
      brand_logo: branding.images?.logo || branding.logo || null,
      brand_fonts: branding.fonts || branding.typography || null,
      website_screenshot: guardedScreenshotValue(storedScreenshots.desktop, storedScreenshot, keepStoredScreenshots),
      screenshot_tablet: guardedScreenshotValue(storedScreenshots.tablet, browserlessResults.tablet || null, keepStoredScreenshots),
      screenshot_mobile: guardedScreenshotValue(storedScreenshots.mobile, browserlessResults.mobile || null, keepStoredScreenshots),
      ...(keepStoredContent ? {} : { website_content: initialContent || null }),
      website_title: title || null,
      website_description: description || null,
      scan_status: 'completed',
      // Scraped business contact data belongs in source knowledge, never visitor fields.
    }).eq('id', leadId);

    if (updateResult.error) {
      console.error('Error updating lead:', updateResult.error);
      return new Response(
        JSON.stringify({ success: false, error: 'Failed to save scan results' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Same best-effort provenance write as the preview save (see above) —
    // separate update, warn-only, safe before the migration lands.
    if (!keepStoredScreenshots) {
      const providerFinalWrite = await supabase.from('leads').update({
        screenshot_provider: screenshotProvider,
      }).eq('id', leadId);
      if (providerFinalWrite.error) {
        console.warn('Could not save screenshot provider on final write (column may not be applied yet):', providerFinalWrite.error.message);
      }
    }

    console.log('Scan completed for lead:', leadId, '— content length:', initialContent.length);

    // === PHASE 4: Background enrichment (non-blocking) ===
    // Web research + AI enrichment happens AFTER we return the response
    EdgeRuntime.waitUntil(
      backgroundEnrich(
        leadId,
        supabaseUrl,
        supabaseServiceKey,
        firecrawlKey,
        googleApiKey || undefined,
        profile,
        initialNiche,
        additionalContent,
        homepageSummary,
        successfulPages.map((p) => p.summary).filter(Boolean).slice(0, 6),
        formattedUrl,
        contentGuardSignals,
      ).catch((err) => {
        console.error('Background enrichment error:', err);
      })
    );

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          title,
          description,
          colors: branding.colors,
          logo: branding.images?.logo || branding.logo,
          screenshot: Boolean(storedScreenshot),
          screenshotProvider,
          pagesScraped: successfulPages.length + 1,
          detectedNiche: profile.detectedNiche,
        },
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (error) {
    console.error('Error in scan-website:', error);

    if (supabase && leadId) {
      await supabase.from('leads').update({ scan_status: 'failed' }).eq('id', leadId);
    }

    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
