import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Fragment, useCallback, useEffect, useMemo, useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Phone, ExternalLink, ShieldAlert, ShieldCheck } from "lucide-react";
import type { DemoLeadData } from "@/components/landing/demo-results/demoResultsUtils";
import { getImageSrc, getResponsiveScreenshotSrc, getSiteName, withCacheKey } from "@/components/landing/demo-results/demoResultsUtils";
import AspenDemoWidget from "@/components/landing/demo-results/AspenDemoWidget";
import AdminTransferOverridePanel from "@/components/landing/demo-results/AdminTransferOverridePanel";
import type { TransferOverride } from "@/lib/adminTransferOverride";
import type { User } from "@supabase/supabase-js";
import WebsiteShowcase from "@/components/landing/demo-results/WebsiteShowcase";
import GeoGridWidget from "@/components/landing/demo-results/GeoGridWidget";
import RankAuditPanel from "@/components/landing/demo-results/RankAuditPanel";
import DemoWatermark from "@/components/landing/demo-results/DemoWatermark";
import ScanningAnimation from "@/components/landing/ScanningAnimation";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { preloadVoiceIdentity } from "@/lib/voicePreload";
import { linkCampaignLead } from "@/lib/campaignTracking";
import { canPresentRawIframe, isCapturedCopyPreview, resolveConsentCoveredRoute, resolveForcedCoveredView, shouldHoldLoadingOverlay, shouldStartLiveView, shouldWaitForFreshLeadData, SCREENSHOT_LOAD_TIMEOUT_MS, LIVE_VIEW_LOAD_TIMEOUT_MS, PINNED_REVEAL_DEADLINE_MS } from "@/lib/demoStartup";
import { pinnedExampleSeedForLeadId } from "@/lib/pinnedExampleSeed";
import { clientDemoForSlug, clientDemoMirrorUrl, clientDemoPosition } from "@/lib/clientDemoRoutes";
import { explicitUiLocale, normalizeUiLocale } from "@/lib/uiLocale";
import DemoVerificationGate from "@/components/landing/demo-results/DemoVerificationGate";
import { useTenantBrand } from "@/components/TenantBrandProvider";
import { initialsFor } from "@/lib/tenancy";
import DemoReassuranceStrip from "@/components/landing/DemoReassuranceStrip";
import {
  getDemoVerificationStatus,
  extractSpokenCode,
  clearDemoResume,
} from "@/lib/demoVerification";
import { rankAuditExamples } from "@/lib/rankAuditExamples";


const DEFAULT_DEMO_OWNER_NAME = "your dedicated specialist";
const LAST_DEMO_STORAGE_KEY = "lastDemoLeadData";
const TERMINAL_SCAN_STATUSES = new Set(["completed", "enriched", "failed"]);
const ACTIVE_SCAN_REUSE_MS = 5 * 60 * 1000;
/**
 * Mirror-reveal deadline: client-demo mirror routes (Palmetto,
 * Meridian, EMD) are NOT pinned examples, so the pinned reveal
 * deadline below never protected them — yet their curtain waits on
 * the mirror iframe's load event all the same. If that event is lost
 * (a stale cached app shell after a deploy, throttled tab timers, a
 * swallowed load), the demo sits behind the building screen
 * indefinitely even though the mirror is a same-origin static page
 * and the lead record is already on screen (Ron's Palmetto test,
 * 2026-12-18: repeated reloads at the 88% progress asymptote). After
 * this budget the mirror counts as loaded: the iframe is mounted
 * either way, so revealing can only improve on the curtain.
 */
const MIRROR_REVEAL_DEADLINE_MS = 15000;

const isRecentlyScanning = (record: DemoLeadRecord) => {
  if (record.scan_status !== "scanning" || !record.updated_at) return false;
  const updatedAt = new Date(record.updated_at).getTime();
  return Number.isFinite(updatedAt) && Date.now() - updatedAt < ACTIVE_SCAN_REUSE_MS;
};

const TRACKING_PARAMS = ["fbclid", "gclid", "msclkid", "igshid", "mc_cid", "mc_eid"];

// Keep the EXACT page the user submitted (deep listing links included) — only strip tracking params.
const getHomepageUrl = (websiteUrl: string) => {
  try {
    const normalizedUrl = websiteUrl.startsWith("http") ? websiteUrl : `https://${websiteUrl}`;
    const url = new URL(normalizedUrl);
    TRACKING_PARAMS.forEach((param) => url.searchParams.delete(param));
    Array.from(url.searchParams.keys())
      .filter((key) => key.toLowerCase().startsWith("utm_"))
      .forEach((key) => url.searchParams.delete(key));
    url.hash = "";
    return url.toString().replace(/\?$/, "");
  } catch {
    return websiteUrl;
  }
};


const isMixedContentPreview = (targetUrl: string, embedOrigin: string) => {
  if (!targetUrl || !embedOrigin) return false;

  try {
    const embedUrl = new URL(embedOrigin);
    const previewUrl = new URL(targetUrl, embedOrigin);

    return embedUrl.protocol === "https:" && previewUrl.protocol !== "https:";
  } catch {
    return false;
  }
};

const normalizePhoneNumber = (value?: string | null) => {
  if (!value) return "";

  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (value.trim().startsWith("+")) return value.trim();
  return "";
};

const isLikelyCallablePhoneNumber = (value?: string | null) => {
  const normalized = normalizePhoneNumber(value);
  if (!/^\+\d{11,15}$/.test(normalized)) return false;

  if (!normalized.startsWith("+1")) return true;

  const digits = normalized.slice(2);
  if (digits.length !== 10) return false;

  const areaCode = digits.slice(0, 3);
  const exchange = digits.slice(3, 6);
  return /^[2-9]\d{2}$/.test(areaCode) && /^[2-9]\d{2}$/.test(exchange);
};

const buildSeedLeadData = ({
  websiteUrl,
  businessName,
  niche,
  prospectId,
  callerPhone,
}: {
  websiteUrl: string;
  businessName?: string;
  niche?: string;
  prospectId?: string;
  callerPhone?: string;
}): DemoLeadData => ({
  prospectId,
  fullName: "CRM Prospect",
  businessName: businessName?.trim() || getSiteName(websiteUrl),
  websiteUrl,
  phone: callerPhone,
  niche: niche?.trim() || "general",
  screenshot: null,
  title: businessName?.trim() || "",
  description: "",
  websiteContent: "",
  colors: {},
  logo: "",
});

const withTimeout = async <T,>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

interface DemoLoadingStateProps {
  websiteUrl: string;
  businessName?: string;
  overlay?: boolean;
  /** Detected site language (Publish #66): renders the scan/build
   *  messages in the language the scanned site is published in. Only
   *  passed when the visitor made no explicit language-switch pick —
   *  the pick (the UI locale) always wins. Undefined = UI locale. */
  language?: string;
}

const DemoLoadingState = ({ websiteUrl, businessName, overlay = false, language }: DemoLoadingStateProps) => (
  <div
    className={`flex w-full items-center justify-center overflow-y-auto px-4 py-4 text-center ${
      overlay ? "absolute inset-0 bg-background/92 backdrop-blur-sm" : "min-h-[100dvh] bg-background"
    }`}
  >
    <ScanningAnimation
      websiteUrl={websiteUrl || "website"}
      businessName={businessName}
      onComplete={() => {}}
      mode="continuous"
      language={language}
    />
  </div>
);

interface ScanFallbackPreviewProps {
  leadData: DemoLeadData;
  siteName: string;
  homepageUrl: string;
}

const ScanFallbackPreview = ({ leadData, siteName, homepageUrl }: ScanFallbackPreviewProps) => {
  const { t } = useTranslation();
  return (
  <div className="min-h-[100dvh] bg-background px-3 pb-28 pt-28 sm:px-6 sm:pt-32">
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="rounded-[1.75rem] border border-border bg-card/95 p-5 shadow-xl backdrop-blur-xl sm:p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-primary">{t("demoSite.scanFallbackEyebrow")}</p>
        <h2 className="mt-2 text-2xl font-semibold text-foreground sm:text-3xl">
          {t("demoSite.scanFallbackTitle")}
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
          {t("demoSite.scanFallbackBody")}
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-muted-foreground">
          <span className="rounded-full border border-border bg-background px-3 py-1.5">{siteName}</span>
          <span className="max-w-full break-all rounded-full border border-border bg-background px-3 py-1.5">{homepageUrl}</span>
        </div>
      </div>

      {/* No embedded Aspen assistant here: the demo's own widget (the
          pinned presenter) is the page's one assistant (FAIL 3 fix). */}
      <WebsiteShowcase leadData={leadData} hideEmbeddedAssistant />
    </div>
  </div>
  );
};

type DemoLeadRecord = Partial<{
  id: string;
  updated_at: string;
  scan_status: string;
  full_name: string;
  business_name: string;
  email: string;
  phone: string;
  website_url: string;
  niche: string;
  website_screenshot: string;
  screenshot_tablet: string;
  screenshot_mobile: string;
  website_title: string;
  website_description: string;
  website_content: string;
  brand_colors: unknown;
  brand_logo: string;
  consent_banner_seen: boolean | null;
  consent_banner_dismissed: boolean | null;
  website_language: string | null;
  force_covered_view: boolean | null;
}>;

const asBrandColors = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, string | undefined>)
    : undefined;

