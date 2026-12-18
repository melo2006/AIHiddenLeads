import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { preloadVoiceIdentity } from '@/lib/voicePreload';
import type { VideoAvatar } from '../../../../supabase/functions/_shared/video-avatar';
import GeminiConversation, { type GeminiShellControls, type GeminiShellState } from '@/components/GeminiConversation';
import ChatWidget from './ChatWidget';
import DraggableFloating from './DraggableFloating';
import FloatingPersonFrame, { AspenModeToggle, AspenWindowControls, type Stage3Controls } from '@/components/FloatingPersonFrame';
import AssistantErrorBoundary from '@/components/AssistantErrorBoundary';
import AspenSalesActions from '@/components/AspenSalesActions';
import { matchingAspenVideo } from '@/lib/aspenFace';
import { PersonPortrait } from '@/components/FloatingPersonFrame';
import { PERSONAS } from '../../../../supabase/functions/_shared/personas';
import type { ClientDemoPosition } from '@/lib/clientDemoRoutes';
import type { TransferOverride } from '@/lib/adminTransferOverride';
import { presenterForExampleLeadId } from '@/data/realtorExamplePinnedLeads';
import { examplePackForSiteUrl } from '@/data/realtorExampleListings';
import { presenterPortraitImage } from '@/lib/simliFaceCatalog';

/** Presenter chat knowledge (2026-11-14): the typed chat on a pinned
 *  example demo gets the example's listings pack as a compact digest —
 *  the same client-canonical pack gemini-session stamps into the VOICE
 *  session server-side (parity-tested copies). Without it the typed
 *  chat knew only the bare website scan while the voice demo led with
 *  the listings. Returns undefined when the demo site has no pack. */
function presenterChatKnowledge(websiteUrl: string | undefined): string | undefined {
  const pack = websiteUrl ? examplePackForSiteUrl(websiteUrl) : null;
  if (!pack) return undefined;
  const lines = pack.listings.slice(0, 8).map((listing) => {
    const specs = [
      listing.beds ? `${listing.beds} bed` : null,
      listing.baths ? `${listing.baths} bath` : null,
      listing.sqft ? `${listing.sqft.toLocaleString('en-US')} sq ft` : null,
      listing.price ? `$${listing.price.toLocaleString('en-US')}` : null,
    ].filter(Boolean).join(', ');
    return `- ${listing.descriptor}${specs ? ` (${specs})` : ''} — ${listing.tagline}`;
  });
  return lines.length ? lines.join('\n') : undefined;
}

/** A presenter's still portrait: the catalogue image keyed by the
 *  persona registry's own portraitFaceId (Frank batch pattern —
 *  covers every solo presenter, Frank and the ladies alike), via the
 *  cutout-aware resolver so the new personas float on a transparent
 *  background like Aspen instead of a solid studio-photo box. */
const presenterPortraitFor = (presenter: keyof typeof PERSONAS): string | undefined =>
  presenterPortraitImage(PERSONAS[presenter].portraitFaceId);

