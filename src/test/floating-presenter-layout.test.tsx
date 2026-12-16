import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import en from "../i18n/locales/en.json";
import FloatingPersonFrame from '@/components/FloatingPersonFrame';

// Publish #71: components on the demo path read their copy from
// i18next; resolve keys against the real en locale (the pattern from
// demo-reassurance-strip.test.tsx), with interpolation + defaultValue.
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => {
      const value = key.split(".").reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        en as unknown,
      );
      let out =
        typeof value === "string"
          ? value
          : typeof options?.defaultValue === "string"
            ? (options.defaultValue as string)
            : key;
      if (options) {
        for (const [k, v] of Object.entries(options)) {
          if (k !== "defaultValue" && (typeof v === "string" || typeof v === "number"))
            out = out.split(`{{${k}}}`).join(String(v));
        }
      }
      return out;
    },
    i18n: { language: "en", resolvedLanguage: "en", changeLanguage: async () => undefined },
  }),
}));


// Ron's phone test (2026-11-14, Publish #46, Frank/Martinez demo,
// Z Fold): in the panel's CHAT (Type) state Frank rendered LARGE inside
// a visible light-gray RECTANGULAR backdrop floating over the page —
// "he floats around and there's transparent there, he's not sitting on
// the base as supposed to" — with the DRAG/−/× pill row, the Voice/Type
// pill and the "Try Frank chat" card as three separate floating pieces.
// Root cause: the frame's chat branch rendered PersonPortrait +
// AspenWindowControls + AspenModeToggle as bare siblings over the page
// (no dock), and PersonPortrait's backdrop gradient — designed as the
// LIVEBOX still's in-frame backdrop (2026-11-11 black-frame fix) —
// painted its semi-transparent rectangle on the undocked portrait.
// These tests pin the fixed state→surface mapping:
//   chat     → flat (truly transparent) portrait ending at ONE dock
//              card holding controls + toggle + chat surface;
//   voice    → unchanged: livebox seated on the voice panel card;
//   focus    → the livebox still goes flat too (floats box-free, per
//              Ron's approved mockup v2);
//   closed   → keepRendered prewarm mounting untouched.
const noop = () => {};
const frameProps = { name: 'Frank', onOpen: noop, onMinimize: noop, onClose: noop, onMode: noop };
const chatSurface = <div className="aspen-panel"><p>Try Frank chat</p></div>;

afterEach(() => cleanup());

