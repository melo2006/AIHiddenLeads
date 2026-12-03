import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DraggableFloating from '@/components/landing/demo-results/DraggableFloating';

/**
 * Anchor restoration (2026-12-03): Ron's Pro Car session — the mic
 * warning banner grew the panel, the floating shell shifted UP to
 * stay on screen, and when the banner dismissed the shell never
 * came back down; he had to drag it home by hand. The ratchet was
 * DraggableFloating's children-change clamp: growth clamped the
 * stored position up, and the shrunken panel then "fit" at the
 * raised offset forever. Until the visitor drags the shell
 * themselves, its seat must be re-derived from the anchors and the
 * CURRENT size on every render: growth moves it with its anchor,
 * shrinkage returns it to the corner.
 *
 * jsdom does no layout, so the shell's size is driven through
 * mocked offsetWidth/offsetHeight + a manual ResizeObserver, and
 * the viewport through a stubbed visualViewport (400x800).
 */

let mockWidth = 300;
let mockHeight = 400;
let resizeCallback: (() => void) | null = null;

class FakeResizeObserver {
  constructor(cb: () => void) { resizeCallback = cb; }
  observe() {}
  unobserve() {}
  disconnect() {}
}

const VIEWPORT = { width: 400, height: 800 };

function shellEl(): HTMLElement {
  const el = document.body.querySelector<HTMLElement>('div[style*="--aspen-available-height"]');
  if (!el) throw new Error('floating shell not found');
  return el;
}

async function settle() {
  // Flush the rAF-scheduled reposition effects.
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 40)); });
}

async function notifyResize() {
  await act(async () => { resizeCallback?.(); });
  await settle();
}

beforeEach(() => {
  mockWidth = 300;
  mockHeight = 400;
  resizeCallback = null;
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  Object.defineProperty(window, 'visualViewport', {
    configurable: true,
    value: { width: VIEWPORT.width, height: VIEWPORT.height, addEventListener: () => undefined, removeEventListener: () => undefined },
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => mockWidth });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => mockHeight });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('DraggableFloating anchor restoration', () => {
  it('bottom-anchored shell returns to its corner when in-panel content grows, then shrinks (the mic-banner shape)', async () => {
    const { rerender } = render(
      <DraggableFloating initialX={12} initialY={12} anchorBottom>
        <div>panel</div>
      </DraggableFloating>,
    );
    await notifyResize();
    // Seated on the bottom anchor: top = 800 - 400 - 12.
    expect(shellEl().style.top).toBe('388px');
    expect(shellEl().style.left).toBe('12px');

    // The banner appears: the panel grows 60px taller. The shell
    // rides up WITH its bottom anchor (bottom edge stays 12px off
    // the viewport bottom).
    mockHeight = 460;
    rerender(
      <DraggableFloating initialX={12} initialY={12} anchorBottom>
        <div>panel</div>
        <div>mic warning banner</div>
      </DraggableFloating>,
    );
    await notifyResize();
    expect(shellEl().style.top).toBe('328px');

    // The banner dismisses: the panel shrinks back — and the shell
    // must return to its corner, not stay stranded at 328px.
    mockHeight = 400;
    rerender(
      <DraggableFloating initialX={12} initialY={12} anchorBottom>
        <div>panel</div>
      </DraggableFloating>,
    );
    await notifyResize();
    expect(shellEl().style.top).toBe('388px');
    expect(shellEl().style.left).toBe('12px');
  });

  it('bottom-right anchored shell (homepage shape) restores the same way', async () => {
    const { rerender } = render(
      <DraggableFloating initialX={12} initialY={12} anchorRight anchorBottom>
        <div>panel</div>
      </DraggableFloating>,
    );
    await notifyResize();
    // Corner seat: left = 400 - 300 - 12, top = 800 - 400 - 12.
    expect(shellEl().style.left).toBe('88px');
    expect(shellEl().style.top).toBe('388px');

    mockHeight = 460;
    rerender(
      <DraggableFloating initialX={12} initialY={12} anchorRight anchorBottom>
        <div>panel</div>
        <div>mic warning banner</div>
      </DraggableFloating>,
    );
    await notifyResize();
    expect(shellEl().style.top).toBe('328px');

    mockHeight = 400;
    rerender(
      <DraggableFloating initialX={12} initialY={12} anchorRight anchorBottom>
        <div>panel</div>
      </DraggableFloating>,
    );
    await notifyResize();
    expect(shellEl().style.left).toBe('88px');
    expect(shellEl().style.top).toBe('388px');
  });
});
