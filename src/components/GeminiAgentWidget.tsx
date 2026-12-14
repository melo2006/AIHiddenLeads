import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from "react-i18next";
import GeminiConversation, { type GeminiShellControls, type GeminiShellState } from './GeminiConversation';
import DraggableFloating from '@/components/landing/demo-results/DraggableFloating';
import { preloadVoiceIdentity } from '@/lib/voicePreload';
import ChatWidget from '@/components/landing/demo-results/ChatWidget';
import AspenSalesActions from '@/components/AspenSalesActions';
import FloatingPersonFrame, { AspenModeToggle, AspenWindowControls, type Stage3Controls } from '@/components/FloatingPersonFrame';
import { matchingAspenVideo } from '@/lib/aspenFace';
import { SIMLI_FACE_CATALOG, presenterPortraitImage } from '@/lib/simliFaceCatalog';
import { ALEX_FACE_ID } from '../../supabase/functions/_shared/alex-guide';
import { BLACK_PROFESSIONAL_LADY_FACE_ID, DIEGO_FACE_ID, FRANK_FACE_ID, JAMES_FACE_ID, LATINA_FACE_ID, SARA_FACE_ID } from '../../supabase/functions/_shared/personas';
import type { PersonaId } from '@/lib/personaSwap';

import WhatsAppFloatingButton from '@/components/WhatsAppFloatingButton';
import { WHATSAPP_BUTTON_ENABLED } from '@/lib/whatsapp';
import { themeVariables, type WidgetTheme } from '../../supabase/functions/_shared/widget-theme';
import type { VideoAvatar } from '../../supabase/functions/_shared/video-avatar';