describe('chat mode: presenter seated on ONE dock, portrait truly transparent', () => {
  it('the dock holds ONE merged control row (mode toggle + window controls together) and the chat surface below it', () => {
    const view = render(<FloatingPersonFrame {...frameProps} open mode="chat">{chatSurface}</FloatingPersonFrame>);
    const dock = view.getByTestId('aspen-chat-dock');
    const row = dock.querySelector('[data-testid="aspen-control-row"]');
    const cluster = dock.querySelector('.aspen-person-chest-cluster');
    const toggle = dock.querySelector('[role="group"][aria-label="Conversation mode"]');
    const panel = dock.querySelector('.aspen-panel');
    expect(row).toBeTruthy();
    expect(cluster).toBeTruthy();
    expect(toggle).toBeTruthy();
    expect(panel).toBeTruthy();
    expect(panel!.textContent).toContain('Try Frank chat');
    // Chat-fix4 (2026-11-16): the toggle and the window controls share
    // the ONE row — toggle left, controls right — and the chat surface
    // follows the row (they were two stacked rows before).
    expect(row!.contains(toggle!)).toBe(true);
    expect(row!.contains(cluster!)).toBe(true);
    expect(toggle!.compareDocumentPosition(cluster!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row!.compareDocumentPosition(panel!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The dock is a real card (the voice panel card's styling), not a wash.
    expect(dock.className).toContain('bg-card');
    expect(dock.className).toContain('rounded-lg');
    expect(dock.className).toContain('border-primary/40');
  });

  it('chat mode: NO big portrait — she collapses to the small round avatar in the dock header strip (2026-11-16)', () => {
    const view = render(<FloatingPersonFrame {...frameProps} open mode="chat">{chatSurface}</FloatingPersonFrame>);
    const dock = view.getByTestId('aspen-chat-dock');
    // The big portrait is gone from chat mode so the thread gets the
    // panel's full height and width (Ron's ask); the small avatar and
    // her name live in the strip at the top of the dock instead.
    expect(view.container.querySelector('img.aspen-person-portrait')).toBeNull();
    expect(view.queryByTestId('persona-name-label')).toBeNull();
    const strip = view.getByTestId('aspen-chat-header');
    expect(dock.contains(strip)).toBe(true);
    expect(strip.textContent).toContain('Frank');
    expect(view.getByTestId('aspen-chat-avatar').querySelector('img')).toBeTruthy();
  });

  it('the chat surface and window controls render exactly once (no double-mounted children)', () => {
    const view = render(<FloatingPersonFrame {...frameProps} open mode="chat">{chatSurface}</FloatingPersonFrame>);
    expect(view.container.querySelectorAll('.aspen-panel')).toHaveLength(1);
    expect(view.getAllByRole('button', { name: 'Minimize' })).toHaveLength(1);
    expect(view.getAllByRole('button', { name: 'End conversation' })).toHaveLength(1);
  });
});

describe('voice + closed states: untouched by the chat dock', () => {
  it('voice mode renders no chat dock and no frame portrait', () => {
    const view = render(<FloatingPersonFrame {...frameProps} open mode="voice"><div>conversation</div></FloatingPersonFrame>);
    expect(view.queryByTestId('aspen-chat-dock')).toBeNull();
    expect(view.container.querySelector('img.aspen-person-portrait')).toBeNull();
    expect(view.getByText('conversation')).toBeTruthy();
  });

  it('closed with keepRendered still prewarms the children offscreen (chat children not duplicated)', () => {
    const view = render(<FloatingPersonFrame {...frameProps} open={false} keepRendered mode="chat">{chatSurface}</FloatingPersonFrame>);
    expect(view.queryByTestId('aspen-chat-dock')).toBeNull();
    const prewarm = view.container.querySelector('.aspen-prewarm-offscreen');
    expect(prewarm).toBeTruthy();
    expect(prewarm!.textContent).toContain('Try Frank chat');
    expect(view.container.querySelectorAll('.aspen-panel')).toHaveLength(1);
  });
});

describe('CSS + conversation pins for the floating states', () => {
  const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8');
  const conversation = readFileSync(resolve(__dirname, '../components/GeminiConversation.tsx'), 'utf8');

  it('flat portraits carry no backdrop; the livebox gradient itself survives (black-frame contract)', () => {
    expect(css).toContain('.aspen-person-portrait.aspen-person-portrait-flat { background: none; }');
    expect(css).toContain('.aspen-person-portrait { background: radial-gradient(');
  });

  it("inside the chat dock, the chat surface's own card chrome is neutralized (one base, not nested cards)", () => {
    const rule = css.match(/\.aspen-chat-dock \.aspen-panel \{([^}]+)\}/);
    expect(rule).toBeTruthy();
    expect(rule![1]).toContain('background-color: transparent');
    expect(rule![1]).toContain('border-color: transparent');
    expect(rule![1]).toContain('box-shadow: none');
  });

  it('the voice consent portrait floats flat; the livebox still goes flat only in focus view', () => {
    expect(conversation).toContain('<PersonPortrait name={name} avatarUrl={avatarUrl} animated={false} nameLabel flat stillSrc={frankStillSrc} />');
    expect(conversation).toContain('<PersonPortrait name={name} avatarUrl={avatarUrl} animated={false} flat={focusView} stillSrc={liveboxStillSrc} />');
  });
});