const mergeLeadRecordIntoDemoData = (record: DemoLeadRecord, current: DemoLeadData): DemoLeadData => ({
  ...current,
  leadId: record.id || current.leadId,
  previewVersion: record.updated_at || current.previewVersion,
  scanStatus: record.scan_status || current.scanStatus,
  fullName: record.full_name || current.fullName,
  businessName: record.business_name || current.businessName,
  email: record.email || current.email,
  websiteUrl: record.website_url || current.websiteUrl,
  phone: record.phone || current.phone,
  niche: record.niche || current.niche,
  // First captured screenshot WINS for the whole session (2026-11-14,
  // Saperstein transient): when a later record merge swapped the base
  // URL, the <img> reset its loaded state and repainted — a black site
  // area plus the "BUILDING YOUR LIVE DEMO" curtain mid-demo. A rescan
  // still fills any variant that has not arrived yet; it just never
  // replaces one already on screen.
  screenshot: current.screenshot || record.website_screenshot || null,
  screenshotTablet: current.screenshotTablet || record.screenshot_tablet || null,
  screenshotMobile: current.screenshotMobile || record.screenshot_mobile || null,
  title: record.website_title || current.title || "",
  description: record.website_description || current.description || "",
  websiteContent: record.website_content || current.websiteContent || "",
  // Scan-time consent verdict (Publish #49 follow-up): sticky-true
  // within a visit — once the stored record says the capture saw a
  // banner, the demo stays on the covered route; a record that does
  // not carry the column yet (pre-migration RPC) simply leaves the
  // current value alone.
  consentBannerSeen: record.consent_banner_seen === true || current.consentBannerSeen || undefined,
  // Forced covered view (Ray Miramontes fix, 2026-11-15): sticky-true
  // within a visit, same shape as the consent flag — once the stored
  // record says this lead's site refuses real browser framing, the
  // demo stays on the covered screenshot view; a record that does not
  // carry the column yet (pre-migration RPC) simply leaves the current
  // value alone. A presentation fact only; unrelated to consent.
  forceCoveredView: record.force_covered_view === true || current.forceCoveredView || undefined,
  // Detected site language (Publish #66): first recorded verdict wins for
  // the session; a record without the column (pre-migration RPC) leaves
  // the current value alone.
  websiteLanguage: record.website_language || current.websiteLanguage,
  colors: asBrandColors(record.brand_colors) || current.colors || {},
  logo: record.brand_logo || current.logo || "",
});

