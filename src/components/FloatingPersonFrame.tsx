import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquare, Mic, MicOff, X, Minus, AudioLines, Play, Pause, PhoneOff, RotateCcw, Volume2, VolumeX, Maximize2, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import aspenPortrait from '@/assets/aspen-video-frame-final.webp';
import aspenLiveboxStill from '@/assets/aspen-livebox-stream-frame.webp';
import aspenIdleBeckon from '@/assets/aspen-gemini-loop.webp';

/** Persona name badge (Ron, 2026-11-13): a lower-third style pill at
 * the bottom of the portrait/video area, so visitors know and remember
 * who they are talking to — the panel showed Aspen's / Sara's / Alex's
 * face but never their name. Purely presentational: pointer-events-none
 * and NOT a control (the 2026-11-12 rule stands — no control overlaps
 * her). Callers pass the display name from the same identity/persona
 * config that selects the face and voice (the widget's displayName,
 * which follows persona swaps; PERSONAS[activePersona] inside the
 * conversation), never a hardcoded string. Only the first name shows,
 * matching the shell's existing "Talk to {firstName}" convention.
 * Rendered only inside a positioned (relative) portrait container and
 * only while the panel is open — never on the Stage 1 bubble or the
 * Stage 3 minimized bar. */
export function PersonaNameLabel({ name, variant = 'overlay' }: { name: string; /** 'overlay' = the lower-third pill over the portrait (default, unchanged). 'dock' = the FOCUS VIEW bottom dock: same pill, larger, in flow next to the dock controls (2026-11-14). 'seam' = chat-fix4 (2026-11-16, Ron's redesign): the small pill floats at the lower-LEFT of the portrait, straddling the seam where the portrait meets the panel's top edge ("on her shoulder, on the left") — rendered inside the panel (positioned relative) at its top-left, half above the panel's top border; it is the ONE deliberate overlap in the panel layout. */ variant?: 'overlay' | 'dock' | 'seam' }) {
  const label = name?.trim().split(/\s+/)[0];
  if (!label) return null;
  if (variant === 'seam') {
    return <span data-testid="persona-name-label" aria-hidden="true" className="pointer-events-none absolute left-2 top-0 z-20 -translate-y-1/2">
      <span className="block whitespace-nowrap rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-bold leading-tight tracking-wide text-white shadow-sm backdrop-blur-sm">{label}</span>
    </span>;
  }
  if (variant === 'dock') {
    return <span data-testid="persona-name-label" aria-hidden="true" className="pointer-events-none shrink-0">
      <span className="block whitespace-nowrap rounded-full bg-black/55 px-3.5 py-1 text-sm font-semibold leading-tight tracking-wide text-white shadow-sm backdrop-blur-sm">{label}</span>
    </span>;
  }
  // Overlay placement (Ron, 2026-11-14): LEFT side of the chest, bold —
  // the centred semibold pill read as a floating tag in his annotated
  // screenshot. The 'dock' variant above is the focus-view in-flow pill
  // and is deliberately NOT changed by that order.
  return <span data-testid="persona-name-label" aria-hidden="true" className="pointer-events-none absolute bottom-1.5 left-2 z-20">
    <span className="block whitespace-nowrap rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-bold leading-tight tracking-wide text-white shadow-sm backdrop-blur-sm">{label}</span>
  </span>;
}

export function PersonPortrait({ name = 'Aspen', avatarUrl, animated = true, nameLabel = false, flat = false, stillSrc }: { name?: string; avatarUrl?: string; animated?: boolean; /** Overlay the PersonaNameLabel at the portrait's bottom edge (chat mode + the consent screen). The livebox does NOT pass this: its label is driven by the conversation's active persona and rendered at livebox level, over portrait and live video alike. */ nameLabel?: boolean; /** TRUE transparency (2026-11-14): suppress the portrait backdrop gradient. The gradient is the LIVEBOX still's designed in-frame backdrop (2026-11-11 black-frame fix); every surface where the portrait floats undocked — chat mode above its dock, the voice consent card, the focus view — passes flat so no rectangular backdrop paints over the page. */ flat?: boolean; /** Stream-matched still override (size-match fix, 2026-12-14): a waiting portrait that hands over to the live Simli stream must be framed EXACTLY like that stream, so the face lands at the same size and position in both states. Only the livebox and the voice consent call sites pass this, and only the still measured for the face actually on screen (Aspen: an UNTRANSFORMED frame captured from her real stream — round 2: a geometric re-alignment fitted to a noisy live pool was itself the residual jump; the raw frame measures within ~2 thousandths of the pooled live mean. Frank: his cutout re-composited at the stream's measured geometry, 2026-12-16). When provided it wins over avatarUrl — call sites must therefore pass it ONLY for the face it was measured from; every other surface keeps the default portrait. Never used when the portrait is animated. */ stillSrc?: string }) {
  const src = animated ? (avatarUrl || aspenIdleBeckon) : (stillSrc ?? avatarUrl ?? aspenPortrait);
  const img = <img src={src} alt={name} width={512} height={512} decoding="async" draggable={false} className={`aspen-person-portrait mx-auto object-cover object-top ${animated ? 'aspen-portrait-idle' : ''}${flat ? ' aspen-person-portrait-flat' : ''}`} />;
  if (!nameLabel) return img;
  return <span className="relative block shrink-0">{img}<PersonaNameLabel name={name} /></span>;
}