type Props = React.ComponentProps<typeof ChatWidget> & {
  voiceRequested?: boolean;
  /** Which bottom corner the frame seats in. Default bottom-right
   * (the regular /demo seat); client demo routes whose prospect site
   * already carries a bottom-right widget pass 'bottom-left'. */
  framePosition?: ClientDemoPosition;
  onClosed: () => void;
  onAssistantReady?: () => void;
  /** Verified Demo Gate: session phase forwarded to gemini-session ('pending' = Act 1 host phase). */
  verification?: 'pending' | 'verified';
  /** Cold-email invite arrival: forwarded to gemini-session, which honors it only when the lead's invite arrival was stamped server-side (invite host phase instead of the code gate). */
  invite?: boolean;
  /** One-click example sample (Batch 2): forwarded to gemini-session, which honors it only when the lead's stored site URL matches one of the 14 known example sites. */
  sample?: boolean;
  /** Client demo routes (/clients/:clientSlug): forwarded to gemini-session, which composes the session in INSTALLED MODE — the business's own receptionist, no sales layer. */
  clientDemo?: boolean;
  /** Lean Aspen A/B (2026-12-03): forwarded to gemini-session, which composes the minimal-prompt Aspen variant when the demo page URL carries lean=1. */
  lean?: boolean;
  /** Admin live-transfer override (2026-12-03): set only by DemoSite's admin-only panel; forwarded to gemini-session at mint, which honors it ONLY for a verified platform admin. Undefined for everyone else. */
  transferOverride?: TransferOverride;
  /** Finalized visitor transcript lines (the gate listens for a spoken code). */
  onUserTranscript?: (text: string) => void;
  /** While the gate waits for the code, her live video pauses to the static portrait; the session stays mounted and alive underneath. */
  gateWaiting?: boolean;
};
function AspenDemoWidgetContent({ voiceRequested = false, framePosition = 'bottom-right', onClosed, onAssistantReady, verification, invite, sample, clientDemo, lean, transferOverride, onUserTranscript, gateWaiting = false, ...chatProps }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  // The first conversation is prepared live (silently) while the demo loads; later reopenings start normally.
  const [hasOpened, setHasOpened] = useState(false);
  const [prewarm, setPrewarm] = useState(true);
  const [identityLoaded, setIdentityLoaded] = useState(false);
  const [mode, setMode] = useState<'voice' | 'chat'>('voice');
  const [chatVisited, setChatVisited] = useState(false);
  const [recommendedPlan, setRecommendedPlan] = useState<string | null>(null);
  const [videoAvatar, setVideoAvatar] = useState<VideoAvatar | undefined>();
  // Client-demo identity (2026-12-11): the lead's own demo-agent
  // identity when it fronts a DIFFERENT presenter than the homepage
  // Aspen (Sara for EMD Serono) — her name, portrait and video
  // settings then drive the frame. Null on every other surface.
  const [leadIdentity, setLeadIdentity] = useState<{ name: string; avatarUrl: string; videoAvatar?: VideoAvatar } | null>(null);
  // Stage 3 shell wiring (declared early: close() clears the snapshot).
  const shellControlsRef = useRef<GeminiShellControls | null>(null);
  const [shellState, setShellState] = useState<GeminiShellState | null>(null);
  // End-of-chat copy pop-up (chat-fix5): the typed chat registers a
  // close guard here; close() consults it first — a TRUE return
  // means the chat intercepted the close with its pop-up and the
  // panel stays open until the pop-up resolves back through close().
  // Minimize never consults it.
  const chatCloseGuardRef = useRef<(() => boolean) | null>(null);
  useEffect(() => { let active = true; void (async () => {
    const home = await preloadVoiceIdentity();
    if (!active) return;
    // CLIENT DEMO IDENTITY (2026-12-11): on a client route, the
    // lead's OWN demo-agent identity wins when it fronts a different
    // presenter than the homepage Aspen (a different name or a
    // different video face) — the same draft gemini-session composes
    // the session from and simli-avatar resolves the face from. A
    // lead with no demo agent, or one fronted by Aspen herself
    // (Pro Car), keeps the homepage identity exactly as before:
    // same name, same portrait assets, same video settings.
    if (clientDemo && chatProps.leadId) {
      const lead = await preloadVoiceIdentity(undefined, chatProps.leadId);
      if (!active) return;
      if (lead && (lead.name !== home?.name || lead.videoAvatar?.faceId !== home?.videoAvatar?.faceId)) {
        setLeadIdentity(lead); setVideoAvatar(lead.videoAvatar); setIdentityLoaded(true); return;
      }
    }
    setVideoAvatar(home?.videoAvatar); setIdentityLoaded(true);
  })().catch(() => { if (active) setIdentityLoaded(true); }); return () => { active = false; }; }, []);
  // Never hold the website more than 25s, even if preparation stalls.
  useEffect(() => { const t = window.setTimeout(() => onAssistantReady?.(), 25000); return () => window.clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (voiceRequested) { setHasOpened(true); setMinimized(false); } }, [voiceRequested]);
  const expanded = open || voiceRequested;
  const minimize = () => { setOpen(false); setMinimized(true); onClosed(); };
  const close = () => { if (chatCloseGuardRef.current?.()) return; minimize(); setHasOpened(false); setPrewarm(false); setShellState(null); };
  const mounted = hasOpened || (prewarm && identityLoaded);
  // Example presenter (Frank batch, 2026-11-13): a sample session on
  // a pinned example lead with a presenter is fronted by him from the
  // very first frame — the launcher bubble, the frame name and the
  // conversation's still portrait carry the presenter, not Aspen.
  // Derived synchronously from the leadId (server authorizes the
  // session + face against its own map copy regardless).
  const presenter = sample ? presenterForExampleLeadId(chatProps.leadId) : null;
  const presenterName = presenter ? PERSONAS[presenter].displayName : undefined;
  const presenterPortrait = presenter ? presenterPortraitFor(presenter) : undefined;
  // The client-demo identity supplies the frame name + still
  // portrait the same way a pinned presenter does (a presenter still
  // wins — the two never coexist: presenters are sample-path only,
  // the lead identity is client-route only). The portrait is the
  // identity's own photo when it carries one, else the catalogue
  // still for its video face (the presenter pattern).
  const demoName = presenterName ?? (leadIdentity?.name || undefined);
  const demoPortrait = presenterPortrait ?? (leadIdentity ? (leadIdentity.avatarUrl || presenterPortraitImage(leadIdentity.videoAvatar?.faceId)) : undefined);
  const presenterKnowledge = presenter ? presenterChatKnowledge(chatProps.websiteUrl) : undefined;
  // Typed-chat identity (Palmetto fix, 2026-12-16): the chat must
  // front the SAME presenter as the frame and the voice demo. The
  // sample path resolves its presenter synchronously above; a client
  // demo's presenter arrives as the lead identity (Frank for
  // Palmetto, Sara for EMD) — until today that identity drove the
  // frame and the voice session but was never handed to ChatWidget,
  // so the typed chat defaulted to Aspen and answered as Aspen
  // ("I'm Aspen, your AI assistant here at Palmetto Premium Cigars")
  // while Frank fronted the page. A lead whose identity IS the
  // homepage Aspen (Pro Car) never sets leadIdentity, so its chat
  // keeps the Aspen default exactly as before.
  const chatPresenterName = presenterName ?? (clientDemo ? (leadIdentity?.name || undefined) : undefined);
  // Stage 3 (minimized while talking): the frame's slim bar drives the live
  // Gemini session through its shell command surface.
  const stage3: Stage3Controls | undefined = mode === 'voice' && shellState && (shellState.live || shellState.suspended) ? {
    suspended: shellState.suspended,
    muted: shellState.muted,
    speakerMuted: shellState.speakerMuted,
    hasReplay: shellState.hasReplay,
    replaying: shellState.replaying,
    onToggleSuspend: () => { if (shellState.suspended) shellControlsRef.current?.resume(); else shellControlsRef.current?.suspend(); },
    onEnd: close,
    onToggleMic: () => shellControlsRef.current?.toggleMic(),
    onToggleSpeaker: () => shellControlsRef.current?.toggleSpeaker(),
    onReplay: () => shellControlsRef.current?.replay(),
  } : undefined;
  return <DraggableFloating initialX={12} initialY={12} anchorRight={framePosition === 'bottom-right'} anchorBottom resetKey={expanded ? 'open' : 'closed'} dragHandlePlacement={expanded ? 'chest' : minimized ? 'top' : 'below'}>
    <FloatingPersonFrame name={demoName} avatarUrl={demoPortrait} open={expanded} minimized={minimized} mode={mode} onOpen={() => { setHasOpened(true); setMinimized(false); setOpen(true); }} onMinimize={minimize} onClose={close} onMode={next => { setMode(next); if (next === 'chat') setChatVisited(true); }} keepRendered={prewarm} stage3={stage3} inviteArrival={!!invite} focus={mode === 'voice' ? (shellState?.focus ?? false) : false}>
      {mounted && mode === 'voice' && <>
        {gateWaiting && <div className="aspen-panel flex flex-col items-center gap-2 px-4 py-3 text-center" role="status">
          <div className="h-20 w-20 overflow-hidden rounded-full border border-primary/50">
            <PersonPortrait animated={false} />
          </div>
          <p className="text-xs font-medium text-foreground">{t("gate.waitingTitle")}</p>
          <p className="text-[11px] leading-snug text-muted-foreground">{t("gate.waitingBody")}</p>
        </div>}
        <div className={gateWaiting ? 'hidden' : 'flex min-h-0 flex-1 flex-col'} aria-hidden={gateWaiting || undefined}>
          <GeminiConversation compact faceFirst avatarInline autoStart={expanded} consentOnOpen={expanded} prewarm={prewarm} onPrewarmed={() => onAssistantReady?.()} leadId={chatProps.leadId} prospectId={chatProps.prospectId} name={demoName} avatarUrl={demoPortrait} visitorName={chatProps.callerName} onRecommendedPlan={setRecommendedPlan} videoAvatar={matchingAspenVideo(videoAvatar)} verification={verification} invite={invite} sample={sample} clientDemo={clientDemo} lean={lean} transferOverride={transferOverride} onUserTranscript={onUserTranscript} shellControlsRef={shellControlsRef} onShellState={setShellState} belowAvatar={<AspenModeToggle compact mode={mode} onMode={next => { setMode(next); if (next === 'chat') setChatVisited(true); }} />} windowControls={<AspenWindowControls onMinimize={minimize} onClose={close} />} />
        </div>
      </>}
      {chatVisited && <div className={mode === 'chat' ? 'aspen-panel min-h-80 overflow-hidden rounded-lg border border-border bg-card' : 'hidden'}><div className="aspen-chat-content"><ChatWidget {...chatProps} presenterName={chatPresenterName} presenterKnowledge={presenterKnowledge} embedded active={expanded && mode === 'chat'} memoryKey="homepage" onVoiceMode={() => setMode('voice')} closeGuardRef={chatCloseGuardRef} onRequestClose={close} /></div></div>}
      <div className="aspen-sales-actions"><AspenSalesActions plan={recommendedPlan} /></div>
    </FloatingPersonFrame>
  </DraggableFloating>;
}
export default function AspenDemoWidget(props:Props){return <AssistantErrorBoundary><AspenDemoWidgetContent {...props}/></AssistantErrorBoundary>;}