const DemoSite = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [rawSearchParams] = useSearchParams();
  // Client demo routes (/clients/:clientSlug, 2026-12-02): a known slug
  // binds this page to its stored lead exactly as if the leadId + url
  // had ridden in on the query string, so the address bar stays clean
  // for a prospect-facing demo. Every other entry keeps the raw query
  // params, byte-identical to before.
  const { clientSlug } = useParams<{ clientSlug?: string }>();
  const clientDemo = clientDemoForSlug(clientSlug);
  // Client demo routes present CLEAN (2026-12-02, Ron's direction
  // after walking the Pro Car demo himself): no AiHiddenLeads demo
  // header bar, no DEMO watermark tiling, no geo-grid diagnostic —
  // the prospect's site fills the page with Aspen as the only
  // overlay, exactly like a real customer install. The regular
  // /demo keeps every piece of that chrome, byte-identical.
  const isClientDemo = Boolean(clientDemo);
  // Captured-HTML mirror routes (EMD Serono, 2026-12-11): the route
  // carries a same-origin mirror of the prospect's homepage, so the
  // backdrop is that mirror in a sandboxed iframe INSTEAD of the whole
  // embed-check / live-view / screenshot chain — every stage of which
  // the site defeats (embedding refused, capture browsers walled),
  // leaving the flat screenshot as the only surface. With a mirror
  // set, none of that machinery runs: no probe, no Browserbase
  // session, no screenshot. Routes without a mirror are untouched.
  const mirrorUrl = clientDemoMirrorUrl(clientDemo);
  const hasMirror = Boolean(mirrorUrl);
  const searchParams = useMemo(
    () =>
      clientDemo
        ? new URLSearchParams({
            leadId: clientDemo.leadId,
            url: clientDemo.websiteUrl,
          })
        : rawSearchParams,
    [clientDemo, rawSearchParams],
  );
  const { t, i18n } = useTranslation();
  const tenant = useTenantBrand();
  const [isScanning, setIsScanning] = useState(false);


  const latestLeadData = location.state?.leadData as DemoLeadData | undefined;
  // Pinned one-click example: the client pinned maps know this leadId's
  // business name and URL, so seed the page synchronously — the real
  // name is on the first frame instead of a hostname/"Business"
  // placeholder while get_demo_lead is in flight, and the stored lead
  // record merges over this seed when it lands. An unknown leadId gets
  // no seed and follows the normal load path.
  const pinnedExampleSeed = pinnedExampleSeedForLeadId(searchParams.get("leadId"));
  const isPinnedExample = Boolean(pinnedExampleSeed);
  const [leadData, setLeadData] = useState<DemoLeadData | undefined>(
    latestLeadData ||
      (pinnedExampleSeed
        ? {
            ...buildSeedLeadData({
              websiteUrl: pinnedExampleSeed.websiteUrl,
              businessName: pinnedExampleSeed.businessName,
            }),
            // The pinned leadId rides the seed from the FIRST frame
            // (2026-11-14, Saperstein transient): without it the demo
            // widget derives its presenter from a leadId that only
            // arrives when the stored record merges, so the panel,
            // bubble and consent card all open as Aspen and flip to
            // the pinned presenter seconds later.
            leadId: searchParams.get("leadId") ?? undefined,
          }
        : undefined),
  );
  const [voiceOpen, setVoiceOpen] = useState(false);
  // Verified Demo Gate: engaged only when the intake sent gate=1. The gate
  // activates at the reveal moment (scan done, preview about to show); while
  // waiting, the site stays blurred and Aspen runs the Act 1 host phase.
  const gateRequested = searchParams.get("gate") === "1";
  // Cold-email invite arrivals: the personal link already proved the
  // email server-side, so there is no code gate — Aspen runs the invite
  // host phase (greeting + explanation + continue) before the simulation.
  const inviteRequested = searchParams.get("invite") === "1";
  const sampleRequested = searchParams.get("sample") === "1";
  // Lean Aspen A/B (2026-12-03): lean=1 in the page URL asks
  // gemini-session for the minimal-prompt Aspen variant. Read from
  // the RAW params: on client routes `searchParams` is a synthetic
  // leadId/url pair, so a lean flag riding the real address bar
  // (?lean=1 on /clients/<slug>) only exists on rawSearchParams.
  const leanRequested = rawSearchParams.get("lean") === "1";
  // Invite arrivals carry the lead this tab belongs to: persist it next to
  // the campaign visit so this demo's milestones attribute to the invited
  // lead in the outreach report. Only invite arrivals do this — ordinary
  // demo traffic keeps milestones unattributed, exactly as before.
  useEffect(() => {
    if (inviteRequested) linkCampaignLead(searchParams.get("leadId"));
  }, [inviteRequested, searchParams]);
  const gateChannelParam = (searchParams.get("gateChannel") === "sms" ? "sms" : "email") as "email" | "sms";
  const [gatePhase, setGatePhase] = useState<"inactive" | "waiting" | "verified">("inactive");
  const [gateWaiting, setGateWaiting] = useState(false);
  const [dictatedCode, setDictatedCode] = useState<string | null>(null);
  const gateCheckedRef = useRef<string | null>(null);
  // Website stays behind the progress overlay until Aspen's live session is prepared.
  const [assistantReady, setAssistantReady] = useState(false);
  const [iframeBlocked, setIframeBlocked] = useState(false);
  const [iframeFailureMode, setIframeFailureMode] = useState<"blocked" | "unreachable" | null>(null);
  // Consent verdict from check-iframe-embed (Publish #48 follow-up):
  // the embeddable site's HTML carries a cookie/privacy-banner
  // fingerprint, so the raw iframe's banner could never be dismissed
  // — the live presentation routes through the covered live view.
  // Publish #49 follow-up: this probe verdict is now the SECONDARY
  // signal. The primary witness is the stored scan flag on the lead
  // record (leadData.consentBannerSeen) — the capture pipeline saw
  // the real page even when the probe's datacenter fetch was walled
  // (Martinez). resolveConsentCoveredRoute applies the precedence.
  const [consentDetected, setConsentDetected] = useState(false);
  const [isIframeCheckPending, setIsIframeCheckPending] = useState(false);
  const [resolvedIframeUrl, setResolvedIframeUrl] = useState<string | null>(null);
  const [liveViewUrl, setLiveViewUrl] = useState<string | null>(null);
  const [isLiveViewLoading, setIsLiveViewLoading] = useState(false);
  const [liveViewFailed, setLiveViewFailed] = useState(false);
  const [hasLiveViewLoaded, setHasLiveViewLoaded] = useState(false);
  const [hasIframeLoaded, setHasIframeLoaded] = useState(false);
  const [hasMirrorLoaded, setHasMirrorLoaded] = useState(false);
  const [hasScreenshotLoaded, setHasScreenshotLoaded] = useState(false);
  // Distinct from "not loaded yet": the stored screenshot URL exists but the
  // image itself failed (e.g. an expired signed URL → 403). A failed
  // screenshot must release the Browserbase live view — see demoStartup.ts.
  const [hasScreenshotFailed, setHasScreenshotFailed] = useState(false);
  const liveViewSessionRef = useRef<string | null>(null);
  const startedScanLeadRef = useRef<string | null>(null);
  // Pinned-reveal deadline (Publish #43 regression round 2): mirrors
  // the derived reveal state so the one-shot deadline timer below can
  // read it at fire time without depending on render-scope values.
  const previewRevealedRef = useRef(false);
  const iframeLoadedRef = useRef(false);
  const pinnedDeadlineRef = useRef<string | null>(null);
  const pinnedDeadlineTimerRef = useRef<number | null>(null);
  const [prospectOwner, setProspectOwner] = useState<{name?: string; email?: string; phone?: string} | null>(null);
  const [showTestOverride, setShowTestOverride] = useState(false);
  const [testPhoneOverride, setTestPhoneOverride] = useState(() => {
    try { return localStorage.getItem("demo_test_phone_override") || ""; } catch { return ""; }
  });
  // ADMIN LIVE-TRANSFER OVERRIDE (2026-12-03): the panel below is
  // rendered ONLY for a platform admin — the same protected-role
  // signal AccountMenu uses (voice_platform_roles, never client
  // state) — and gemini-session re-verifies the role server-side
  // before honoring the payload. The override value is read by the
  // widget at session mint: it applies when a conversation starts.
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [transferOverride, setTransferOverride] = useState<TransferOverride | undefined>(undefined);
  // UX rework (Ron's live phone test, 2026-12-03): the panel is NOT
  // shown at page load — a small admin-only pill at the top-left
  // invokes it, and the panel's "Apply & restart" bumps the restart
  // epoch, remounting the widget (keyed Fragment below) so the fresh
  // conversation mints with the just-applied override.
  const [transferPanelOpen, setTransferPanelOpen] = useState(false);
  const [transferRestartEpoch, setTransferRestartEpoch] = useState(0);
  const applyTransferOverride = useCallback((override: TransferOverride | undefined) => {
    setTransferOverride(override);
    setTransferPanelOpen(false);
    setTransferRestartEpoch((epoch) => epoch + 1);
  }, []);
  useEffect(() => {
    // Partial client shapes (unit-test mocks) carry no auth surface:
    // no auth → not an admin → no panel, exactly the visitor path.
    if (!supabase.auth) return;
    void supabase.auth.getUser().then(({ data }) => setAuthUser(data.user));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setAuthUser(s?.user ?? null));
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!authUser) { setIsPlatformAdmin(false); return; }
    let active = true;
    void supabase.from("voice_platform_roles").select("role").eq("user_id", authUser.id).then(({ data }) => {
      if (active) setIsPlatformAdmin(Boolean(data?.some((r) => r.role === "admin")));
    });
    return () => { active = false; };
  }, [authUser?.id]);
  const [viewportWidth, setViewportWidth] = useState(() => (typeof window !== "undefined" ? window.innerWidth : 1024));
  const previewBarRef = useRef<HTMLDivElement>(null);
  const [previewBarHeight, setPreviewBarHeight] = useState(80);

  useEffect(() => { void preloadVoiceIdentity(); }, []);

  useEffect(() => {
    const bar = previewBarRef.current;
    if (!bar) return;
    const observer = new ResizeObserver(() => setPreviewBarHeight(bar.getBoundingClientRect().height));
    observer.observe(bar);
    return () => observer.disconnect();
  }, [Boolean(leadData)]);

  useEffect(() => {
    if (latestLeadData || leadData) return;

    try {
      const stored = localStorage.getItem(LAST_DEMO_STORAGE_KEY);
      if (!stored) return;

      const parsed = JSON.parse(stored) as DemoLeadData;
      if (!parsed?.websiteUrl) return;

      const requestedUrl = searchParams.get("url");
      const requestedHomepage = requestedUrl ? getHomepageUrl(requestedUrl) : null;
      const parsedHomepage = getHomepageUrl(parsed.websiteUrl);

      if (requestedHomepage && requestedHomepage !== parsedHomepage) return;
      setLeadData(parsed);
    } catch {
      // ignore bad local cache
    }
  }, [latestLeadData, leadData, searchParams]);

  useEffect(() => {
    try {
      if (testPhoneOverride) localStorage.setItem("demo_test_phone_override", testPhoneOverride);
      else localStorage.removeItem("demo_test_phone_override");
    } catch {}
  }, [testPhoneOverride]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleResize = () => setViewportWidth(window.innerWidth);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Responsive-variant fallback (Publish #42 regression, 2026-11-14):
  // a stored tablet/mobile variant can be an EMPTY object (the Frank
  // pinned leads carry `…-tablet.undefined` URLs serving 200 text/plain
  // with 0 bytes), so the variant the picker serves at ≤820px errors
  // instantly while the desktop capture is perfectly good. When the
  // picked variant fails, retry ONCE with the desktop screenshot — the
  // canonical capture — before the screenshot counts as failed and the
  // demo surrenders to the live view / scan-content paths.
  const [brokenScreenshotSrc, setBrokenScreenshotSrc] = useState<string | null>(null);
  const pickedScreenshotSrc = getResponsiveScreenshotSrc(
    {
      screenshot: leadData?.screenshot,
      screenshotTablet: leadData?.screenshotTablet,
      screenshotMobile: leadData?.screenshotMobile,
    },
    viewportWidth,
  );
  const desktopScreenshotSrc = leadData?.screenshot ? getImageSrc(leadData.screenshot) : null;
  const responsiveScreenshotSrc =
    brokenScreenshotSrc !== null &&
    brokenScreenshotSrc === pickedScreenshotSrc &&
    desktopScreenshotSrc &&
    desktopScreenshotSrc !== pickedScreenshotSrc
      ? desktopScreenshotSrc
      : pickedScreenshotSrc;
  // True once the variant on screen IS the last resort (the desktop
  // capture, or the only variant stored): only its failure may mark
  // the screenshot failed — a lesser variant's failure just retries.
  const isFinalScreenshotVariant =
    !desktopScreenshotSrc || responsiveScreenshotSrc === desktopScreenshotSrc;
  // Cache key prefers the STABLE leadId over previewVersion
  // (record.updated_at): every poll merge during a scan used to change
  // the version, so the <img> src changed and the browser repainted
  // the preview black while it reloaded (2026-11-14 transient fix).
  const screenshotSrc = withCacheKey(
    responsiveScreenshotSrc,
    leadData?.leadId || leadData?.previewVersion || undefined,
  );

  useEffect(() => {
    setHasScreenshotLoaded(false);
    setHasScreenshotFailed(false);
  }, [responsiveScreenshotSrc]);

  // A stored screenshot that neither loads nor errors (stalled
  // connection) must not pin the loading curtain forever: after the
  // budget it counts as failed, which releases the Browserbase live
  // view and, failing that, the scan-content preview — never blackness.
  // A NON-final variant that stalls only loses its turn: the desktop
  // capture is tried next (see the variant fallback above).
  useEffect(() => {
    if (!responsiveScreenshotSrc || responsiveScreenshotSrc.startsWith("data:")) return;
    if (hasScreenshotLoaded || hasScreenshotFailed) return;
    const timer = window.setTimeout(() => {
      if (isFinalScreenshotVariant) {
        setHasScreenshotFailed(true);
      } else {
        setBrokenScreenshotSrc(responsiveScreenshotSrc);
      }
    }, SCREENSHOT_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [responsiveScreenshotSrc, hasScreenshotLoaded, hasScreenshotFailed, isFinalScreenshotVariant]);

  const returnTo = searchParams.get("returnTo");
  const leadIdParam = searchParams.get("leadId");
  const prospectIdParam = searchParams.get("prospectId");
  const callerNameParam = searchParams.get("callerName") || undefined;
  const callerEmailParam = searchParams.get("callerEmail") || undefined;
  const callerPhoneParam = (() => {
    const rawPhone = searchParams.get("callerPhone");
    return isLikelyCallablePhoneNumber(rawPhone) ? normalizePhoneNumber(rawPhone) : undefined;
  })();

  useEffect(() => {
    const requestedLang = searchParams.get("lang");
    if (requestedLang && requestedLang !== i18n.language) {
      void i18n.changeLanguage(requestedLang);
    }
  }, [i18n, searchParams]);

  useEffect(() => {
    if (searchParams.get("scan") !== "1" || !leadData?.leadId || !leadData.websiteUrl) return;
    if (startedScanLeadRef.current === leadData.leadId) return;

    startedScanLeadRef.current = leadData.leadId;
    let cancelled = false;

    const runScan = async () => {
      setIsScanning(true);
      try {
        const { data: existingLead, error: existingError } = await (supabase as any)
          .rpc("get_demo_lead", { _lead_id: leadData.leadId })
          .maybeSingle();

        if (!cancelled && !existingError && existingLead) {
          setLeadData((current) => (current ? mergeLeadRecordIntoDemoData(existingLead, current) : current));
          if (TERMINAL_SCAN_STATUSES.has(existingLead.scan_status || "")) {
            setIsScanning(false);
            return;
          }
          if (isRecentlyScanning(existingLead)) {
            return;
          }
        }

        const { error } = await supabase.functions.invoke("scan-website", {
          body: {
            leadId: leadData.leadId,
            websiteUrl: leadData.websiteUrl,
            businessName: leadData.businessName || getSiteName(leadData.websiteUrl),
            initialNiche: leadData.niche || "general",
            language: i18n.resolvedLanguage || i18n.language || "en",
            secondaryUrls: leadData.secondaryUrls || [],
            uploadedFiles: leadData.uploadedFiles || [],
            crawlDepth: leadData.crawlDepth || 1,
          },
        });
        if (error) throw error;

        const { data: fullLead, error: fetchError } = await (supabase as any)
          .rpc("get_demo_lead", { _lead_id: leadData.leadId })
          .maybeSingle();

        if (!cancelled && !fetchError && fullLead) {
          setLeadData((current) => (current ? mergeLeadRecordIntoDemoData(fullLead, current) : current));
          if (TERMINAL_SCAN_STATUSES.has(fullLead.scan_status || "")) {
            setIsScanning(false);
          }
        }
      } catch (err) {
        console.error("Scan error:", err);
        if (!cancelled) {
          toast.error(t("demoSite.toastScanBackground"));
          setIsScanning(false);
        }
      }
    };

    void runScan();

    return () => {
      cancelled = true;
    };
  }, [i18n.language, i18n.resolvedLanguage, leadData?.businessName, leadData?.leadId, leadData?.niche, leadData?.websiteUrl, searchParams]);

  // Handle URL params from CRM (e.g. /demo?url=...&name=...&niche=...)
  useEffect(() => {
    const urlParam = searchParams.get("url");
    const nameParam = searchParams.get("name");
    const nicheParam = searchParams.get("niche");

    if (!urlParam || latestLeadData || leadIdParam) return;

    let cancelled = false;
    const seededLeadData = buildSeedLeadData({
      websiteUrl: urlParam,
      businessName: nameParam || undefined,
      niche: nicheParam || undefined,
      prospectId: prospectIdParam || undefined,
      callerPhone: callerPhoneParam,
    });

    setLeadData(seededLeadData);
    setIsScanning(true);
    setVoiceOpen(false);
    setIframeBlocked(false);
    setIframeFailureMode(null);
    setIsIframeCheckPending(false);
    setResolvedIframeUrl(null);
    setLiveViewUrl(null);
    setIsLiveViewLoading(false);
    setLiveViewFailed(false);
    setHasLiveViewLoaded(false);
    setHasIframeLoaded(false);
    setProspectOwner(null);

    const scanWebsite = async () => {
      try {
        const { data: insertedLeadId, error: insertError } = await (supabase as any).rpc("create_demo_lead", {
          // No name param: store the same host-derived name the seed
          // above displays (buildSeedLeadData → getSiteName) so the
          // stored lead matches what the visitor sees — never the bare
          // word "Business".
          _business_name: nameParam || getSiteName(urlParam),
          _full_name: "CRM Prospect",
          _phone: null,
          _email: null,
          _website_url: urlParam,
          _niche: nicheParam || "general",
          _secondary_url: null,
          _scan_status: "pending",
        });

        if (insertError) throw insertError;
        if (!insertedLeadId) throw new Error("Demo lead was not created");

        if (cancelled) return;

        setLeadData((current) => ({
          ...(current || seededLeadData),
          leadId: insertedLeadId,
        }));

        const syncLeadRecord = async () => {
          const { data: fullLead, error: fetchError } = await (supabase as any)
            .rpc("get_demo_lead", { _lead_id: insertedLeadId })
            .maybeSingle();

          if (fetchError || !fullLead || cancelled) return;

          setLeadData((current) => (current ? mergeLeadRecordIntoDemoData(fullLead, current) : current));

          if (TERMINAL_SCAN_STATUSES.has(fullLead.scan_status || "")) {
            setIsScanning(false);
          }
        };

        void supabase.functions.invoke("scan-website", {
          body: {
            websiteUrl: urlParam,
            leadId: insertedLeadId,
            initialNiche: nicheParam || "general",
            businessName: nameParam || "",
          },
        }).then(async ({ error }) => {
          if (error) throw error;
          await syncLeadRecord();
        }).catch((err: any) => {
          console.error("Scan error:", err);
          if (!cancelled) {
            toast.error(t("demoSite.toastLoadingDetails"));
            setIsScanning(false);
          }
        });
      } catch (err: any) {
        console.error("Scan error:", err);
        if (!cancelled) {
          toast.error(t("demoSite.toastLoadingDetails"));
          setIsScanning(false);
        }
      }
    };

    void scanWebsite();

    return () => {
      cancelled = true;
    };
  }, [callerPhoneParam, latestLeadData, leadIdParam, prospectIdParam, searchParams.toString()]);

  useEffect(() => {
    if (latestLeadData || !leadIdParam) return;

    let cancelled = false;

    const loadExistingLead = async () => {
      const { data, error } = await (supabase as any)
        .rpc("get_demo_lead", { _lead_id: leadIdParam })
        .maybeSingle();

      if (error || !data || cancelled) return;

      setLeadData((current) => mergeLeadRecordIntoDemoData(data, current || buildSeedLeadData({
        websiteUrl: data.website_url,
        businessName: data.business_name,
        niche: data.niche,
        prospectId: prospectIdParam || undefined,
        callerPhone: callerPhoneParam,
      })));

      if (!TERMINAL_SCAN_STATUSES.has(data.scan_status || "")) {
        setIsScanning(true);
      }
    };

    void loadExistingLead();

    return () => {
      cancelled = true;
    };
  }, [callerPhoneParam, latestLeadData, leadIdParam, prospectIdParam]);

  useEffect(() => {
    if (!latestLeadData) return;
    setLeadData(latestLeadData);
    setVoiceOpen(false);
    setIframeBlocked(false);
    setIframeFailureMode(null);
    setIsIframeCheckPending(false);
    setResolvedIframeUrl(null);
    setLiveViewUrl(null);
    setIsLiveViewLoading(false);
    setLiveViewFailed(false);
    setHasLiveViewLoaded(false);
    setHasIframeLoaded(false);
    setProspectOwner(null);
    setIsScanning(searchParams.get("scan") === "1");
  }, [latestLeadData, searchParams]);

  useEffect(() => {
    const leadId = leadData?.leadId;
    if (!leadId || !isScanning) return;

    let cancelled = false;

    const syncLeadRecord = async () => {
      const { data, error } = await (supabase as any)
        .rpc("get_demo_lead", { _lead_id: leadId })
        .maybeSingle();

      if (error || !data || cancelled) return;

      setLeadData((current) => (current ? mergeLeadRecordIntoDemoData(data, current) : current));

      if (TERMINAL_SCAN_STATUSES.has(data.scan_status || "")) {
        setIsScanning(false);
      }
    };

    void syncLeadRecord();
    const intervalId = window.setInterval(() => {
      void syncLeadRecord();
    }, 1800);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [isScanning, leadData?.leadId]);

  // Verified Demo Gate activation: once the scan settles, ask the backend
  // whether this lead still needs its code. Verified leads skip the gate.
  useEffect(() => {
    if (!gateRequested || !leadData?.leadId || isScanning || gatePhase !== "inactive") return;
    if (gateCheckedRef.current === leadData.leadId) return;
    gateCheckedRef.current = leadData.leadId;
    let cancelled = false;
    void getDemoVerificationStatus(leadData.leadId).then((status) => {
      if (cancelled) return;
      if (status.ok === true && status.verified) {
        setGatePhase("verified");
        clearDemoResume();
      } else {
        setGatePhase("waiting");
      }
    });
    return () => { cancelled = true; };
  }, [gateRequested, leadData?.leadId, isScanning, gatePhase]);

  // While the gate waits, a spoken 4-digit code in the visitor's transcript
  // fills the on-screen boxes (the gate component handles visual confirm).
  const handleGateTranscript = useCallback((text: string) => {
    if (gatePhase !== "waiting") return;
    const code = extractSpokenCode(text);
    if (code) setDictatedCode(code);
  }, [gatePhase]);

  // Fetch prospect owner data when prospectId is available
  useEffect(() => {
    const pid = leadData?.prospectId || prospectIdParam;
    if (!pid) return;
    supabase.rpc('get_demo_prospect_owner', { _id: pid })
      .then(({ data }) => {
        const row = Array.isArray(data) ? data[0] : data;
        if (row) {
          setProspectOwner({
            name: row.owner_name || undefined,
            email: row.owner_email || undefined,
            phone: row.owner_phone || undefined,
          });
        }
      });
  }, [leadData?.prospectId, prospectIdParam]);

  // Check whether the target site permits iframe embedding before rendering
  useEffect(() => {
    if (!leadData?.websiteUrl) return;
    // Mirror routes never probe the live site: the captured mirror IS
    // the presentation, and the probe's verdict could only route the
    // demo back to the screenshot chain the mirror replaces.
    if (hasMirror) return;

    let cancelled = false;
    const homepageUrl = getHomepageUrl(leadData.websiteUrl);

    setIframeBlocked(false);
    setIframeFailureMode(null);
    setConsentDetected(false);
    setIsIframeCheckPending(true);
    setResolvedIframeUrl(homepageUrl);

    const checkIframeEmbeddability = async () => {
      try {
        const { data, error } = await withTimeout(
          supabase.functions.invoke("check-iframe-embed", {
            body: {
              url: homepageUrl,
              embedOrigin: window.location.origin,
            },
          }),
          5000,
          "Iframe check timed out",
        );

        if (error) throw error;
        if (cancelled) return;

        const embeddable = data?.embeddable !== false;
        const unreachable = data?.unreachable === true;
        const finalUrl = typeof data?.finalUrl === "string" && data.finalUrl ? data.finalUrl : homepageUrl;

        setConsentDetected(data?.consentDetected === true);
        setResolvedIframeUrl(finalUrl);
        const nextFailureMode = unreachable ? "unreachable" : embeddable ? null : "blocked";
        setIframeBlocked(Boolean(nextFailureMode));
        setIframeFailureMode(nextFailureMode);
      } catch (error) {
        console.error("Iframe embeddability check failed:", error);
        if (cancelled) return;

        setResolvedIframeUrl(homepageUrl);
        setIframeBlocked(false);
        setIframeFailureMode(null);
      } finally {
        if (!cancelled) {
          setIsIframeCheckPending(false);
        }
      }
    };

    void checkIframeEmbeddability();

    return () => {
      cancelled = true;
    };
  }, [leadData?.websiteUrl, hasMirror]);

  // When iframe is blocked, start a Browserbase live view session.
  // The same effect also serves the consent-covered route: an
  // embeddable site with a detected consent banner starts the covered
  // session so its banner is dismissed before the visitor sees the
  // page (Publish #48 follow-up, 2026-11-14).
  //
  // Publish #42 regression fix (2026-11-14): the previous shape set
  // isLiveViewLoading(true) inside the effect while ALSO listing it in
  // the effect's dependency array. The state flip re-ran the effect,
  // its cleanup set `cancelled = true`, and the in-flight session
  // result — an HTTP 200 answer, i.e. a success OR the quota body —
  // was silently discarded; the finally then refused to clear the
  // loading flag, so it wedged true forever and no retry could ever
  // start. Blocked-site demos whose screenshot also failed (the Frank
  // pinned demos at tablet/mobile widths, via their empty stored
  // variants) hung at the 88% curtain indefinitely.
  //
  // The attempt is now guarded by a ref keyed on the homepage URL: an
  // in-flight attempt is never cancelled by state flips or unrelated
  // dep changes, a settled attempt is never duplicated, and a result
  // is applied only while its site is still the current one
  // (liveViewSiteRef, kept fresh by the effect below).
  const liveViewInFlightRef = useRef<string | null>(null);
  const liveViewSiteRef = useRef<string | null>(null);
  useEffect(() => {
    liveViewSiteRef.current = leadData?.websiteUrl ? getHomepageUrl(leadData.websiteUrl) : null;
  }, [leadData?.websiteUrl]);

  useEffect(() => {
    if (!leadData?.websiteUrl) return;
    // Mirror routes never spend a Browserbase session: the mirror is
    // already the richest surface this site allows.
    if (hasMirror) return;

    const homepageUrl = getHomepageUrl(leadData.websiteUrl);
    const embedOrigin = typeof window !== "undefined" ? window.location.origin : "";
    const previewUrl = resolvedIframeUrl || homepageUrl;
    const requiresBrowserFallback =
      iframeFailureMode !== "unreachable" &&
      (iframeBlocked || isMixedContentPreview(previewUrl, embedOrigin));
    // Consent-covered route (Publish #48 follow-up): an embeddable
    // site whose HTML carries a consent banner starts the covered
    // live view even though the raw iframe would have worked — the
    // iframe's banner cannot be dismissed cross-origin. The stored
    // screenshot does NOT gate this start (it is only the interim
    // visual); see shouldStartLiveView in demoStartup.ts.
    // Publish #49 follow-up: the stored scan flag
    // (leadData.consentBannerSeen) is the primary witness and
    // outranks the probe — a TRUE flag starts the covered view even
    // when the probe calls the site unreachable, and when the flag
    // arrives mid-visit (this visit's own scan completing) this
    // effect re-runs on the flag dep and starts it then.
    const consentCoveredRoute = resolveConsentCoveredRoute(
      leadData?.consentBannerSeen === true,
      consentDetected,
      requiresBrowserFallback,
      iframeFailureMode === "unreachable",
    );
    // Forced covered view (Ray Miramontes fix, 2026-11-15): the raw
    // iframe is never rendered for a flagged lead, so for the
    // live-view cost rule the lead counts as needing the fallback —
    // the stored screenshot still gates the start (a screenshot that
    // exists and loads is enough, no session is spent), and only a
    // failed/absent screenshot releases a Browserbase session, the
    // same rule blocked sites follow.
    const fallbackNeeded = requiresBrowserFallback || leadData?.forceCoveredView === true;

    if (!shouldStartLiveView(fallbackNeeded, Boolean(screenshotSrc), hasScreenshotFailed, consentCoveredRoute) || liveViewUrl || liveViewFailed) return;
    if (liveViewInFlightRef.current === homepageUrl) return;

    liveViewInFlightRef.current = homepageUrl;
    setIsLiveViewLoading(true);
    setLiveViewFailed(false);

    const startLiveView = async () => {
      try {
        const { data, error } = await withTimeout(
          supabase.functions.invoke("create-browser-session", {
            body: { url: homepageUrl },
          }),
          12000,
          "Live preview timed out",
        );

        if (error) throw error;
        // The visitor moved to a different site mid-flight: drop it.
        if (liveViewSiteRef.current !== homepageUrl) return;

        if (data?.liveViewUrl && data?.navigated !== false) {
          setLiveViewUrl(data.liveViewUrl);
          liveViewSessionRef.current = data.sessionId;
          console.log("Browserbase live view started:", data.sessionId, "navigated:", data.navigated);
        } else if (data?.navigated === false) {
          console.warn("Skipping Browserbase live view because navigation never completed");
          setLiveViewFailed(true);
        } else {
          console.warn("No live view URL returned");
          setLiveViewFailed(true);
        }
      } catch (err) {
        console.error("Failed to start Browserbase session:", err);
        if (liveViewSiteRef.current === homepageUrl) {
          setLiveViewFailed(true);
        }
        // Silently fail — screenshot fallback is already showing
      } finally {
        if (liveViewInFlightRef.current === homepageUrl) {
          liveViewInFlightRef.current = null;
        }
        if (liveViewSiteRef.current === homepageUrl) {
          setIsLiveViewLoading(false);
        }
      }
    };

    void startLiveView();
  }, [consentDetected, hasMirror, hasScreenshotFailed, iframeBlocked, iframeFailureMode, leadData?.consentBannerSeen, leadData?.forceCoveredView, leadData?.websiteUrl, liveViewFailed, liveViewUrl, resolvedIframeUrl, screenshotSrc]);

  // A live view session that was created but whose iframe never loads
  // (stalled Browserbase page, blocked third-party frame) must not
  // hold the demo curtain either: after the budget it counts as
  // failed, which settles the demo on the screenshot / scan content.
  useEffect(() => {
    if (!liveViewUrl || hasLiveViewLoaded || liveViewFailed) return;
    const timer = window.setTimeout(() => {
      setLiveViewFailed(true);
    }, LIVE_VIEW_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [liveViewUrl, hasLiveViewLoaded, liveViewFailed]);

  // HARD REVEAL DEADLINE for pinned examples (Publish #43 regression
  // round 2, 2026-11-14): armed ONCE per pinned lead, shortly after
  // mount. If the demo still has not revealed when it fires, every
  // preview gate is force-settled — the iframe counts as blocked,
  // the screenshot and the live view count as failed — and the
  // stored record is pulled once more in case the first fetch is
  // the thing that hung. Combined with the stored-content reveal in
  // the derived state below, a pinned demo whose record exists
  // cannot sit behind the building curtain past this deadline, no
  // matter how the scan, the live-view provider, the target site's
  // iframe, or the voice warm-up behave. The timer deliberately has
  // no cleanup on dep changes (a record merge re-runs this effect
  // and must not disarm it); it is cleared on unmount only.
  useEffect(() => {
    if (!isPinnedExample) return;
    const key = leadIdParam || leadData?.leadId;
    if (!key || pinnedDeadlineRef.current === key) return;
    pinnedDeadlineRef.current = key;
    pinnedDeadlineTimerRef.current = window.setTimeout(() => {
      if (previewRevealedRef.current) return;
      setIsIframeCheckPending(false);
      setIsScanning(false);
      if (!iframeLoadedRef.current) {
        setIframeBlocked(true);
        setIframeFailureMode("blocked");
      }
      setHasScreenshotFailed(true);
      setLiveViewFailed(true);
      setIsLiveViewLoading(false);
      void (supabase as any)
        .rpc("get_demo_lead", { _lead_id: key })
        .maybeSingle()
        .then(({ data, error }: { data: DemoLeadRecord | null; error: unknown }) => {
          if (!error && data) {
            setLeadData((current) => (current ? mergeLeadRecordIntoDemoData(data, current) : current));
          }
        })
        .catch(() => {
          // The stored-content reveal fires when any fetch lands;
          // a failed deadline refetch changes nothing on screen.
        });
    }, PINNED_REVEAL_DEADLINE_MS);
  }, [isPinnedExample, leadIdParam, leadData?.leadId]);

  useEffect(() => {
    return () => {
      if (pinnedDeadlineTimerRef.current) {
        window.clearTimeout(pinnedDeadlineTimerRef.current);
      }
    };
  }, []);

  // Mirror-reveal deadline (see MIRROR_REVEAL_DEADLINE_MS): a mirror
  // route's curtain must not outlive a lost iframe load event. The
  // timer re-arms whenever the mirror goes back to unloaded (route
  // change / remount) and disarms the moment the real load lands.
  useEffect(() => {
    if (!hasMirror || hasMirrorLoaded) return;
    const timer = window.setTimeout(() => setHasMirrorLoaded(true), MIRROR_REVEAL_DEADLINE_MS);
    return () => window.clearTimeout(timer);
  }, [hasMirror, hasMirrorLoaded]);

  useEffect(() => {
    setHasIframeLoaded(false);
  }, [resolvedIframeUrl]);

  useEffect(() => {
    setHasLiveViewLoaded(false);
  }, [liveViewUrl]);

  // A slow permitted iframe must not hide an already captured website indefinitely.
  // Consent-covered route exempt: there the raw iframe is DELIBERATELY
  // unmounted while the covered live view starts (its own 15s load
  // budget governs), so "iframe never loaded" is the expected state,
  // not a slow iframe — marking the site blocked would kill the
  // covered route mid-start and falsely earn the captured-copy note.
  useEffect(() => {
    // Mirror routes mount no raw iframe, so "iframe never loaded" is
    // the expected state, never a slow iframe to reclassify as blocked.
    if (hasMirror) return;
    if (isScanning || isIframeCheckPending || iframeBlocked || hasIframeLoaded || !resolvedIframeUrl) return;
    // Any consent evidence — the probe's fingerprint OR the stored
    // scan flag — exempts the site: on the covered route the raw
    // iframe is deliberately unmounted while the covered view starts.
    if ((consentDetected || leadData?.consentBannerSeen === true) && iframeFailureMode === null) return;
    // Forced covered view (Ray Miramontes fix, 2026-11-15): the raw
    // iframe is deliberately never mounted for a flagged lead, so
    // "iframe never loaded" is the expected state, not a slow iframe
    // — the watchdog must not reclassify the site as probe-blocked.
    if (leadData?.forceCoveredView === true) return;
    const timer = window.setTimeout(() => {
      setIframeBlocked(true);
      setIframeFailureMode("blocked");
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [consentDetected, hasMirror, leadData?.consentBannerSeen, leadData?.forceCoveredView, isScanning, isIframeCheckPending, iframeBlocked, iframeFailureMode, hasIframeLoaded, resolvedIframeUrl]);

  const maskGateEmail = (email?: string) => {
    if (!email) return "your email";
    const [user, domain] = email.split("@");
    return domain ? `${(user || "").slice(0, 1)}•••@${domain}` : "your email";
  };

  // Unverified escape hatch: a generic sample demo instead of their own site.
  const startSampleDemo = () => {
    const sample = rankAuditExamples[0];
    if (!sample) return;
    navigate(`/demo-site?url=${encodeURIComponent(sample.website)}&name=${encodeURIComponent(sample.name)}`);
  };

  const handleBack = () => {
    if (returnTo && returnTo.startsWith("/")) {
      navigate(returnTo);
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    // Default to homepage instead of prospects
    navigate("/");
  };

  const requestedDemoUrl = searchParams.get("url");
  const requestedDemoHomepage = requestedDemoUrl ? getHomepageUrl(requestedDemoUrl) : null;
  const currentLeadHomepage = leadData?.websiteUrl ? getHomepageUrl(leadData.websiteUrl) : null;
  // Pinned examples are exempt from this wait (see shouldWaitForFreshLeadData
  // in demoStartup.ts): their record is keyed by the pinned leadId, so a
  // homepage mismatch is an entry-link alias/vanity host vs the record's
  // canonical host, never the wrong site — and this early return renders
  // ABOVE the pinned reveal machinery, so holding here would hang a pinned
  // demo forever. CLIENT DEMO routes are exempt for the same reason
  // (2026-12-19): the route table binds leadId + URL by construction, so
  // the stored record IS this demo's site; a mismatch can only be the
  // record's stored URL drifting from the route's canonical URL — which
  // is exactly what happened to Palmetto when the page moved under
  // /clients/ (route URL updated, the lead kept the old /palmetto/ URL):
  // the merged record flipped leadData.websiteUrl to the old URL and
  // this wait held the building screen forever, above every reveal
  // mechanism, with no scan running and no session ever minted.
  const isWaitingForFreshLeadData = shouldWaitForFreshLeadData(
    requestedDemoHomepage,
    currentLeadHomepage,
    Boolean(latestLeadData),
    isPinnedExample || isClientDemo,
  );

  if (isWaitingForFreshLeadData) {
    return <DemoLoadingState websiteUrl={requestedDemoUrl || "website"} businessName={searchParams.get("name") || undefined} />;
  }

  if (!leadData) {
    if (!searchParams.get("url")) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
          <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-6 text-center shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">{t("demoSite.previewEyebrow")}</p>
            <h1 className="mt-3 text-2xl font-semibold text-foreground sm:text-3xl">
              {t("demoSite.noLeadTitle")}
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {t("demoSite.noLeadBody")}
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                onClick={() => navigate("/prospects")}
                className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                {t("demoSite.goToProspects")}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return <DemoLoadingState websiteUrl={searchParams.get("url") || "website"} businessName={searchParams.get("name") || undefined} />;
  }

  const homepageUrl = getHomepageUrl(leadData.websiteUrl);
  const livePreviewUrl = resolvedIframeUrl || homepageUrl;
  const embedOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const isWebsiteUnreachable = iframeFailureMode === "unreachable";
  const requiresBrowserFallback =
    !isWebsiteUnreachable && (iframeBlocked || isMixedContentPreview(livePreviewUrl, embedOrigin));
  const hasCrmContext = Boolean(leadData.prospectId || prospectIdParam);
  // When coming from TryDemo form (not CRM), the form submitter IS the caller, not the business owner.
  // The owner should default to a generic specialist title in that case.
  const isFormSubmitter = !hasCrmContext && leadData.fullName && leadData.fullName !== "CRM Prospect";
  const knownCallerName = callerNameParam || (isFormSubmitter ? leadData.fullName : undefined);
  const knownCallerEmail = callerEmailParam || (isFormSubmitter ? leadData.email : undefined);
  const knownCallerPhone = callerPhoneParam || (isFormSubmitter && isLikelyCallablePhoneNumber(leadData.phone) ? normalizePhoneNumber(leadData.phone) : undefined);

  // Owner info comes from CRM prospect data, NOT the form submitter
  const fallbackOwnerName = undefined; // Owner should always be DEFAULT_DEMO_OWNER_NAME unless CRM provides it
  const fallbackOwnerEmail = !hasCrmContext ? undefined : undefined;
  const fallbackOwnerPhone = undefined;

  const followUpName = prospectOwner?.name || fallbackOwnerName || DEFAULT_DEMO_OWNER_NAME;
  const followUpEmail = prospectOwner?.email || fallbackOwnerEmail || undefined;
  const rawFollowUpPhone = prospectOwner?.phone || fallbackOwnerPhone || undefined;
  const followUpPhone = (testPhoneOverride && isLikelyCallablePhoneNumber(testPhoneOverride))
    ? normalizePhoneNumber(testPhoneOverride)
    : rawFollowUpPhone;
  const siteName = leadData.businessName?.trim() || getSiteName(homepageUrl, leadData.title);
  // Consent-covered route (Publish #48 follow-up): embeddable site +
  // detected consent banner → the covered live view is the live
  // presentation and the raw iframe is held back as the last resort
  // (canPresentRawIframe releases it only when the covered view has
  // failed). See demoStartup.ts for the routing rationale.
  // Publish #49 follow-up: the stored scan flag is the primary
  // witness — TRUE routes covered even when the probe verdict is
  // "unreachable" (its datacenter fetch was walled; the visitor's
  // browser and the covered view can still load the site).
  const consentCoveredRoute = !hasMirror && resolveConsentCoveredRoute(
    leadData?.consentBannerSeen === true,
    consentDetected,
    requiresBrowserFallback,
    isWebsiteUnreachable,
  );
  // Forced covered view (Ray Miramontes fix, 2026-11-15): the stored
  // pin outranks the embed probe entirely — even an "embeddable"
  // verdict, which for mira-realestate.com only meant the probe's
  // server-side fetch succeeded while real browsers are refused. On
  // this route the raw iframe is never rendered (its error page
  // would fire load and disarm the fallback) and the covered
  // screenshot view is the presentation from the start. See
  // resolveForcedCoveredView in demoStartup.ts.
  const forceCoveredView = resolveForcedCoveredView(
    !hasMirror && leadData?.forceCoveredView === true,
    iframeFailureMode === null && !iframeBlocked,
  );
  const canRenderInlineIframe = Boolean(
    !hasMirror && resolvedIframeUrl && !isIframeCheckPending && !requiresBrowserFallback && !isWebsiteUnreachable && !forceCoveredView,
  ) && canPresentRawIframe(consentCoveredRoute, liveViewFailed);
  // The mirror counts as a ready preview the moment its iframe has
  // loaded — it is a complete same-origin document, so there is no
  // chain left to wait on.
  const isMirrorReady = hasMirror && hasMirrorLoaded;
  const isGeneratedScreenshot = typeof screenshotSrc === "string" && screenshotSrc.startsWith("data:image/svg+xml");
  const isLivePreviewReady = Boolean(liveViewUrl && hasLiveViewLoaded && !isGeneratedScreenshot);
  // Protected-site note (owner request, 2026-11-09, after the Great Gulf
  // demo): the site forbids embedding, so the demo can only show the
  // captured copy — say so honestly instead of leaving the visitor to
  // wonder why links and pages don't behave like the real site. Only the
  // blocked-verdict + stored-screenshot state earns the note; the SVG
  // placeholder is generated by us, not a capture of their site.
  const showCapturedCopyNote = Boolean(
    !isGeneratedScreenshot &&
    (isCapturedCopyPreview(iframeFailureMode, Boolean(screenshotSrc), hasScreenshotFailed, isLivePreviewReady) ||
      // Forced covered view: the demo runs on the captured copy for
      // the same reason (the site's security refuses a live replica
      // in a real browser), so it earns the same honest note even
      // though the probe never recorded a "blocked" verdict.
      (forceCoveredView && Boolean(screenshotSrc) && !hasScreenshotFailed && !isLivePreviewReady)),
  );
  const hasScreenshotAsset = Boolean(screenshotSrc);
  const isStaticPreviewReady = hasScreenshotAsset && hasScreenshotLoaded;
  const shouldShowScreenshotFallback = !hasMirror && hasScreenshotAsset && (forceCoveredView || isWebsiteUnreachable || requiresBrowserFallback || !hasIframeLoaded);
  const isInlinePreviewLoading =
    !forceCoveredView &&
    !requiresBrowserFallback &&
    !isWebsiteUnreachable &&
    (isIframeCheckPending || !hasIframeLoaded) && !isStaticPreviewReady && !isMirrorReady;
  // Keep the scanning overlay visible while the backend scan is in progress, regardless of
  // the iframe's onLoad (which fires for the initial blank document and would otherwise
  // dismiss the overlay too early, leaving a black screen).
  // PINNED EXAMPLES are exempt (2026-11-14): their preview + presenter
  // are pre-captured, so a background rescan of the record (e.g. the
  // weekly example refresh landing mid-visit) must never re-raise the
  // curtain or unmount the widget — both were the Saperstein flash.
  const shouldHoldScanningState = isScanning && !isPinnedExample;
  const hasGeneratedPreviewData = Boolean(
    (leadData.websiteContent && leadData.websiteContent.trim().length > 40) ||
    (leadData.description && leadData.description.trim().length > 24) ||
    (leadData.title && leadData.title.trim().length > 3),
  );
  // PINNED FALLBACK REVEAL (Publish #42 regression, 2026-11-14): a
  // pinned example's stored scan content is a real preview the moment
  // the record has merged — the demo must reveal on it rather than
  // wait for the screenshot chain or the Browserbase live view. Both
  // were able to stall indefinitely (empty stored screenshot variants;
  // a live-view session whose result never landed), which held the
  // 88% curtain forever on the Frank pinned demos while this very
  // fallback sat rendered behind it.
  const pinnedFallbackReady =
    isPinnedExample &&
    (requiresBrowserFallback || isWebsiteUnreachable) &&
    hasGeneratedPreviewData;
  // PINNED STORED-CONTENT REVEAL (Publish #43 regression round 2,
  // 2026-11-14): the round-1 fallback reveal above only armed AFTER
  // the demo entered a fallback state — which itself waits on the
  // iframe-embed check or the 8s slow-iframe rescue timer. For an
  // EMBEDDABLE pinned site (both Frank demos' chain in the live
  // re-verify), the reveal stayed chained to the target iframe's
  // load event or a multi-megabyte screenshot download: on a slow
  // network, or in a tab whose timers are throttled, the curtain
  // outlived three minutes with the scan content already rendered
  // behind it. A pinned example's stored content is a complete
  // preview on EVERY path, so once the record has merged the demo
  // reveals on it immediately; the iframe, screenshot and live view
  // still take over when they arrive.
  //
  // The content test deliberately reads ONLY the record-sourced
  // fields (websiteContent / description): the pinned seed's title
  // is the business name, present from the first frame, so the
  // title arm of hasGeneratedPreviewData would make this fire
  // before the stored record has actually arrived.
  const pinnedStoredContentReady =
    isPinnedExample &&
    Boolean(
      (leadData.websiteContent && leadData.websiteContent.trim().length > 40) ||
      (leadData.description && leadData.description.trim().length > 24),
    );
  const isPreviewLoading =
    shouldHoldScanningState ||
    (isInlinePreviewLoading && !pinnedStoredContentReady) ||
    (requiresBrowserFallback && !liveViewFailed && !isStaticPreviewReady && !isLivePreviewReady && !pinnedFallbackReady) ||
    // Consent-covered route: while the covered view spins up, the
    // curtain waits on the same surfaces as the fallback arm — the
    // stored screenshot or the covered view itself. The pinned
    // stored-content reveal bypasses it exactly like the other arms,
    // so a pinned banner site (Martinez) still reveals instantly on
    // its stored content and the covered view swaps in when ready.
    (consentCoveredRoute && !liveViewFailed && !isStaticPreviewReady && !isLivePreviewReady && !pinnedStoredContentReady);
  const isPreviewAvailable =
    (!requiresBrowserFallback && !isWebsiteUnreachable && hasIframeLoaded) ||
    isLivePreviewReady ||
    isStaticPreviewReady ||
    isMirrorReady;
  const isScanPreviewReady =
    !hasMirror && (!isScanning || pinnedStoredContentReady) && !isPreviewAvailable && hasGeneratedPreviewData;
  const hasAnyPreview = !isPreviewLoading && (isPreviewAvailable || isScanPreviewReady);
  // Detected site language for this demo (Publish #66): the language the
  // scanned site itself is published in, used for the loading messages
  // and the typed chat ONLY when the visitor has not explicitly picked a
  // language with the site switch — the explicit pick always wins. (The
  // voice session resolves the same priority server-side in
  // gemini-session from the lead row.)
  const detectedSiteLocale = !explicitUiLocale() ? normalizeUiLocale(leadData.websiteLanguage) : null;
  // Mirrors for the pinned reveal deadline (declared with the hooks
  // above, which cannot read these render-scope values at fire time).
  previewRevealedRef.current = hasAnyPreview;
  iframeLoadedRef.current = hasIframeLoaded;
  const isScanFailed = !isScanning && !hasGeneratedPreviewData && !isPreviewAvailable && !isPreviewLoading;
  // With the header bar hidden on client routes there is no bar to
  // measure — the site preview takes the full viewport height.
  const barHeight = isClientDemo ? 0 : previewBarHeight;

  return (
    <div className="relative min-h-[100dvh] bg-background">
      {!isClientDemo && (
      <header className="relative z-40" aria-label={t("demoSite.headerAria")}>
        <div ref={previewBarRef} className="border-b border-border bg-card px-3 py-1.5 sm:px-5">
          {/* COMPACT STANDARD BANNER (2026-12-11, Ron's direction after the
              Julie Melrose test): everything the two-row header carried —
              Simulation preview + site name, the unchanged-site note, the
              Mock-up pill, the captured-copy note, Maps audit, test-phone,
              language and install — on ONE line at desktop widths. As the
              width shrinks the secondary items collapse away in order
              (captured-copy note, unchanged-site note, language, audit)
              instead of wrapping the bar to a second line; the identity
              (preview + name), the pill and install stay at every width. */}
          <div className="flex min-w-0 flex-nowrap items-center gap-2">
            {tenant && (
              <span className="flex shrink-0 items-center gap-1.5" title={tenant.branding.name ?? undefined}>
                {tenant.branding.logoUrl ? (
                  <img src={tenant.branding.logoUrl} alt={tenant.branding.name ?? ""} className="h-6 w-6 rounded object-contain" />
                ) : (
                  <span
                    aria-hidden
                    className="flex h-6 w-6 items-center justify-center rounded text-[10px] font-bold text-white"
                    style={{ backgroundColor: tenant.branding.brandColor || "#10b981" }}
                  >
                    {initialsFor(tenant.branding.name)}
                  </span>
                )}
                <span className="hidden max-w-[10rem] truncate text-xs font-bold text-foreground md:inline" style={tenant.branding.brandColor ? { color: tenant.branding.brandColor } : undefined}>
                  {tenant.branding.name}
                </span>
              </span>
            )}
            <Button size="icon" variant="outline" className="h-8 w-8 shrink-0" onClick={() => navigate("/")} aria-label={t("demoSite.backToHomepage")} title={t("demoSite.homepage")}><ArrowLeft className="h-4 w-4" /></Button>
            <a href={homepageUrl} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-baseline gap-1.5" title={t("demoSite.openSiteTitle", { name: siteName })}>
              <span className="shrink-0 whitespace-nowrap text-[10px] font-semibold text-primary">{t("demoSite.simulationPreview")} {isScanning && t("demoSite.learning")}</span>
              <span className="truncate text-xs font-semibold text-foreground">{siteName}</span>
            </a>
            <p className="hidden shrink-0 whitespace-nowrap text-[10px] leading-tight text-muted-foreground xl:block">{t("demoSite.siteUnchangedLong", { defaultValue: "Your real website is not changed." })}</p>
            {/* "Not hacked" reassurance — Dennis's rule (2026-11-09): the
                one-line note on its own is not enough; the strong version
                must be seen before the first tap. The strip renders as one
                slim pill level with the rest of the compact bar, and its
                full line opens as a dropdown anchored under it — the bar
                itself never grows a second row for it. */}
            <span className="shrink-0"><DemoReassuranceStrip compact /></span>
            {/* Protected-site note: this site blocks live embedding, so the
                demo runs on the captured copy — honest, inline in the one
                compact line on wide screens; it is the first item to
                collapse away as the width shrinks. */}
            {showCapturedCopyNote && (
              <span className="hidden min-w-0 items-center gap-1.5 text-[10px] leading-tight text-muted-foreground 2xl:flex">
                <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{t("tryDemo.capturedCopyNote")}</span>
              </span>
            )}
            <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1">
              <span className="hidden md:block"><RankAuditPanel businessName={searchParams.get("auditBusiness") || leadData.businessName || siteName} city={searchParams.get("city") || undefined} niche={leadData.niche} websiteUrl={leadData.websiteUrl} initialKeyword={searchParams.get("keyword") || undefined} initialMode={searchParams.get("auditMode") === "nationwide" ? "nationwide" : "maps"} compact /></span>
              <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => setShowTestOverride(v => !v)} title={t("demoSite.testPhoneOverride")} aria-label={t("demoSite.testPhoneOverride")}><Phone className="h-3 w-3" /></Button>
              <span className="hidden shrink-0 lg:block"><LanguageSwitcher variant="full" className="h-8" /></span>
              <Button asChild size="sm" className="h-8 shrink-0 text-xs"><a href="/plans" target="_blank" rel="noopener noreferrer"><span className="sm:hidden">{t("demoSite.installShort")}</span><span className="hidden sm:inline">{t("demoSite.installLong")}</span><ExternalLink className="ml-1 h-3 w-3" /></a></Button>
            </div>
          </div>
        </div>

        {/* Test phone override panel */}
        {showTestOverride && (
          <div className="pointer-events-auto absolute left-1/2 top-full mt-2 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-xl backdrop-blur-xl">
            <label className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-1.5">
              {t("demoSite.transferTestLabel")}
            </label>
            <input
              type="tel"
              value={testPhoneOverride}
              onChange={(e) => setTestPhoneOverride(e.target.value)}
              placeholder="+1 (555) 123-4567"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50 focus:outline-none"
            />
            <p className="mt-1.5 text-[10px] text-muted-foreground">
              {testPhoneOverride && isLikelyCallablePhoneNumber(testPhoneOverride)
                ? t("demoSite.transferWillGo", { number: normalizePhoneNumber(testPhoneOverride) })
                : testPhoneOverride
                  ? t("demoSite.transferInvalid")
                  : rawFollowUpPhone
                    ? t("demoSite.transferDefault", { number: rawFollowUpPhone })
                    : t("demoSite.transferDefaultNone")}
            </p>
          </div>
        )}
      </header>
      )}

      {/* Website — iframe first, screenshot fallback. On the consent-covered
          route the order inverts: covered live view first, raw iframe only
          as the last resort once the covered view has failed. */}
      {hasAnyPreview && !isClientDemo && <DemoWatermark />}
      <div className="relative" style={{ minHeight: `calc(100dvh - ${barHeight}px)` }}>
        {/* While the verification gate waits, the prospect's site stays visible but blurred and inert behind the bright widget. */}
        <div className={gatePhase === "waiting" ? "pointer-events-none select-none blur-[6px]" : undefined}>
        {/* Captured-HTML mirror (mirror routes only): the prospect's
            homepage as real markup from our own hosting — responsive,
            selectable text, menu links opening the live site. Sandboxed
            without scripts: the mirror is a presentation surface, not
            the site's live backend (their search, consent system and
            forms do not run in it, by design). */}
        {hasMirror && mirrorUrl && (
          <iframe
            src={mirrorUrl}
            className="w-full border-0"
            style={{ height: `calc(100dvh - ${barHeight}px)`, minHeight: 320 }}
            title={t("demoSite.siteTitle", { name: siteName })}
            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            onLoad={() => {
              setHasMirrorLoaded(true);
            }}
          />
        )}
        {canRenderInlineIframe && (
          <iframe
            src={livePreviewUrl}
            className="w-full border-0"
            style={{ height: `calc(100dvh - ${barHeight}px)`, minHeight: 320 }}
            title={t("demoSite.siteTitle", { name: siteName })}
            onLoad={() => {
              setHasIframeLoaded(true);
            }}
            onError={() => {
              setIframeBlocked(true);
              setIframeFailureMode("blocked");
            }}
          />
        )}
        {/* Iframe blocked → try Browserbase live view, then screenshot fallback.
            The consent-covered route renders through this same container:
            the banner-free screenshot is the interim visual and the covered
            live view fades in over it. Once the covered view has failed and
            the last-resort raw iframe has loaded, the container steps aside
            (!hasIframeLoaded) so no empty full-height block trails the page. */}
        {(requiresBrowserFallback || shouldShowScreenshotFallback || forceCoveredView || (consentCoveredRoute && !hasIframeLoaded)) && (
          <div className="relative min-h-[calc(100dvh-4.5rem)]">
            {shouldShowScreenshotFallback && screenshotSrc && (
              <div className="relative mx-auto w-full max-w-[1600px]">
                <img
                  src={screenshotSrc}
                  alt={`${siteName} website`}
                  className="block h-auto w-full"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  draggable={false}
                  onLoad={() => {
                    setHasScreenshotLoaded(true);
                    setHasScreenshotFailed(false);
                  }}
                  onError={() => {
                    setHasScreenshotLoaded(false);
                    // A lesser responsive variant failing (e.g. an
                    // empty stored tablet capture) retries with the
                    // desktop screenshot; only the final variant's
                    // failure marks the screenshot failed.
                    if (isFinalScreenshotVariant) {
                      setHasScreenshotFailed(true);
                    } else if (responsiveScreenshotSrc) {
                      setBrokenScreenshotSrc(responsiveScreenshotSrc);
                    }
                  }}
                />
              </div>
            )}

            {(requiresBrowserFallback || consentCoveredRoute || forceCoveredView) && liveViewUrl && !isGeneratedScreenshot && (consentCoveredRoute || !hasScreenshotAsset || hasScreenshotFailed) && (
              <iframe
                src={liveViewUrl}
                className={`absolute inset-0 h-full w-full border-0 transition-opacity duration-300 ${hasLiveViewLoaded ? "opacity-100" : "opacity-0"}`}
                style={{ height: `calc(100dvh - ${barHeight}px)`, minHeight: 320 }}
                title={t("demoSite.siteLiveTitle", { name: siteName })}
                allow="clipboard-read; clipboard-write"
                onLoad={() => setHasLiveViewLoaded(true)}
                onError={() => setLiveViewFailed(true)}
              />
            )}
          </div>
        )}

        {isScanPreviewReady && (
          <ScanFallbackPreview leadData={leadData} siteName={siteName} homepageUrl={homepageUrl} />
        )}

        {!isPreviewLoading && !isPreviewAvailable && !isScanPreviewReady && (
          <div className="absolute inset-0 flex items-center justify-center bg-muted/40 px-4 text-center">
            <div className="w-full max-w-lg rounded-[1.75rem] border border-border bg-card/95 p-6 shadow-xl sm:p-8">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-primary">
                {isWebsiteUnreachable ? t("demoSite.statusUnavailable") : isScanFailed ? t("demoSite.statusScanFailed") : t("demoSite.statusPreviewUnavailable")}
              </p>
              <h2 className="mt-3 text-2xl font-semibold text-foreground sm:text-3xl">
                {isWebsiteUnreachable
                  ? t("demoSite.unreachableTitle")
                  : isScanFailed
                    ? t("demoSite.scanFailedTitle")
                    : t("demoSite.renderFailedTitle")}
              </h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {isScanFailed ? (
                  <>
                    {t("demoSite.scanFailedBody1a")}<strong>{homepageUrl}</strong>{t("demoSite.scanFailedBody1b")}
                    <br /><br />
                    {t("demoSite.scanFailedBody2a")}<strong>{t("demoSite.scanFailedStrong")}</strong>{t("demoSite.scanFailedBody2b")}
                    <br /><br />
                    {t("demoSite.scanFailedBody3")}
                  </>
                ) : isWebsiteUnreachable ? (
                  t("demoSite.unreachableBody")
                ) : (
                  t("demoSite.renderFailedBody")
                )}
              </p>
              <div className="mt-4 rounded-2xl border border-border bg-background/80 p-4 text-left">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">{t("demoSite.websiteUrlLabel")}</p>
                <p className="mt-2 break-all text-sm font-medium text-foreground">{homepageUrl}</p>
              </div>
              {(leadData.title || leadData.description) && (
                <div className="mt-4 rounded-2xl border border-border bg-background/80 p-4 text-left">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">{t("demoSite.scanResultLabel")}</p>
                  <p className="mt-2 text-sm font-semibold text-foreground">{leadData.title || siteName}</p>
                  {leadData.description && (
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{leadData.description}</p>
                  )}
                </div>
              )}
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
                <button
                  onClick={() => navigate("/try-demo")}
                  className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  {t("demoSite.tryAnother")}
                </button>
                <button
                  onClick={handleBack}
                  className="inline-flex items-center justify-center rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  {t("demoSite.back")}
                </button>
                <a
                  href={homepageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  {isWebsiteUnreachable ? t("demoSite.trySiteAnyway") : t("demoSite.openSite")}
                </a>
              </div>
            </div>
          </div>
        )}

        </div>

        {/* Client demos get the pinned fast-reveal treatment too
            (2026-12-19): they are pre-built showcases (stored record +
            static mirror/screenshot), so once a preview exists the
            curtain lifts and the widget carries its own connecting
            state — holding the full-screen curtain on the voice
            prewarm (network + session minting on the visitor's phone)
            can stall a ready demo indefinitely. */}
        {shouldHoldLoadingOverlay(isPreviewLoading, hasAnyPreview, assistantReady, isPinnedExample || isClientDemo) && <DemoLoadingState websiteUrl={homepageUrl} businessName={siteName} overlay language={detectedSiteLocale ?? undefined} />}

        {/* ===== Local Google Maps Geo-Grid Blind-Spot Diagnostic ===== */}
        {hasAnyPreview && !isClientDemo && (
          <GeoGridWidget
            businessName={siteName}
            websiteUrl={homepageUrl}
            defaultKeyword={leadData.niche && leadData.niche !== "general" ? `${leadData.niche} near me` : ""}
            onVoiceCall={() => { setVoiceOpen(true); }}
            onBookCall={() => navigate("/#pricing")}
          />
        )}

        {/* ADMIN — LIVE TRANSFER (2026-12-03): platform admins only.
            A small amber pill fixed at the viewport's top-left — the
            corner the always-on panel used to occupy — invokes the
            panel, which opens directly under it; neither renders for
            visitors or clients, and the clean client-demo
            presentation is untouched for everyone else. */}
        {hasAnyPreview && isPlatformAdmin && (
          <div className="fixed left-3 top-3 z-50 flex flex-col items-start gap-2 sm:left-4 sm:top-4">
            <button
              type="button"
              onClick={() => setTransferPanelOpen((open) => !open)}
              aria-expanded={transferPanelOpen}
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-amber-400 bg-amber-50/95 px-3 py-1.5 text-xs font-bold text-amber-900 shadow-lg backdrop-blur transition-colors hover:bg-amber-100"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Admin — live transfer
            </button>
            {transferPanelOpen && (
              <AdminTransferOverridePanel
                appliedOverride={transferOverride}
                onApply={applyTransferOverride}
                onCancel={() => setTransferPanelOpen(false)}
              />
            )}
          </div>
        )}

        {hasAnyPreview && (
        <Fragment key={`admin-transfer-restart-${transferRestartEpoch}`}>
        <AspenDemoWidget
          // Keyed on the NORMALIZED homepage URL, not the raw stored
          // websiteUrl: a record merge that only changed the URL's
          // spelling (trailing slash, tracking params) used to remount
          // the whole widget and reset the live session (2026-11-14).
          key={homepageUrl + (gateRequested ? `:${gatePhase}` : "")}
          businessName={siteName}
          businessNiche={leadData.niche || "general"}
          websiteUrl={homepageUrl}
          businessInfo={leadData.websiteContent || leadData.description || ""}
          ownerName={followUpName}
          callerName={isClientDemo ? undefined : knownCallerName}
          callerEmail={isClientDemo ? undefined : knownCallerEmail}
          callerPhone={isClientDemo ? undefined : knownCallerPhone}
          leadId={leadData.leadId || leadIdParam || undefined}
          prospectId={leadData.prospectId || prospectIdParam || undefined}
          framePosition={clientDemoPosition(clientDemo)}
          voiceRequested={voiceOpen}
          onClosed={() => setVoiceOpen(false)}
          onAssistantReady={() => setAssistantReady(true)}
          verification={gatePhase === "waiting" ? "pending" : gatePhase === "verified" ? "verified" : undefined}
          invite={inviteRequested}
          sample={sampleRequested}
          clientDemo={isClientDemo}
          lean={leanRequested}
          transferOverride={transferOverride}
          onUserTranscript={gateRequested ? handleGateTranscript : undefined}
          gateWaiting={gateWaiting}
          detectedSiteLanguage={detectedSiteLocale ?? undefined}
        />
        </Fragment>
        )}

        {/* Verified Demo Gate — the reveal-moment code card, bright over the blurred site */}
        {gatePhase === "waiting" && hasAnyPreview && leadData.leadId && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-start justify-center overflow-y-auto px-3 pt-24 sm:pt-28">
            <div className="pointer-events-auto w-full max-w-md">
              <DemoVerificationGate
                leadId={leadData.leadId}
                businessName={siteName}
                channel={gateChannelParam}
                maskedTarget={searchParams.get("gateTarget") || maskGateEmail(leadData.email)}
                websiteUrl={homepageUrl}
                dictatedCode={dictatedCode}
                onVerified={() => { setGatePhase("verified"); clearDemoResume(); }}
                onSampleDemo={startSampleDemo}
                onWaitingChange={setGateWaiting}
              />
            </div>
          </div>
        )}

      </div>

    </div>
  );
};

export default DemoSite;