/** Live-call controls for Stage 3 (minimized while talking), wired by the
 * widget to GeminiConversation's shell command surface. Pause here is the
 * TRUE suspend (socket closed); disconnect ends the conversation. */
export interface Stage3Controls {
  suspended: boolean;
  muted: boolean;
  speakerMuted: boolean;
  hasReplay: boolean;
  replaying: boolean;
  onToggleSuspend: () => void;
  onEnd: () => void;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onReplay: () => void;
}

const barButton = 'flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted';

/** Stage 3 face stack (2026-11-14): the minimized bar's circle shows
 * exactly ONE image at a time — the presenter's REAL moving face while
 * live video is flowing, otherwise her still photo (never the
 * waving-hand idle animation; that belongs to Stage 1, the
 * not-yet-started state). The live media already lives inside this
 * same shell (the conversation stays mounted while minimized):
 * SimliAvatar marks its keyed canvas / raw video with
 * [data-live-face-source], and this canvas mirrors the active one
 * frame by frame, cropped to the circle.
 *
 * DOUBLE-IMAGE FIX (Ron's Publish #52 phone test — "he is
 * superimposing the static picture of himself"): the first version
 * painted the mirror on a TRANSPARENT canvas permanently layered over
 * the still, and cropped it differently from the still's own framing
 * (.aspen-bubble-face zooms 1.5×; the mirror did not). The keyed Simli
 * canvas is transparent everywhere except the face silhouette, so the
 * still showed through all around a differently-scaled live face — a
 * ghostly double face. The stack now enforces the single-image
 * invariant structurally: this component owns BOTH layers, tracks
 * whether frames are actually flowing (a [data-live-face-source] with
 * real dimensions inside this shell), and flips visibility in one
 * render — while frames flow, the still is `invisible` and the mirror
 * carries the opaque bg-primary backdrop; when frames stop (source
 * gone, zero-size, or the image-only fallback), the mirror is
 * `invisible` AND cleared (no stale frame may linger) and the still
 * returns. The mirror's crop also replicates the still's framing
 * exactly (cover-fit at object-position 50% 12%, then the same 1.5×
 * zoom about 50% 30%), so the face does not jump scale when the video
 * takes over or hands back.
 * Sizing: the face circle is 79px — 56px → 66px → 79px, +~20% again
 * at Ron's direction after Publish #52 (the moving face was still too
 * small to read). The bar buttons stay 42px: six 50px buttons beside
 * a 79px face would push the bar past small-phone widths, and 42px
 * already meets this shell's 40px touch-target standard. */
