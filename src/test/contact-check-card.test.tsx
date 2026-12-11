import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../i18n/locales/en.json';
import ContactCheckCard, { CHECK_STRIP_IDLE_MS, type CheckedContactValues } from '@/components/ContactCheckCard';
import type { VoiceAction } from '@/components/VoiceActionConfirmation';

// The strip reads its copy from i18next; resolve keys against the
// real en locale (the voice-action-confirmation-card.test.tsx
// pattern), with interpolation + defaultValue.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => {
      const value = key.split('.').reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[part] : undefined,
        en as unknown,
      );
      let out =
        typeof value === 'string'
          ? value
          : typeof options?.defaultValue === 'string'
            ? (options.defaultValue as string)
            : key;
      if (options) {
        for (const [k, v] of Object.entries(options)) {
          if (k !== 'defaultValue' && (typeof v === 'string' || typeof v === 'number'))
            out = out.split(`{{${k}}}`).join(String(v));
        }
      }
      return out;
    },
    i18n: { language: 'en', resolvedLanguage: 'en', changeLanguage: async () => undefined },
  }),
}));

// CONTACT CHECK STRIP (2026-12-11 — Ron's EMD rehearsal + the
// placement/field/consent specs): Sara heard "Ronald Meld" for
// Ronald Mello — twice, spelled out. This strip is what she
// should have had: the heard values ON SCREEN in the caption
// slot, tappable, correctable, and "Yes, it's correct" saves
// exactly what the strip shows. The harness mirrors
// GeminiConversation's draft store: edits lift into the draft; a
// server re-issue with a DIFFERENT base (a voice correction)
// retires the draft and the strip re-renders with the corrected
// values.
const HEARD: CheckedContactValues = { name: 'Ronald Meld', phone: '954-770-6622', email: '', website: '', company: 'EMD Serono' };

type Answer = (approved: boolean, contact?: CheckedContactValues & { smsConsent?: boolean; consentSource?: 'verbal' }) => void;

function Harness({ issued, onAnswer, extras, presenterLine }: { issued: CheckedContactValues; onAnswer: Answer; extras?: Partial<VoiceAction>; presenterLine?: string }) {
  const [draft, setDraft] = useState<{ base: CheckedContactValues; values: CheckedContactValues } | null>(null);
  const [base, setBase] = useState(issued);
  // retireStaleDraft, mirrored: a re-issue whose base differs from
  // the draft's base retires the draft (render-phase adjustment).
  if (base !== issued) {
    setBase(issued);
    if (draft && (draft.base.name !== issued.name || draft.base.email !== issued.email || draft.base.phone !== issued.phone || draft.base.company !== issued.company || draft.base.website !== issued.website)) setDraft(null);
  }
  const values = draft?.values ?? issued;
  const action: VoiceAction = { id: 'check-1', action: 'request_contact_check', contact: values, ...extras };
  return (
    <ContactCheckCard
      action={action}
      presenterName="Sara"
      presenterLine={presenterLine}
      onAnswer={onAnswer}
      onDraftChange={(next) => setDraft({ base: issued, values: next })}
    />
  );
}

