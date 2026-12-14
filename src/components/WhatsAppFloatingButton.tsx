import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GripVertical } from 'lucide-react';
import { buildWhatsAppLink, whatsappSourceKey } from '@/lib/whatsapp';
import { fitFloatingPosition, readFloatingViewport } from '@/lib/floatingViewport';

const VIEWPORT_PADDING = 12;

/**
 * WhatsApp Phase 1 floating click-to-chat button.
 *
 * A separate, instantly recognisable GREEN button that sits BESIDE the
 * Aspen launcher (bottom-right corner, offset to its left). It is
 * rendered by GeminiAgentWidget only on public platform surfaces and
 * only while Aspen is closed or minimised, so it can never overlap
 * Aspen's open panel. Placement lives in index.css
 * (.whatsapp-floating-anchor, 2026-12-14): on desktop the button parks
 * just left of Aspen's trimmed rectangle bubble; on phones (≤639px)
 * it moves to the bottom-LEFT corner, clear of the bubble in both its
 * rectangle and collapsed-head states — the old fixed right offset
 * dated from the small-circle era and left the button half-hidden
 * behind the grown rectangle.
 *
 * The link is a plain wa.me click-to-chat URL: tapping opens the
 * visitor's own WhatsApp with the localised, page-tagged message
 * pre-filled (never auto-sent). Strings live in the locale files under
 * the `whatsapp` section (en / es / pt-BR, following the site's i18n
 * pattern); number + flag live in src/lib/whatsapp.ts.
 *
 * Draggable (2026-12-14 amendment, Ron — "make the WhatsApp button
 * draggable too, just like the bubble"): the same little DRAG pill
 * the Aspen bubble carries rides under the label, and dragging works
 * the same way — the drag starts ONLY from the pill (the
 * [data-drag-handle] delegation DraggableFloating uses), so a tap on
 * the green button itself is always a plain tap that opens the chat,
 * never a drag. The CSS anchor above remains the default seat,
 * untouched; a drag layers a translate offset on top of it, clamped
 * to the tracked visual viewport with the shared floating helpers
 * (same 12px padding as the bubble's drags), and a resize re-clamps
 * the offset so a dragged button can never be stranded off-screen.
 * Nothing persists the offset — a fresh page load seats the button
 * back at its default spot, exactly like the bubble before its first
 * drag. (The button is NOT wrapped in DraggableFloating itself: that
 * shell seats from a single corner inset, which cannot express this
 * button's responsive seat — right-offset on desktop, bottom-left on
 * phones.)
 */
