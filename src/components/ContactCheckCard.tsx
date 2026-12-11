import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { checkedContactFromCard, contactReadback } from '../../supabase/functions/_shared/visitor-followup';
import type { VoiceAction } from './VoiceActionConfirmation';

export interface CheckedContactValues { name: string; email: string; phone: string; company: string }

/**
 * CONTACT CHECK CARD (2026-12-11 — Ron's EMD rehearsal direction).
 *
 * When the presenter collects contact details IN ROLE for the
 * business (a callback name and number, a quote, a service
 * request), the heard values land HERE, inline in the chat area —
 * full name, email, phone, company — for the visitor to eyeball,
 * tap-correct and Confirm. The failure this replaces: a purely
 * verbal capture where speech-to-text garbled a spelled surname
 * twice, the read-back loop churned, and nothing was ever saved.
 * Names are easy to mis-hear; the card is the source of truth.
 *
 * Deliberately NOT the modal VoiceActionConfirmation:
 *  - it renders inline under the transcript, so the conversation
 *    stays in view and the typed chat keeps working beside it;
 *  - it carries NO consent checkbox — it is the business's own
 *    capture, not the platform follow-up (texting consent rides
 *    the verbal ask, exactly as the capture ritual states);
 *  - it never completes verbally: only the Confirm tap saves, and
 *    the proxy stays live while it is up, so a voice correction
 *    re-issues the card with the fixed details.
 *
 * Fully controlled by the parent (GeminiConversation's draft
 * store): the values render from props and every keystroke lifts
 * through onDraftChange. When the presenter corrects a detail by
 * voice, the proxy re-sends the card with the new base; the
 * parent's stale-draft rule retires the old draft and this card
 * simply re-renders with the corrected values — no local state to
 * go stale. The only local state is the validation error line.
 */
export default function ContactCheckCard({ action, onAnswer, onDraftChange, presenterName }: {
  action: VoiceAction;
  onAnswer: (approved: boolean, contact?: CheckedContactValues) => void;
  onDraftChange?: (contact: CheckedContactValues) => void;
  /** The presenter actually speaking this session — the "as heard"
   *  note names her/him, never a hardcoded Aspen. */
  presenterName?: string;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const values: CheckedContactValues = {
    name: action.contact?.name ?? '',
    email: action.contact?.email ?? '',
    phone: action.contact?.phone ?? '',
    company: action.contact?.company ?? '',
  };
  const spelling = contactReadback(values);
  const set = (patch: Partial<CheckedContactValues>) => { setError(''); onDraftChange?.({ ...values, ...patch }); };
  const confirm = () => {
    try {
      // The same validator the proxy re-runs server-side: what
      // passes here is EXACTLY what gets saved — the card's values,
      // nothing added, nothing re-heard.
      onAnswer(true, checkedContactFromCard(values));
    } catch (e) { setError(e instanceof Error ? e.message : t('card.checkDetails')); }
  };
  return (
    <section aria-label={t('card.titleCheck')} className="relative w-full space-y-3 rounded-2xl border border-primary/40 bg-card p-4 shadow-sm">
      <button type="button" aria-label={t('card.close')} onClick={() => onAnswer(false)} className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
        <X className="h-5 w-5" />
      </button>
      <div className="space-y-1 pr-10">
        <h3 className="text-base font-bold leading-snug">{t('card.titleCheck')}</h3>
        <p className="text-sm text-muted-foreground">{t('card.descCheck')}</p>
        <p className="text-xs text-muted-foreground">{t('card.asHeardNote', { name: presenterName || 'Aspen' })}</p>
      </div>
      <div className="space-y-3">
        <label className="block space-y-1 text-sm font-medium">{t('card.nameLabel')}
          <Input aria-label={t('card.nameAria')} value={values.name} maxLength={100} autoComplete="name" onChange={e => set({ name: e.target.value })} className="h-12 text-base" />
        </label>
        <label className="block space-y-1 text-sm font-medium">{t('card.emailLabel')}
          <Input aria-label={t('card.emailAria')} type="email" value={values.email} maxLength={255} autoComplete="email" onChange={e => set({ email: e.target.value })} className="h-12 text-base" />
        </label>
        <label className="block space-y-1 text-sm font-medium">{t('card.phoneLabel')}
          <Input aria-label={t('card.phoneAria')} type="tel" value={values.phone} maxLength={30} autoComplete="tel" onChange={e => set({ phone: e.target.value })} className="h-12 text-base" />
        </label>
        <label className="block space-y-1 text-sm font-medium">{t('card.companyLabel')}
          <Input aria-label={t('card.companyAria')} value={values.company} maxLength={100} autoComplete="organization" onChange={e => set({ company: e.target.value })} className="h-12 text-base" />
        </label>
      </div>
      <div className="space-y-1 border-y border-border py-2 text-sm text-muted-foreground">
        {spelling.name && <p className="break-words">{t('card.nameSpelling')} {spelling.name}</p>}
        {spelling.email && <p className="break-words">{t('card.emailSpelling')} {spelling.email}</p>}
        {spelling.phone && <p className="break-words">{t('card.phoneDigits')} {spelling.phone}</p>}
        {values.company.trim() && <p className="break-words">{t('card.companyLabel')}: {values.company.trim()}</p>}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => onAnswer(false)} className="h-11">{t('card.notNow')}</Button>
        <Button onClick={confirm} className="h-11 flex-1">{t('card.confirmCheck')}</Button>
      </div>
    </section>
  );
}
