// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildWhatsAppLink, WHATSAPP_BUTTON_ENABLED, WHATSAPP_PILOT_NUMBER, whatsappSourceKey } from '../lib/whatsapp';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

describe('WhatsApp Phase 1 click-to-chat config', () => {
  it('targets the 786 pilot number, never the 877 flagship', () => {
    expect(WHATSAPP_PILOT_NUMBER).toBe('17862449688');
    expect(WHATSAPP_PILOT_NUMBER).not.toContain('8778624949');
  });

  it('is enabled by default', () => {
    expect(WHATSAPP_BUTTON_ENABLED).toBe(true);
  });

  it('builds a wa.me link with the pre-filled message url-encoded', () => {
    expect(buildWhatsAppLink("Hi AiHiddenLeads, I'd like to learn more. (from the homepage)")).toBe(
      "https://wa.me/17862449688?text=Hi%20AiHiddenLeads%2C%20I'd%20like%20to%20learn%20more.%20(from%20the%20homepage)",
    );
  });

  it('tags the page source by route', () => {
    expect(whatsappSourceKey('/')).toBe('whatsapp.sourceHome');
    expect(whatsappSourceKey('/demo')).toBe('whatsapp.sourceDemo');
    expect(whatsappSourceKey('/demo/br')).toBe('whatsapp.sourceDemo');
    expect(whatsappSourceKey('/agents/realtors')).toBe('whatsapp.sourceRealtors');
    expect(whatsappSourceKey('/plans')).toBeNull();
  });
});

describe('WhatsApp button placement — never under the Aspen bubble (2026-12-14)', () => {
  const component = read('src/components/WhatsAppFloatingButton.tsx');
  const css = read('src/index.css');

  it('anchors through the CSS class, not the old inline right offset', () => {
    expect(component).toContain('whatsapp-floating-anchor');
    expect(component).not.toContain('8.25rem');
  });

  it('desktop: parks left of the trimmed bubble zone (12px inset + 152px bubble)', () => {
    expect(css).toContain('.whatsapp-floating-anchor { right: 11rem; bottom: 1.375rem; }');
  });

  it('mobile (≤639px): moves to the bottom-left corner, clear of the bottom-right bubble in both states', () => {
    expect(css).toContain('.whatsapp-floating-anchor { right: auto; left: 0.75rem; }');
  });
});

describe('WhatsApp button drag — same handle and behaviour as the Aspen bubble (2026-12-14 amendment)', () => {
  const component = read('src/components/WhatsAppFloatingButton.tsx');

  it('carries the bubble\'s DRAG pill: drag starts from the [data-drag-handle] only', () => {
    expect(component).toContain('data-drag-handle');
    expect(component).toContain("closest<HTMLElement>('[data-drag-handle]')");
    expect(component).toContain('GripVertical');
  });

  it('clamps drags with the shared floating-viewport helpers, like DraggableFloating', () => {
    expect(component).toContain('fitFloatingPosition');
    expect(component).toContain('readFloatingViewport');
  });

  it('the chat link stays a plain tap target — the pill is a sibling button, never inside the anchor', () => {
    const anchorOpen = component.indexOf('data-testid="whatsapp-floating-button"');
    const anchorClose = component.indexOf('</a>');
    // The pill element itself (the handler's [data-drag-handle]
    // mention earlier in the file doesn't count).
    const pill = component.indexOf('data-drag-handle', anchorClose);
    expect(anchorOpen).toBeGreaterThan(-1);
    expect(anchorClose).toBeGreaterThan(anchorOpen);
    expect(pill).toBeGreaterThan(anchorClose);
  });

  it('the CSS anchor seat is untouched — the drag layers a translate offset on top of it', () => {
    expect(component).toContain('whatsapp-floating-anchor');
    expect(component).toContain('translate(${dragOffset.x}px, ${dragOffset.y}px)');
  });
});