function Stage3LiveFace({ photo }: { photo?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);
  const liveRef = useRef(false);
  useEffect(() => {
    let raf = 0;
    let stopped = false;
    const draw = () => {
      if (stopped) return;
      const canvas = canvasRef.current;
      const shell = canvas?.closest('.aspen-person-shell');
      let flowing = false;
      if (canvas && shell) {
        const candidates = Array.from(shell.querySelectorAll('[data-live-face-source]'));
        // Prefer the keyed canvas (the transparent face); the raw
        // video is the source only when keying is off (its canvas
        // carries the 'hidden' class then).
        const source = candidates.find((el) => el.tagName === 'CANVAS' && !el.classList.contains('hidden'))
          ?? candidates.find((el) => el.tagName === 'VIDEO');
        if (source) {
          const sw = source instanceof HTMLVideoElement ? source.videoWidth : (source as HTMLCanvasElement).width;
          const sh = source instanceof HTMLVideoElement ? source.videoHeight : (source as HTMLCanvasElement).height;
          if (sw > 0 && sh > 0) {
            flowing = true;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              const size = canvas.width;
              // Replicate .aspen-bubble-face: cover-fit at
              // object-position 50% 12%, then scale(1.5) about
              // 50% 30% — the live face lands exactly where the
              // still's face was.
              const cover = Math.max(size / sw, size / sh);
              const dw0 = sw * cover;
              const dh0 = sh * cover;
              const dx0 = (size - dw0) * 0.5;
              const dy0 = (size - dh0) * 0.12;
              const zoom = 1.5;
              const ox = size * 0.5;
              const oy = size * 0.3;
              ctx.drawImage(source as CanvasImageSource, ox + (dx0 - ox) * zoom, oy + (dy0 - oy) * zoom, dw0 * zoom, dh0 * zoom);
            }
          }
        }
      }
      if (flowing !== liveRef.current) {
        liveRef.current = flowing;
        if (!flowing && canvas) {
          // No stale frame may survive the hand-back to the still.
          const ctx = canvas.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        setLive(flowing);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, []);
  return <>
    {photo ? <img src={photo} alt="" draggable={false} data-testid="stage3-still-face" className={`aspen-bubble-face h-full w-full ${live ? 'invisible' : ''}`} /> : <Mic className={`h-6 w-6 ${live ? 'invisible' : ''}`} />}
    <canvas ref={canvasRef} width={158} height={158} data-testid="stage3-live-face" data-live={live ? 'true' : 'false'} aria-hidden="true" className={`absolute inset-0 h-full w-full ${live ? 'bg-primary' : 'invisible'}`} />
  </>;
}

const segmentClass = (active: boolean) => `flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${active ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-transparent text-foreground hover:bg-muted'}`;
const compactSegmentClass = (active: boolean) => `flex h-9 min-w-10 items-center justify-center rounded-full px-2.5 transition-colors ${active ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-transparent text-foreground hover:bg-muted'}`;

/** Voice/Type segmented toggle. Rendered INSIDE the panel, never over
 * the portrait — since chat-fix4 (2026-11-16, Ron's redesign) it sits
 * in the ONE merged control row beside the window controls, in both
 * modes: the frame renders it there in chat mode, and in voice mode
 * the widget passes it into GeminiConversation (belowAvatar), which
 * renders it in the voice panel's merged control row.
 * `compact` (chat-fix4): icon-only segments with localized aria-labels
 * and tooltips — Ron sanctioned icons-only for the merged row; at
 * 360px the labelled toggle plus the CC button plus DRAG/−/X cannot
 * share one line. The deliberate-tap guard below is unchanged. */
export function AspenModeToggle({ mode, onMode, compact = false }: { mode: 'voice' | 'chat'; onMode: (mode: 'voice' | 'chat') => void; compact?: boolean }) {
  const { t } = useTranslation();
  // Ron's rule (2026-11-09, after his Z Fold screenshots): BOTH options stay
  // fully visible in BOTH states. The pill therefore carries its OWN opaque
  // card background (never a translucent wash) and the inactive segment uses
  // full-strength foreground text — a muted/translucent inactive option
  // vanished over the gallery photos behind the floating widget.
  //
  // Deliberate-tap guard (2026-11-14, Ron's phone test: "I've changed to
  // chat version but I did not ask for chat somehow"): switching mode is
  // destructive — it unmounts the live voice session — so a segment only
  // fires on a genuine tap ON that segment. Each press records where the
  // finger landed; a click whose release point travelled more than 10px
  // from the press point was a brush/drag-over, not a choice, and is
  // ignored. Segments are full 40px touch targets for the same reason:
  // the old ~24px-tall segments sat among the window controls Ron was
  // fighting (drag/minimise/close, speaker popover) and were easy to hit
  // by accident. Keyboard activation (no recorded pointer press) always
  // counts as deliberate.
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const handleClick = (next: 'voice' | 'chat') => (event: ReactMouseEvent<HTMLButtonElement>) => {
    const origin = pressOrigin.current;
    pressOrigin.current = null;
    if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10) return;
    onMode(next);
  };
  if (compact) {
    return <div data-testid="aspen-mode-toggle" className="flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-card p-0.5 shadow-md" role="group" aria-label={t("frame.modeAria")}>
      <button type="button" className={compactSegmentClass(mode === 'voice')} aria-pressed={mode === 'voice'} aria-label={t("frame.voice")} title={t("frame.voice")} onPointerDown={(event) => { pressOrigin.current = { x: event.clientX, y: event.clientY }; }} onClick={handleClick('voice')}><AudioLines className="h-4 w-4" /></button>
      <button type="button" className={compactSegmentClass(mode === 'chat')} aria-pressed={mode === 'chat'} aria-label={t("frame.type")} title={t("frame.type")} onPointerDown={(event) => { pressOrigin.current = { x: event.clientX, y: event.clientY }; }} onClick={handleClick('chat')}><MessageSquare className="h-4 w-4" /></button>
    </div>;
  }
  return <div data-testid="aspen-mode-toggle" className="mx-auto flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-card p-1 shadow-md" role="group" aria-label={t("frame.modeAria")}>
    <button type="button" className={segmentClass(mode === 'voice')} aria-pressed={mode === 'voice'} onPointerDown={(event) => { pressOrigin.current = { x: event.clientX, y: event.clientY }; }} onClick={handleClick('voice')}><AudioLines className="h-4 w-4" />{t("frame.voice")}</button>
    <button type="button" className={segmentClass(mode === 'chat')} aria-pressed={mode === 'chat'} onPointerDown={(event) => { pressOrigin.current = { x: event.clientX, y: event.clientY }; }} onClick={handleClick('chat')}><MessageSquare className="h-4 w-4" />{t("frame.type")}</button>
  </div>;
}

/** Window controls — drag handle + dash (–) minimizes WITHOUT ending +
 * X ENDS the conversation — as ONE in-flow row (the historical class name
 * is kept: it began life as the "chest cluster").
 * Panel layout fix (2026-11-12, Ron's circled /agents/realtors
 * screenshot): the row used to be absolutely positioned across the
 * portrait's bottom edge, slicing her torso — "half of her body
 * disappears" behind the buttons. It now renders IN FLOW inside the
 * panel, as the panel's first row below its top border, so the portrait
 * ends cleanly at the panel's top edge and NO control overlaps her:
 * in voice mode the widgets hand this row to GeminiConversation's
 * `windowControls` slot (top of the voice panel card); in chat mode the
 * frame renders it itself, between the portrait and the Voice/Type
 * toggle. The drag button keeps [data-drag-handle]: DraggableFloating
 * delegates dragging to its container, so the handle drags the whole
 * widget from its in-panel home exactly as before. */
export function AspenWindowControls({ onMinimize, onClose }: { onMinimize: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  return <div className="aspen-person-chest-cluster" role="group" aria-label={t("frame.windowAria")}>
    {/* Chat-fix4 (2026-11-16): the DRAG button is icon-only — with its
        8px text label the merged one-line control row (CC + Voice/Type
        + DRAG/−/X) overflowed the 280px voice panel. The grip icon,
        the localized aria-label and the tooltip carry the meaning. */}
    <button type="button" data-drag-handle className="flex h-8 cursor-grab touch-none select-none items-center rounded-full border border-primary/60 bg-background/90 px-2 text-primary shadow-sm backdrop-blur-sm transition-colors hover:bg-secondary active:cursor-grabbing" aria-label={t("frame.dragWidget")} title={t("frame.drag")}>
      <GripVertical className="h-3.5 w-3.5" />
    </button>
    <Button size="icon" variant="secondary" className="h-8 w-8 border border-border bg-background/90 text-foreground" onClick={onMinimize} title={t("frame.minimize")} aria-label={t("frame.minimize")}><Minus className="h-4 w-4" /></Button>
    {/* Button state colours (2026-11-14, Ron-approved spec): × ENDS the
        conversation, so it wears the destructive treatment — red icon +
        red border — instead of matching harmless Minimize (before, the
        only tell was a green vs grey border tint). */}
    <Button size="icon" variant="secondary" className="h-8 w-8 border border-destructive/70 bg-background/90 text-destructive hover:bg-destructive/10" onClick={onClose} title={t("frame.endConversation")} aria-label={t("frame.endConversation")}><X className="h-4 w-4" /></Button>
  </div>;
}

/** Platform rectangle bubble (Stages 1 and 0, platform surfaces only —
 * avatarUrl undefined): the trimmed Gemini-loop rectangle plus its
 * "Tap to talk" / name label, and (2026-12-14 bubble polish, Ron's
 * marked-up phone screenshot) a discreet dash control that collapses
 * the rectangle to a small ROUND head-only button for visitors who
 * want the page back. The dash is a SIBLING of the open button, never
 * nested inside it, so collapsing can never trigger tap-to-talk; the
 * rest of the rectangle still opens the conversation exactly as
 * before. Tapping the round head re-expands the rectangle (it does
 * NOT open the conversation). The head's size/crop live in index.css
 * (.aspen-bubble-head / .aspen-bubble-head-img): desktop/tablet keep
 * the tight face crop (the waving hand stays out of the circle),
 * while phones (≤639px, 2026-12-14 amendment, Ron's live phone test)
 * grow the circle to 92×92 framed WIDE on the same animated loop —
 * whole head, shoulders, the hand entering at bottom-right — with
 * the rectangle's own "Tap to talk" label above it, so the round
 * button never reads as just another chat box. The rectangle's
 * size/crop live in index.css (.aspen-bubble-rect). Collapse state is plain component
 * state in the frame: the rectangle is the default on page load, and
 * the only path into a conversation runs through the expanded
 * rectangle, so Stage 0 always re-appears expanded. */
function RectangleBubble({ photo, collapsed, onCollapse, onExpand, onOpen, buttonTitle, buttonAriaLabel, collapseLabel, expandLabel, collapsedLabel, labelGapClass, shadowClass, label, overlay }: {
  photo?: string; collapsed: boolean; onCollapse: () => void; onExpand: () => void; onOpen: () => void;
  buttonTitle: string; buttonAriaLabel: string; collapseLabel: string; expandLabel: string; collapsedLabel: string;
  labelGapClass: string; shadowClass: string; label: ReactNode; overlay?: ReactNode;
}) {
  if (collapsed) {
    return <span className="flex flex-col items-center gap-1.5">
      {/* Phone-only label (2026-12-14 amendment): the SAME "Tap to
          talk" wording the expanded rectangle carries (frame.tapToTalk),
          riding above the circle so visitors know what the round
          button is for. Hidden at ≥640px — the desktop/tablet
          collapsed state stays exactly as built. The DRAG pill below
          the shell is DraggableFloating's and is untouched. */}
      <span aria-hidden className="w-fit rounded-md bg-card/90 px-2 py-0.5 text-center text-xs font-semibold leading-tight text-foreground shadow-sm min-[640px]:hidden">{collapsedLabel}</span>
      <button type="button" data-testid="aspen-bubble-head" onClick={onExpand} title={expandLabel} aria-label={expandLabel} className="aspen-bubble-head aspen-bubble-pulse flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/60 bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105">
        {photo ? <img src={photo} alt="" draggable={false} className="aspen-bubble-head-img h-full w-full" /> : <Mic className="h-7 w-7" />}
      </button>
    </span>;
  }
  return <span className="relative flex flex-col items-center">
    <Button variant="ghost" onClick={onOpen} title={buttonTitle} aria-label={buttonAriaLabel} className={`flex h-auto flex-col items-center ${labelGapClass} p-0 hover:bg-transparent`}>
      <span className={`aspen-bubble-rect aspen-bubble-pulse relative flex shrink-0 items-center justify-center overflow-hidden rounded-[22px] border border-primary/60 bg-primary text-primary-foreground ${shadowClass}`}>
        {photo ? <img src={photo} alt="" draggable={false} className="h-full w-full object-cover" /> : <Mic className="h-8 w-8" />}
        {overlay}
      </span>
      {label}
    </Button>
    <button type="button" data-testid="aspen-bubble-collapse" onClick={onCollapse} title={collapseLabel} aria-label={collapseLabel} className="absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition-colors hover:bg-secondary">
      <Minus className="h-3.5 w-3.5" />
    </button>
  </span>;
}

/**
 * The three-stage Aspen shell (Ron, 2026-11-08):
 *  Stage 1 — idle bubble: one small round bubble (tight face/shoulders crop,
 *    so the waving hand and its baked-in shadow stay out of frame) and ONE
 *    label, "Tap to talk". No stacked bars, no recording notice here.
 *  Stage 2 — open chat: her portrait/live face on top, ending cleanly at
 *    the panel's top edge; INSIDE the panel, the window-controls row
 *    (drag + minimize + end) sits first, with the segmented Voice/Type
 *    toggle directly under it (between the controls and the chat thread /
 *    captions box). Nothing overlays her — no control crosses the
 *    portrait (2026-11-12 panel layout fix). The recording disclosure
 *    lives here as small print.
 *  Stage 3 — minimized while talking: her bubble head with a pulsing live
 *    ring + one slim bar (pause/resume, disconnect, mic, speaker, replay,
 *    maximize). No thread, no captions — the page stays scrollable.
 * Minimizing without a live session keeps the legacy reopen launcher.
 * Drag lives on the shell (DraggableFloating); minimize preserves calls,
 * close unmounts them (AGENTS.md).
 */
export default function FloatingPersonFrame({ name = 'Aspen', avatarUrl, open, minimized = false, mode, onOpen, onMinimize, onClose, onMode, keepRendered = false, stage3, inviteArrival = false, focus = false, children }: {
  name?: string; avatarUrl?: string; open: boolean; minimized?: boolean; mode: 'voice' | 'chat';
  onOpen: () => void; onMinimize: () => void; onClose: () => void; onMode: (mode: 'voice' | 'chat') => void; keepRendered?: boolean; stage3?: Stage3Controls; /** Cold-email invite arrival: Stage 1 shows a play affordance + "Hear Aspen" instead of the generic label — the first tap is still the one gesture that unlocks audio and starts her invite greeting. */ inviteArrival?: boolean; /** FOCUS VIEW (2026-11-14): the conversation reports captions-off; the shell widens (CSS .aspen-person-focus) so the presenter floats ~25% larger with no frame around her. */ focus?: boolean; children?: ReactNode;
}) {
  const { t } = useTranslation();
  // Bubble polish (2026-12-14): the platform rectangle bubble can be
  // collapsed to a round head via its dash control (see
  // RectangleBubble). Plain in-page state — nothing persists it, and
  // page load always starts from the rectangle (Ron's standing
  // decision).
  const [bubbleCollapsed, setBubbleCollapsed] = useState(false);
  const firstName = name?.trim().split(/\s+/)[0];
  const talkLabel = firstName ? t("frame.talkToName", { name: firstName }) : t("frame.talkToMe");
  // Chat-mode header avatar source: same semantics as the Stage 1
  // bubble — undefined avatarUrl means a platform (Aspen) surface and
  // uses her portrait; '' is a tenant record with no photo (icon).
  const chatAvatarSrc = avatarUrl === undefined ? aspenPortrait : avatarUrl;
  // The launcher/bubble shows the agent's own photo. avatarUrl comes from the
  // agent record; undefined means a platform (Aspen) surface with no tenant record,
  // which uses the same default portrait as PersonPortrait. A tenant record with no
  // photo ('') keeps the plain mic icon instead of borrowing Aspen's face.
  const bubblePhoto = avatarUrl === undefined ? aspenIdleBeckon : avatarUrl;
  const stage = open ? 2 : minimized ? (stage3 ? 3 : 0) : 1;
  return <section aria-label={t("frame.shellAria", { name })} className={`aspen-person-shell relative ${open ? 'aspen-person-expanded' : 'aspen-person-collapsed'} ${open && mode === 'chat' ? 'aspen-person-chat' : ''} ${open && focus ? 'aspen-person-focus' : ''} ${stage === 1 ? 'aspen-person-stage1 items-center' : ''} ${stage === 3 ? 'aspen-person-stage3' : ''} ${stage === 0 ? (avatarUrl === undefined ? (bubbleCollapsed ? '!w-[108px] min-[640px]:!w-[80px] items-center' : '!w-[168px] items-center') : '!w-[136px] items-center') : ''}`}>
    {/* CHAT DOCK (2026-11-14, Ron's phone test): in chat mode the window
        controls, the Voice/Type toggle and the chat surface used to be
        three bare siblings floating over the page under a portrait whose
        backdrop gradient painted a pasted rectangle — "he floats around
        and there's transparent there, he's not sitting on the base".
        They now share ONE dock card styled exactly like the voice panel
        card. (2026-11-16: the big portrait above the dock is gone in
        chat mode — the slim header strip inside the dock carries her
        small avatar instead, so the thread gets the space.) */}
    {open && mode === 'chat' && <div data-testid="aspen-chat-dock" className="aspen-chat-dock relative z-10 flex min-h-0 flex-1 flex-col gap-1 rounded-lg border border-primary/40 bg-card p-2 shadow-lg ring-1 ring-foreground/10">
      {/* CHAT HEADER — ONE MERGED ROW (chat-fix5, 2026-11-16, Ron's
          annotation on the fix4 build): the header used to take TWO
          rows — avatar + name, then the control row — with dead
          black space beside the name. Now the presenter NAME sits
          BELOW the avatar bubble (bolder, a step larger, so it
          stands out) and ALL the controls ride the avatar's own
          row: [avatar+name stack] … [Voice|Type] [DRAG − X]. The
          strip's old expand button is gone — it duplicated the
          avatar's own tap (both switch to the voice view), and the
          avatar keeps that action and label. The controls container
          is exactly the avatar's height and centers its contents,
          so every control's center sits on the avatar's centerline
          at every width; the 72px avatar fits beside them even at
          360px, so it does not shrink. (Avatar history: 36px → 56px
          → 72px across Ron's 2026-11-16 phone tests.) */}
      <div data-testid="aspen-chat-header" className="flex shrink-0 items-start gap-2 px-0.5">
        <div className="flex shrink-0 flex-col items-center gap-0.5">
          <button type="button" data-testid="aspen-chat-avatar" onClick={() => onMode('voice')} aria-label={t("frame.voiceView")} title={t("frame.voiceView")} className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-primary-foreground ring-1 ring-primary/50 transition-transform hover:scale-105">
            {chatAvatarSrc ? <img src={chatAvatarSrc} alt="" draggable={false} className="h-full w-full object-cover object-top" /> : <Mic className="h-6 w-6" />}
          </button>
          <span data-testid="aspen-chat-name" className="max-w-28 truncate text-center text-base font-bold leading-tight text-foreground">{name}</span>
        </div>
        <div data-testid="aspen-control-row" className="flex h-[72px] min-w-0 flex-1 flex-nowrap items-center gap-1">
          <AspenModeToggle compact mode={mode} onMode={onMode} />
          <div aria-hidden className="flex-1" />
          <AspenWindowControls onMinimize={onMinimize} onClose={onClose} />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{children}</div>
    </div>}
    {stage === 1 && (avatarUrl === undefined ? <RectangleBubble photo={bubblePhoto} collapsed={bubbleCollapsed} onCollapse={() => setBubbleCollapsed(true)} onExpand={() => setBubbleCollapsed(false)} onOpen={onOpen} buttonTitle={inviteArrival ? t("frame.hearName", { name: firstName || 'Aspen' }) : talkLabel} buttonAriaLabel={inviteArrival ? t("frame.hearNameAria", { name: firstName || 'Aspen' }) : talkLabel} collapseLabel={t("frame.minimizeBubble", { name: firstName || 'Aspen' })} expandLabel={t("frame.expandBubble", { name: firstName || 'Aspen' })} collapsedLabel={t('frame.tapToTalk', { defaultValue: 'Tap to talk' })} labelGapClass="gap-1.5" shadowClass="shadow-lg" label={<span className="w-fit rounded-md bg-card/90 px-2 py-0.5 text-center text-xs font-semibold leading-tight text-foreground shadow-sm">{inviteArrival ? t("frame.hearNamePlay", { name: firstName || 'Aspen' }) : t('frame.tapToTalk', { defaultValue: 'Tap to talk' })}</span>} overlay={inviteArrival ? <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-black/35"><Play className="h-7 w-7 fill-white text-white" /></span> : undefined} /> : <Button variant="ghost" onClick={onOpen} title={inviteArrival ? t("frame.hearName", { name: firstName || 'Aspen' }) : talkLabel} aria-label={inviteArrival ? t("frame.hearNameAria", { name: firstName || 'Aspen' }) : talkLabel} className="flex h-auto flex-col items-center gap-1.5 p-0 hover:bg-transparent">
      <span className="relative flex h-[104px] w-[104px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/60 bg-primary text-primary-foreground shadow-lg">
        {bubblePhoto ? <img src={bubblePhoto} alt="" draggable={false} className="aspen-bubble-face h-full w-full" /> : <Mic className="h-8 w-8" />}
        {inviteArrival && <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-black/35"><Play className="h-7 w-7 fill-white text-white" /></span>}
      </span>
      <span className="w-fit rounded-md bg-card/90 px-2 py-0.5 text-center text-xs font-semibold leading-tight text-foreground shadow-sm">{inviteArrival ? t("frame.hearNamePlay", { name: firstName || 'Aspen' }) : t('frame.tapToTalk', { defaultValue: 'Tap to talk' })}</span>
    </Button>)}
    {/* Stage 0 bubble sizing (2026-11-14): 72px → 86px → 103px (+~20%
        twice, Ron's live tests — the fully-minimized circle was hardly
        visible in the corner, and after Publish #52 the face was still
        too small to read). At 103px the old !w-24 (96px) shell no
        longer contains the circle, so the stage-0 shell widens to
        !w-[112px]; the "Talk to {name}" label layout under the circle
        is unchanged. Stages 1 (80px idle bubble) and 3 (79px live face
        in the minimized bar) are separate states and do NOT follow
        this size. (2026-12-12: both bubbles grew again at Ron's direction — Stage 1 80px → 104px, Stage 0 103px → 124px, shell !w-[136px] — so the Gemini greeting loop's full face and the top of her waving hand read inside the circle; the loop asset gets .aspen-bubble-loop framing instead of the still's 1.5x .aspen-bubble-face zoom.) (2026-12-14 bubble polish: on platform surfaces Stages 1 and 0 render the RectangleBubble — the loop in the trimmed .aspen-bubble-rect rectangle (152×128, 132×108 on phones) instead of the old 176×128 full-asset-aspect box — so the stage-0 platform shell narrows !w-[192px] → !w-[168px], and its collapsed round-head state narrows further to !w-[80px] (2026-12-14 amendment: on phones the collapsed circle grows to 92px with its "Tap to talk" label, so the collapsed stage-0 shell widens to !w-[108px] below 640px and keeps !w-[80px] at/above it). The tenant circles above are unchanged.) */}
    {stage === 0 && (avatarUrl === undefined ? <RectangleBubble photo={bubblePhoto} collapsed={bubbleCollapsed} onCollapse={() => setBubbleCollapsed(true)} onExpand={() => setBubbleCollapsed(false)} onOpen={onOpen} buttonTitle={talkLabel} buttonAriaLabel={talkLabel} collapseLabel={t("frame.minimizeBubble", { name: firstName || 'Aspen' })} expandLabel={t("frame.expandBubble", { name: firstName || 'Aspen' })} collapsedLabel={t('frame.tapToTalk', { defaultValue: 'Tap to talk' })} labelGapClass="gap-1" shadowClass="shadow-md" label={<span className="w-fit rounded-md bg-card/90 px-1.5 text-center text-[10px] font-medium leading-tight text-muted-foreground">{talkLabel}</span>} /> : <Button variant="ghost" onClick={onOpen} title={talkLabel} aria-label={talkLabel} className="flex h-auto flex-col items-center gap-1 p-0 hover:bg-transparent">
      <span className="flex h-[124px] w-[124px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/60 bg-primary text-primary-foreground shadow-md">
        {bubblePhoto ? <img src={bubblePhoto} alt="" className="h-full w-full object-cover" draggable={false} /> : <Mic className="h-8 w-8" />}
      </span>
      <span className="w-fit rounded-md bg-card/90 px-1.5 text-center text-[10px] font-medium leading-tight text-muted-foreground">{talkLabel}</span>
    </Button>)}
    {stage === 3 && stage3 && <div className="flex items-center gap-2">
      <button type="button" onClick={onOpen} title={t("frame.openName", { name })} aria-label={t("frame.openName", { name })} className="relative h-[79px] w-[79px] shrink-0 rounded-full">
        <span className="relative flex h-[79px] w-[79px] items-center justify-center overflow-hidden rounded-full border border-primary/60 bg-primary text-primary-foreground shadow-md">
          <Stage3LiveFace photo={bubblePhoto} />
        </span>
        <span aria-hidden className={`aspen-live-ring ${stage3.suspended ? 'aspen-live-ring-paused' : ''}`} />
        <span className="sr-only" role="status">{stage3.suspended ? t("frame.callPaused") : t("frame.callLive")}</span>
      </button>
      <div className="flex items-center gap-0.5 rounded-full border border-border bg-card/95 px-1 py-1 shadow-md" role="group" aria-label={t("frame.callControlsAria")}>
        {/* Button state colours (2026-11-14, Ron-approved spec): the
            Stage-3 bar speaks the SAME colour language as the panel —
            green fill = pause engaged (matches the panel Pause button),
            amber fill = muted/silenced (mic AND speaker), solid red =
            disconnect only. Before, state here was icon-only and
            disconnect was a bare red icon. Neutral buttons carry
            .aspen-panel-btn so touch gets no lingering hover wash;
            filled state buttons don't (their same-hue hover is safe). */}
        <button type="button" className={stage3.suspended ? `${barButton} bg-primary text-primary-foreground hover:bg-primary/90` : `${barButton} aspen-panel-btn`} onClick={stage3.onToggleSuspend} title={stage3.suspended ? t("frame.resumeConversation") : t("frame.pauseConversation")} aria-label={stage3.suspended ? t("frame.resumeConversation") : t("frame.pauseConversation")} aria-pressed={stage3.suspended}>{stage3.suspended ? <Play className="h-[18px] w-[18px]" /> : <Pause className="h-[18px] w-[18px]" />}</button>
        <button type="button" className={`${barButton} bg-destructive text-destructive-foreground hover:bg-destructive/90`} onClick={stage3.onEnd} title={t("frame.disconnect")} aria-label={t("frame.disconnect")}><PhoneOff className="h-[18px] w-[18px]" /></button>
        <button type="button" className={stage3.muted ? `${barButton} bg-warning text-warning-foreground hover:bg-warning/90` : `${barButton} aspen-panel-btn`} onClick={stage3.onToggleMic} title={stage3.muted ? t("frame.unmuteMic") : t("frame.muteMic")} aria-label={stage3.muted ? t("frame.unmuteMic") : t("frame.muteMic")} aria-pressed={stage3.muted}>{stage3.muted ? <MicOff className="h-[18px] w-[18px]" /> : <Mic className="h-[18px] w-[18px]" />}</button>
        <button type="button" className={stage3.speakerMuted ? `${barButton} bg-warning text-warning-foreground hover:bg-warning/90` : `${barButton} aspen-panel-btn`} onClick={stage3.onToggleSpeaker} title={stage3.speakerMuted ? t("frame.speakerOn") : t("frame.silenceSpeaker")} aria-label={stage3.speakerMuted ? t("frame.speakerOn") : t("frame.silenceSpeaker")} aria-pressed={stage3.speakerMuted}>{stage3.speakerMuted ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}</button>
        <button type="button" className={`${barButton} aspen-panel-btn disabled:opacity-40`} onClick={stage3.onReplay} disabled={!stage3.hasReplay || stage3.replaying} title={t("frame.replay")} aria-label={t("frame.replay")}><RotateCcw className="h-[18px] w-[18px]" /></button>
        <button type="button" className={`${barButton} aspen-panel-btn`} onClick={onOpen} title={t("frame.maximize")} aria-label={t("frame.maximize")}><Maximize2 className="h-[18px] w-[18px]" /></button>
      </div>
    </div>}
    {/* Publish #56 layout fix: the portrait (livebox) is the first
        child of this wrapper and the panel stacks below it; when the
        panel's rows push the content past the shell's height cap,
        any scroll of this wrapper (touch drag on the panel body,
        wheel) slides the portrait up out of the frame — the owner's
        "dragging chops her head" — and nothing ever scrolled it
        back. Scrolling this wrapper is never a deliberate gesture
        (the caption box and the transcript scroll INTERNALLY), so
        pin it to the top: the portrait stays whole, ending at the
        panel's top border, at every drag position. The class string
        stays byte-identical (the viewport-fit test pins it). */}
    {!(open && mode === 'chat') && <div className={open ? 'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain' : keepRendered ? 'aspen-prewarm-offscreen' : 'hidden'} aria-hidden={!open || undefined} onScroll={(event) => { if (event.currentTarget.scrollTop !== 0) event.currentTarget.scrollTop = 0; }}>{children}</div>}
    {open && <p className="shrink-0 text-center text-[10px] leading-tight text-muted-foreground">Calls are recorded</p>}
  </section>;
}