export default function WhatsAppFloatingButton() {
  const { t } = useTranslation();
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const sourceKey = whatsappSourceKey(pathname);
  const message = sourceKey ? `${t('whatsapp.message')} ${t(sourceKey)}` : t('whatsapp.message');
  const label = t('whatsapp.label');

  const wrapRef = useRef<HTMLDivElement>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const offsetRef = useRef(dragOffset);
  const [isDragging, setIsDragging] = useState(false);
  const dragState = useRef<{
    pointerId: number; startX: number; startY: number;
    rectLeft: number; rectTop: number; seatX: number; seatY: number;
    size: { width: number; height: number };
  } | null>(null);

  const applyOffset = useCallback((next: { x: number; y: number }) => {
    offsetRef.current = next;
    setDragOffset(next);
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const handle = target.closest<HTMLElement>('[data-drag-handle]');
    if (!handle) return;
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragState.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      rectLeft: rect.left,
      rectTop: rect.top,
      // The un-dragged CSS seat: the live rect minus the offset the
      // transform has already applied.
      seatX: rect.left - offsetRef.current.x,
      seatY: rect.top - offsetRef.current.y,
      size: { width: el.offsetWidth, height: el.offsetHeight },
    };
    setIsDragging(true);
    document.body.style.userSelect = 'none';
    document.body.style.touchAction = 'none';
    handle.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  }, []);

  const stopDragging = useCallback((pointerId?: number | null) => {
    if (pointerId != null && dragState.current != null && pointerId !== dragState.current.pointerId) return;
    dragState.current = null;
    setIsDragging(false);
    document.body.style.userSelect = '';
    document.body.style.touchAction = '';
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragState.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      const desired = {
        x: drag.rectLeft + (e.clientX - drag.startX),
        y: drag.rectTop + (e.clientY - drag.startY),
      };
      const clamped = fitFloatingPosition(desired, drag.size, readFloatingViewport(), VIEWPORT_PADDING);
      applyOffset({ x: clamped.x - drag.seatX, y: clamped.y - drag.seatY });
    };
    const handlePointerEnd = (e: PointerEvent) => stopDragging(e.pointerId);
    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove, true);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      document.body.style.userSelect = '';
      document.body.style.touchAction = '';
    };
  }, [isDragging, stopDragging, applyOffset]);

  // A resize (rotation, keyboard, window drag) re-clamps the offset
  // against the fresh viewport, so a dragged button is never left
  // parked outside the visible area.
  useEffect(() => {
    const onResize = () => {
      const el = wrapRef.current;
      if (!el) return;
      const prev = offsetRef.current;
      if (prev.x === 0 && prev.y === 0) return;
      const rect = el.getBoundingClientRect();
      const seat = { x: rect.left - prev.x, y: rect.top - prev.y };
      const clamped = fitFloatingPosition(
        { x: rect.left, y: rect.top },
        { width: el.offsetWidth, height: el.offsetHeight },
        readFloatingViewport(),
        VIEWPORT_PADDING,
      );
      const next = { x: clamped.x - seat.x, y: clamped.y - seat.y };
      if (next.x !== prev.x || next.y !== prev.y) applyOffset(next);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [applyOffset]);

  return (
    <>
      {isDragging && <div className="fixed inset-0" style={{ zIndex: 'var(--layer-floating)' } as React.CSSProperties} aria-hidden="true" />}
      <div
        ref={wrapRef}
        onPointerDown={onPointerDown}
        onLostPointerCapture={() => stopDragging()}
        className="whatsapp-floating-anchor fixed flex flex-col items-center gap-1.5"
        style={{
          zIndex: 'var(--layer-floating)',
          transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)`,
          touchAction: isDragging ? 'none' : 'auto',
        } as React.CSSProperties}
      >
        <a
          data-testid="whatsapp-floating-button"
          href={buildWhatsAppLink(message)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('whatsapp.chatAria')}
          title={t('whatsapp.chatAria')}
          className="flex flex-col items-center gap-1.5"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full shadow-lg ring-1 ring-black/10 transition-transform hover:scale-105" style={{ backgroundColor: '#25D366' }}>
            {/* WhatsApp-style glyph: white speech bubble + handset, inline
                SVG (no external asset). */}
            <svg viewBox="0 0 24 24" className="h-8 w-8" aria-hidden="true" focusable="false">
              <path fill="#ffffff" d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
              <path fill="#25D366" transform="translate(6.4 6.4) scale(0.47)" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
          </span>
          <span className="w-fit rounded-md bg-card/90 px-2 py-0.5 text-center text-xs font-semibold leading-tight text-foreground shadow-sm">{label}</span>
        </a>
        {/* The DRAG pill — the same handle the Aspen bubble carries
            (DraggableFloating's pill, verbatim classes): drag starts
            here only, so it can never swallow the chat tap above. */}
        <button
          type="button"
          data-drag-handle
          className="mt-1 h-5 flex cursor-grab touch-none select-none items-center gap-1 rounded-full border border-primary/60 bg-card/95 px-2 py-0.5 text-primary shadow-md backdrop-blur-sm transition-colors hover:bg-secondary hover:text-primary active:cursor-grabbing"
          aria-label="Drag widget"
        >
          <GripVertical className="h-3 w-3" />
          <span className="text-[8px] font-bold uppercase tracking-wider">{isDragging ? 'Moving' : 'Drag'}</span>
        </button>
      </div>
    </>
  );
}