const renderStrip = (issued: CheckedContactValues = HEARD, extras?: Partial<VoiceAction>, presenterLine?: string) => {
  const onAnswer = vi.fn() as Answer & ReturnType<typeof vi.fn>;
  const utils = render(<Harness issued={issued} onAnswer={onAnswer} extras={extras} presenterLine={presenterLine} />);
  return { onAnswer, ...utils };
};

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('ContactCheckCard — the on-screen check strip', () => {
  it('renders the five fields in Ron\'s order with the values as heard', () => {
    renderStrip();
    const boxes = screen.getAllByRole('textbox');
    expect(boxes.map(b => (b as HTMLInputElement).value)).toEqual(['Ronald Meld', '954-770-6622', '', '', 'EMD Serono']);
    expect((screen.getByLabelText('Your website address') as HTMLInputElement).value).toBe('');
    // The as-heard note names the actual presenter.
    expect(screen.getByText(/As Sara heard it/)).toBeTruthy();
  });

  it('shows the spelling read-back so the visitor can eyeball the name', () => {
    renderStrip();
    expect(screen.getByText(/R - o - n - a - l - d \/ M - e - l - d/)).toBeTruthy();
    expect(screen.getByText(/9 5 4 7 7 0 6 6 2 2/)).toBeTruthy();
  });

  it('shows her current spoken line as text at the top of the strip', () => {
    renderStrip(HEARD, undefined, "I've put what I heard on your screen — as you see there, is this correct?");
    expect(screen.getByText(/as you see there, is this correct\?/)).toBeTruthy();
  });

  it('highlights the field she is least sure about', () => {
    renderStrip(HEARD, { checkField: 'name' });
    expect(screen.getByLabelText('Confirmed full name').getAttribute('data-highlighted')).toBe('true');
    expect(screen.getByLabelText('Confirmed phone').getAttribute('data-highlighted')).toBeNull();
  });

  it('edit → "Yes, it\'s correct" saves EXACTLY the edited strip values', () => {
    const { onAnswer } = renderStrip();
    fireEvent.change(screen.getByLabelText('Confirmed full name'), { target: { value: 'Ronald Mello' } });
    fireEvent.change(screen.getByLabelText('Your website address'), { target: { value: 'emdserono.com' } });
    fireEvent.click(screen.getByRole('button', { name: "Yes, it's correct" }));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith(true, { name: 'Ronald Mello', email: '', phone: '954-770-6622', company: 'EMD Serono', website: 'emdserono.com' });
  });

  it('the optional fields never block the confirm when empty', () => {
    const { onAnswer } = renderStrip({ name: 'Ronald Mello', phone: '954-770-6622', email: '', website: '', company: '' });
    fireEvent.click(screen.getByRole('button', { name: "Yes, it's correct" }));
    expect(onAnswer).toHaveBeenCalledWith(true, { name: 'Ronald Mello', email: '', phone: '954-770-6622', company: '', website: '' });
  });

  it('a voice correction re-issue swaps the fields in place', () => {
    const { rerender, onAnswer } = renderStrip();
    const corrected: CheckedContactValues = { ...HEARD, name: 'Ronald Mello' };
    rerender(<Harness issued={corrected} onAnswer={onAnswer} />);
    expect((screen.getByLabelText('Confirmed full name') as HTMLInputElement).value).toBe('Ronald Mello');
    expect(screen.getByText(/R - o - n - a - l - d \/ M - e - l - l - o/)).toBeTruthy();
  });

  it('blocks the confirm when neither email nor phone remains, and says why', () => {
    const { onAnswer } = renderStrip();
    fireEvent.change(screen.getByLabelText('Confirmed phone'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: "Yes, it's correct" }));
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('phone number or an email');
  });

  it('Not now declines without saving', () => {
    const { onAnswer } = renderStrip();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(onAnswer).toHaveBeenCalledWith(false);
  });

  it('collapses unconfirmed after the idle window with no interaction', () => {
    vi.useFakeTimers();
    const { onAnswer } = renderStrip();
    act(() => { vi.advanceTimersByTime(CHECK_STRIP_IDLE_MS + 1); });
    expect(onAnswer).toHaveBeenCalledWith(false);
  });

  it('conversation activity re-arms the idle clock — a live check never collapses mid-talk', () => {
    vi.useFakeTimers();
    const { onAnswer, rerender } = renderStrip(HEARD, undefined, 'First line she speaks.');
    act(() => { vi.advanceTimersByTime(CHECK_STRIP_IDLE_MS - 10_000); });
    expect(onAnswer).not.toHaveBeenCalled();
    // She keeps talking (a new presenter line) and the highlight
    // moves (a new checkField): both are the check being worked,
    // so the 60 s window restarts instead of firing mid-check.
    rerender(<Harness issued={HEARD} onAnswer={onAnswer} extras={{ checkField: 'email' }} presenterLine="Now the email — is that right?" />);
    act(() => { vi.advanceTimersByTime(CHECK_STRIP_IDLE_MS - 10_000); });
    expect(onAnswer).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(10_001); });
    expect(onAnswer).toHaveBeenCalledWith(false);
  });
});

describe('ContactCheckCard — the grown layout (2026-12-11)', () => {
  it('the three mains live in the fixed flow; only the optional pair + read-back ride the scroll column', () => {
    const { container } = renderStrip();
    const column = container.querySelector('.aspen-check-scroll');
    expect(column).toBeTruthy();
    const inColumn = (label: string) => !!column!.contains(screen.getByLabelText(label));
    expect(inColumn('Your website address')).toBe(true);
    expect(inColumn('Confirmed company')).toBe(true);
    expect(inColumn('Confirmed full name')).toBe(false);
    expect(inColumn('Confirmed phone')).toBe(false);
    expect(inColumn('Confirmed email')).toBe(false);
    // The read-back still renders (inside the column) for eyeballing.
    expect(screen.getByText(/R - o - n - a - l - d \/ M - e - l - d/)).toBeTruthy();
  });
});