interface Props { agentId?: string; leadId?: string; prospectId?: string; businessName?: string; callerName?: string; onClose?: () => void; floating?: boolean; autoStart?: boolean; /** 'alex' renders the platform setup guide (Alex — Support Specialist, Lukas face) instead of a tenant agent; mounted only inside the setup wizard. */ guide?: 'alex'; /** 'help' marks the /help mount so the server gives Alex his support greeting; setup mounts leave it unset. */ guideSurface?: 'help' | 'setup'; }
export const ALEX_GUIDE_LABEL = 'Alex — Support Specialist';
const alexPortrait = SIMLI_FACE_CATALOG.find(f => f.id === ALEX_FACE_ID)?.image;
const saraPortrait = presenterPortraitImage(SARA_FACE_ID);
const frankPortrait = presenterPortraitImage(FRANK_FACE_ID);
const latinaPortrait = presenterPortraitImage(LATINA_FACE_ID);
const blackProfessionalLadyPortrait = presenterPortraitImage(BLACK_PROFESSIONAL_LADY_FACE_ID);
const jamesPortrait = presenterPortraitImage(JAMES_FACE_ID);
const diegoPortrait = presenterPortraitImage(DIEGO_FACE_ID);
const alexVideoAvatar: VideoAvatar = { enabled: true, provider: 'simli', faceId: ALEX_FACE_ID, position: 'bottom-right', size: 200, shape: 'circle' };
export default function GeminiAgentWidget({ agentId, leadId, prospectId, businessName, callerName, onClose, floating = false, autoStart = false, guide, guideSurface }: Props) {
 const { t } = useTranslation();
 const isGuide = guide === 'alex';
 const [open,setOpen]=useState(!floating);
 const [hasOpened,setHasOpened]=useState(!floating);
 const [clickedOpen,setClickedOpen]=useState(false);
 const [minimized,setMinimized]=useState(false);
 const [mode,setMode]=useState<'voice'|'chat'>('voice');
 const [chatVisited,setChatVisited]=useState(false);
 const [recommendedPlan,setRecommendedPlan]=useState<string|null>(null);
 const [identity,setIdentity]=useState<{id?:string;name:string;businessName:string;avatarUrl:string;theme?:WidgetTheme;videoAvatar?:VideoAvatar}>({name:'Aspen',businessName:businessName||'AI Hidden Leads',avatarUrl:''});
 const [identityReady,setIdentityReady]=useState(false);
 useEffect(()=>{if(isGuide){setIdentity({name:'Alex',businessName:'AI Hidden Leads',avatarUrl:alexPortrait || '',videoAvatar:alexVideoAvatar});setIdentityReady(true);return;}let active=true;setIdentityReady(false);void preloadVoiceIdentity(agentId).then(data=>{if(!active)return;if(data?.name){setIdentity({...data,businessName:businessName||data.businessName});setIdentityReady(true);}});return()=>{active=false;};},[agentId,leadId,prospectId,businessName,isGuide]);
 const [prewarm,setPrewarm]=useState(floating && !agentId && !isGuide);
 const openWidget=()=>{setHasOpened(true);setClickedOpen(true);setMinimized(false);setOpen(true);};
 useEffect(()=>{if(agentId || isGuide || !floating)return;const show=(event:Event)=>{const detail=(event as CustomEvent).detail;const next=detail?.mode==='chat'?'chat':'voice';setMode(next);setChatVisited(next==='chat');setHasOpened(true);setClickedOpen(detail?.start===true);setMinimized(false);setOpen(true);
 // Dead-button fix (2026-12-14, Ron's /demo report): a
 // start=true launcher event on an ALREADY-OPEN panel whose
 // session dropped ("Press play to reconnect") used to only
 // re-fire "open" — nothing reconnected. Forward it to the
 // conversation's restart (the play button's own action)
 // whenever the published state says the session is waiting
 // on reconnect. A fresh open has no such state (autoStart
 // owns it), and a live/connecting session ignores restart.
 if(detail?.start===true && shellStateRef.current?.needsReconnect){shellControlsRef.current?.restart();}
 };window.addEventListener('open-homepage-aspen',show);return()=>window.removeEventListener('open-homepage-aspen',show);},[agentId,floating]);
 // Guide mode (Alex) passes its own Lukas portrait through: without this the
 // frame and the pre-live portrait fall back to Aspen's assets. The tenant
 // (agentId) and platform Aspen (no agentId) paths keep their semantics —
 // a tenant record's avatarUrl ('' = mic icon) and undefined = Aspen assets.
 // Avatar swap (Stage 1): the shell identity follows the ACTIVE persona.
 // Null until the conversation reports a swap (only possible when the
 // server flag is on) — every existing path renders identity.* exactly
 // as before; a swap swaps name + portrait, and persona → Aspen restores
 // the loaded tenant/platform identity.
 const [activePersona,setActivePersona]=useState<{id:PersonaId;name:string;avatarUrl?:string}|null>(null);
 const handlePersonaChange=(p:{id:PersonaId;displayName:string})=>{
   if(p.id==='aspen'){setActivePersona(null);return;}
   const avatarUrl = p.id==='sara' ? saraPortrait : p.id==='alex' ? alexPortrait : p.id==='frank' ? frankPortrait : p.id==='latina' ? latinaPortrait : p.id==='black-professional-lady' ? blackProfessionalLadyPortrait : p.id==='james' ? jamesPortrait : p.id==='diego' ? diegoPortrait : undefined;
   setActivePersona({id:p.id,name:p.displayName,avatarUrl});
 };
 const displayName = activePersona?.name ?? identity.name;
 const faceUrl = isGuide ? (identity.avatarUrl || undefined) : agentId ? identity.avatarUrl : undefined;
  const displayFaceUrl = activePersona ? (activePersona.avatarUrl || undefined) : faceUrl;
  // Stage 3 (minimized while talking): the frame's slim bar drives the live
 // Gemini session through its shell command surface.
 const shellControlsRef = useRef<GeminiShellControls | null>(null);
 const [shellState, setShellState] = useState<GeminiShellState | null>(null);
 // Synchronous mirror of the shell state for event handlers
 // (the open-homepage-aspen listener below must read the
 // CURRENT state inside the event, not a render closure).
 const shellStateRef = useRef<GeminiShellState | null>(null);
 const publishShellState = (next: GeminiShellState | null) => { shellStateRef.current = next; setShellState(next); };
 // End-of-chat copy pop-up (chat-fix5): the typed chat registers a
 // close guard here; closeAssistant() consults it first — a TRUE
 // return means the chat intercepted the close with its pop-up and
 // the panel stays open until the pop-up resolves back through
 // closeAssistant(). Minimize never consults it.
 const chatCloseGuardRef = useRef<(() => boolean) | null>(null);
 const closeAssistant=()=>{if(chatCloseGuardRef.current?.())return;setOpen(false);setMinimized(true);setHasOpened(false);setClickedOpen(false);setPrewarm(false);publishShellState(null);};
 const stage3: Stage3Controls | undefined = mode === 'voice' && shellState && (shellState.live || shellState.suspended) ? {
   suspended: shellState.suspended,
   muted: shellState.muted,
   speakerMuted: shellState.speakerMuted,
   hasReplay: shellState.hasReplay,
   replaying: shellState.replaying,
   onToggleSuspend: () => { if (shellState.suspended) shellControlsRef.current?.resume(); else shellControlsRef.current?.suspend(); },
   onEnd: closeAssistant,
   onToggleMic: () => shellControlsRef.current?.toggleMic(),
   onToggleSpeaker: () => shellControlsRef.current?.toggleSpeaker(),
   onReplay: () => shellControlsRef.current?.replay(),
 } : undefined;
 const changeMode=(next:'voice'|'chat')=>{if(isGuide && next==='chat')return;setMode(next);if(next==='chat')setChatVisited(true);};
 const canPrewarm = prewarm && identityReady && !identity.videoAvatar?.enabled;
 const mounted = hasOpened || canPrewarm;
 const content=<>
  <FloatingPersonFrame name={displayName} avatarUrl={displayFaceUrl} open={open} minimized={minimized} mode={mode} onOpen={openWidget} onMinimize={()=>{setOpen(false);setMinimized(true);}} onClose={closeAssistant} onMode={changeMode} keepRendered={canPrewarm} stage3={stage3} focus={shellState?.focus ?? false}>
   {hasOpened && mode==='voice' && !identityReady && <div className="aspen-voice-panel relative z-10 flex flex-col gap-1 rounded-lg border border-primary/40 bg-card p-2 shadow-lg ring-1 ring-foreground/10"><div data-testid="aspen-control-row" className="flex shrink-0 flex-nowrap items-center gap-1"><AspenModeToggle compact mode={mode} onMode={changeMode} /><div aria-hidden className="flex-1" /><AspenWindowControls onMinimize={()=>{setOpen(false);setMinimized(true);}} onClose={closeAssistant} /></div><p role="status" className="text-xs text-muted-foreground">{t("panel.connecting")}</p></div>}
   {mounted && mode==='voice' && identityReady && <GeminiConversation compact faceFirst avatarUrl={displayFaceUrl} autoStart={clickedOpen || autoStart} consentOnOpen={clickedOpen} prewarm={canPrewarm} agentId={isGuide ? undefined : identity.id || agentId} leadId={leadId} prospectId={prospectId} name={identity.name} visitorName={callerName} onRecommendedPlan={setRecommendedPlan} videoAvatar={isGuide ? identity.videoAvatar : agentId ? identity.videoAvatar : matchingAspenVideo(identity.videoAvatar)} guide={guide} guideSurface={guideSurface} avatarInline shellControlsRef={shellControlsRef} onShellState={publishShellState} onPersonaChange={handlePersonaChange} belowAvatar={<AspenModeToggle compact mode={mode} onMode={changeMode} />} windowControls={<AspenWindowControls onMinimize={()=>{setOpen(false);setMinimized(true);}} onClose={closeAssistant} />} />}
   {chatVisited && <div className={mode==='chat'?'aspen-panel min-h-80 overflow-hidden rounded-lg border border-border bg-card':'hidden'}><div className="aspen-chat-content"><ChatWidget embedded active={open && mode==='chat'} businessName={businessName || identity.businessName} businessNiche="general" websiteUrl={window.location.origin} businessInfo="AI Hidden Leads provides AI voice and chat assistants, B2B lead generation and search growth services. Refer visitors to the current homepage for pricing and package details." callerName={callerName} leadId={leadId} prospectId={prospectId} memoryKey={identity.id || agentId || 'homepage'} onVoiceMode={() => changeMode('voice')} closeGuardRef={chatCloseGuardRef} onRequestClose={closeAssistant} /></div></div>}
   {open && isGuide && <p className="aspen-guide-label text-center text-xs font-semibold text-muted-foreground">{ALEX_GUIDE_LABEL}</p>}
   {!isGuide && (!agentId || leadId || prospectId) && <div className="aspen-sales-actions"><AspenSalesActions plan={recommendedPlan} /></div>}
  </FloatingPersonFrame>
 </>;
 const themedContent=<div style={agentId ? themeVariables(identity.theme) as CSSProperties : undefined}>{content}</div>;
  // WhatsApp Phase 1: the green click-to-chat button rides beside this
 // launcher on public platform surfaces only (not tenant embeds, not
 // the Alex setup guide). It hides while Aspen is open (her panel owns
 // the corner) and during the Stage-3 live bar (which stretches across
 // the corner), so the two never overlap. Config: src/lib/whatsapp.ts.
 const showWhatsAppButton = WHATSAPP_BUTTON_ENABLED && floating && !agentId && !isGuide && !open && !stage3;
 return <>{showWhatsAppButton && <WhatsAppFloatingButton />}<DraggableFloating initialX={12} initialY={12} anchorRight anchorBottom resetKey={open ? 'open' : 'closed'} dragHandlePlacement={open ? 'chest' : minimized ? 'top' : 'below'}>{themedContent}</DraggableFloating></>;
}
