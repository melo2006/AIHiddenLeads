import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../i18n/locales/en.json';
import ContactCheckCard, { type CheckedContactValues } from '@/components/ContactCheckCard';
import type { VoiceAction } from '@/components/VoiceActionConfirmation';

// The card reads its copy from i18next; resolve keys against the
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

// CONTACT CHECK CARD (2026-12-11 — Ron's EMD rehearsal): Sara
// heard "Ronald Meld" for Ronald Mello — twice, spelled out. This
// card is what she should have had: the heard values ON SCREEN,
// tappable, correctable, and Confirm saves exactly what the card
// shows. The harness mirrors GeminiConversation's draft store:
// edits lift into the draft; a server re-issue with a DIFFERENT
// base (a voice correction) retires the draft and the card
// re-renders with the corrected values.
const HEARD: CheckedContactValues = { name: 'Ronald Meld', email: '', phone: '954-770-6622', company: 'EMD Serono' };

function Harness({ issued, onAnswer }: { issued: CheckedContactValues; onAnswer: (approved: boolean, contact?: CheckedContactValues) => void }) {
  const [draft, setDraft] = useState<{ base: CheckedContactValues; values: CheckedContactValues } | null>(null);
  const [base, setBase] = useState(issued);
  // retireStaleDraft, mirrored: a re-issue whose base differs from
  // the draft's base retires the draft (render-phase adjustment).
  if (base !== issued) {
    setBase(issued);
    if (draft && (draft.base.name !== issued.name || draft.base.email !== issued.email || draft.base.phone !== issued.phone || draft.base.company !== issued.company)) setDraft(null);
  }
  const values = draft?.values ?? issued;
  const action: VoiceAction = { id: 'check-1', action: 'request_contact_check', contact: values };
  return (
    <ContactCheckCard
      action={action}
      presenterName="Sara"
      onAnswer={onAnswer}
      onDraftChange={(next) => setDraft({ base: issued, values: next })}
    />
  );
}

const renderCard = (issued: CheckedContactValues = HEARD) => {
  const onAnswer = vi.fn();
  const utils = render(<Harness issued={issued} onAnswer={onAnswer} />);
  return { onAnswer, ...utils };
};

afterEach(() => cleanup());

describe('ContactCheckCard — the on-screen check', () => {
  it('renders all four captured fields with the values as heard', () => {
    renderCard();
    expect((screen.getByLabelText('Confirmed full name') as HTMLInputElement).value).toBe('Ronald Meld');
    expect((screen.getByLabelText('Confirmed email') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Confirmed phone') as HTMLInputElement).value).toBe('954-770-6622');
    expect((screen.getByLabelText('Confirmed company') as HTMLInputElement).value).toBe('EMD Serono');
    // The as-heard note names the actual presenter, and there is
    // NO consent checkbox — this is the business's capture, not
    // the platform follow-up.
    expect(screen.getByText(/As Sara heard it/)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('shows the spelling read-back so the visitor can eyeball the name', () => {
    renderCard();
    expect(screen.getByText(/R - o - n - a - l - d \/ M - e - l - d/)).toBeTruthy();
    expect(screen.getByText(/9 5 4 7 7 0 6 6 2 2/)).toBeTruthy();
  });

  it('edit → Confirm saves EXACTLY the edited card values', () => {
    const { onAnswer } = renderCard();
    fireEvent.change(screen.getByLabelText('Confirmed full name'), { target: { value: 'Ronald Mello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Yes — save these' }));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith(true, { name: 'Ronald Mello', email: '', phone: '954-770-6622', company: 'EMD Serono' });
  });

  it('a voice correction re-issue swaps the fields in place', () => {
    const { rerender, onAnswer } = renderCard();
    const corrected: CheckedContactValues = { ...HEARD, name: 'Ronald Mello' };
    rerender(<Harness issued={corrected} onAnswer={onAnswer} />);
    expect((screen.getByLabelText('Confirmed full name') as HTMLInputElement).value).toBe('Ronald Mello');
    expect(screen.getByText(/R - o - n - a - l - d \/ M - e - l - l - o/)).toBeTruthy();
  });

  it('blocks Confirm when neither email nor phone remains, and says why', () => {
    const { onAnswer } = renderCard();
    fireEvent.change(screen.getByLabelText('Confirmed phone'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Yes — save these' }));
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('phone number or an email');
  });

  it('Not now declines without saving', () => {
    const { onAnswer } = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(onAnswer).toHaveBeenCalledWith(false);
  });
});

describe('GeminiConversation wiring — the check card in the widget', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/components/GeminiConversation.tsx'), 'utf8');
  const verbalConsent = readFileSync(path.join(process.cwd(), 'src/lib/verbalConsent.ts'), 'utf8');

  it('renders the inline check card for request_contact_check, not the modal', () => {
    expect(source).toContain("pendingAction.action === 'request_contact_check'");
    expect(source).toContain('<ContactCheckCard');
  });

  it('keeps the mic live while the check card is up', () => {
    expect(source).toContain("action.action !== 'request_contact_check'");
  });

  it('never completes the check card verbally — only the Confirm tap saves', () => {
    const completes = verbalConsent.slice(verbalConsent.indexOf('export function cardCompletesVerbally'));
    expect(completes).not.toContain('request_contact_check');
  });
});