describe('ContactCheckCard — the consent row', () => {
  const box = () => screen.getByLabelText('Text me on this number about my request.') as HTMLInputElement;

  it('is always present at the bottom of the strip and starts UNCHECKED', () => {
    renderStrip();
    expect(box()).toBeTruthy();
    expect(box().checked).toBe(false);
    expect(screen.getByText('May we text you on this number?')).toBeTruthy();
  });

  it('an unticked box records NO consent with the save', () => {
    const { onAnswer } = renderStrip();
    fireEvent.click(screen.getByRole('button', { name: "Yes, it's correct" }));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    const payload = onAnswer.mock.calls[0][1] as Record<string, unknown>;
    expect('smsConsent' in payload).toBe(false);
  });

  it('the visitor\'s own tap ticks it and the consent rides the save, source strip tap', () => {
    const { onAnswer } = renderStrip();
    fireEvent.click(box());
    expect(box().checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: "Yes, it's correct" }));
    const payload = onAnswer.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.smsConsent).toBe(true);
    expect('consentSource' in payload).toBe(false);
  });

  it('a spoken yes ticks the box visibly and the save records source verbal', () => {
    const { onAnswer } = renderStrip(HEARD, { smsConsentVerbal: true });
    expect(box().checked).toBe(true);
    expect(box().disabled).toBe(true);
    expect(screen.getByText(/You agreed by voice, so I've ticked this for you/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: "Yes, it's correct" }));
    const payload = onAnswer.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.smsConsent).toBe(true);
    expect(payload.consentSource).toBe('verbal');
  });

  it('a spoken no settles the box unticked and the save records it as verbal', () => {
    const { onAnswer } = renderStrip(HEARD, { smsConsentVerbal: false });
    expect(box().checked).toBe(false);
    expect(box().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: "Yes, it's correct" }));
    const payload = onAnswer.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.smsConsent).toBe(false);
    expect(payload.consentSource).toBe('verbal');
  });

  it('the box is inert without a number to text', () => {
    renderStrip({ ...HEARD, phone: '', email: 'ron@example.com' });
    expect(box().disabled).toBe(true);
  });
});

describe('GeminiConversation wiring — the strip in the widget', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/components/GeminiConversation.tsx'), 'utf8');
  const verbalConsent = readFileSync(path.join(process.cwd(), 'src/lib/verbalConsent.ts'), 'utf8');

  it('renders the strip for request_contact_check, in the caption slot when face-first', () => {
    expect(source).toContain("pendingAction.action === 'request_contact_check'");
    expect(source).toContain('<ContactCheckCard');
    expect(source).toContain('captions || checkCardElement');
    expect(source).toContain('faceFirst ? null : checkCardElement');
  });

  it('leaves the one-line summary in the chat after a confirmed save', () => {
    expect(source).toContain('setCaptureSummaryContact');
    expect(source).toContain('captureSummaryLine');
    expect(source).toContain("t('card.savedLabel')");
  });

  it('keeps the mic live while the strip is up', () => {
    expect(source).toContain("action.action !== 'request_contact_check'");
  });

  it('never completes the strip verbally — only the confirm tap saves', () => {
    const completes = verbalConsent.slice(verbalConsent.indexOf('export function cardCompletesVerbally'));
    expect(completes).not.toContain('request_contact_check');
  });
});

describe('widget fixes wiring — growth, scrollbar, cancel survival (2026-12-11)', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/components/GeminiConversation.tsx'), 'utf8');
  const css = readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
  const proxy = readFileSync(path.join(process.cwd(), 'supabase/functions/gemini-live-proxy/index.ts'), 'utf8');

  it('a Gemini cancellation never demotes an active check to the waiting chip (both socket handlers)', () => {
    expect(source.match(/pending\.action !== 'request_contact_check'/g)?.length).toBe(2);
    expect(source).toContain("setWaitingAction(pending); trackPendingAction(null); }");
  });

  it('the caption region grows while the strip is up, and returns to the 86px caption home after', () => {
    expect(source).toContain("aspen-caption-region-check");
    const rule = css.slice(css.indexOf('.aspen-caption-region.aspen-caption-region-check'));
    expect(rule.slice(0, 200)).toContain('height: auto');
    expect(rule.slice(0, 200)).toContain('min-height: 0');
    expect(rule.slice(0, 200)).toContain('overflow: visible');
  });

  it('the strip scroll column wears the slim theme-aware scrollbar', () => {
    expect(css).toContain('.aspen-check-scroll { scrollbar-width: thin; scrollbar-color: hsl(var(--muted-foreground) / 0.45) transparent; }');
    expect(css).toContain('.aspen-check-scroll::-webkit-scrollbar { width: 6px; }');
    expect(css).toContain('.aspen-check-scroll::-webkit-scrollbar-thumb { background: hsl(var(--muted-foreground) / 0.45); border-radius: 9999px; }');
  });

  it('the proxy revives a cancelled check call for an approved Confirm, so the save still lands', () => {
    expect(proxy).toContain("orphan.name === 'request_contact_check' && msg.approved === true");
    expect(proxy).toContain('action = { call: orphan };');
  });
});
