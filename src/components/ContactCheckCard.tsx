import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { checkedContactFromCard, contactReadback } from '../../supabase/functions/_shared/visitor-followup';
import type { VoiceAction } from './VoiceActionConfirmation';

export interface CheckedContactValues { name: string; email: string; phone: string; company: string; website: string }

/** No-interaction lifetime of the strip (2026-12-11 placement
 *  spec): a visitor who never touches it has moved on — the strip
 *  collapses back to captions and the details stay unconfirmed.
 *  Any touch, keystroke or focus restarts the clock — and so
 *  does CONVERSATION ACTIVITY (growth fix, same day): a new
 *  presenter line or a new checkField means the check is live
 *  and being talked through, which is exactly when the old
 *  pointer-only timer used to kill it mid-check. */
export const CHECK_STRIP_IDLE_MS = 60_000;

type CheckField = 'name' | 'phone' | 'email' | 'website' | 'company';
const CHECK_FIELDS: CheckField[] = ['name', 'phone', 'email', 'website', 'company'];

/**
 * CONTACT CHECK STRIP (2026-12-11 — Ron's EMD rehearsal direction,
 * placement + field specs same day). When the presenter collects
 * contact details IN ROLE for the business (a callback name and
 * number, a quote, a service request), the heard values land HERE
 * — in the widget's CAPTION SLOT, the strip right below the
 * avatar and above the voice controls, substituted for the
 * caption line while capture is on (never a pop-up over her face;
 * the same strip on phone and desktop, captions on or off). The
 * failure this replaces: a purely verbal capture where
 * speech-to-text garbled a spelled surname twice, the read-back
 * loop churned, and nothing was ever saved. Names are easy to
 * mis-hear; the strip is the source of truth.
 *
 * FIVE FIELDS (Ron's order): full name, phone, email — the three
 * mains — then the OPTIONAL pair, website and business name:
 * shown and fillable, never blocking the confirm when empty.
 * GROWTH (2026-12-11, Ron's Meridian run): the strip does NOT
 * keep the caption slot's 86px height — the caption region grows
 * to fit it (.aspen-caption-region-check in index.css), so the
 * presenter line, the header, the three mains, the consent row
 * and the buttons are ALL in flow at once, no scrolling to reach
 * the confirm. Only the optional pair and the spelling read-back
 * ride the strip's own slim, theme-aware scroll column (native
 * momentum touch scrolling, overscroll contained), and the strip
 * AUTO-SCROLLS that column to the optional field the presenter
 * is asking about (the proxy's checkField, highlighted). Her
 * current spoken line shows as text at the top of the strip, so
 * a captions-on visitor loses nothing while the captions are
 * substituted.
 *
 * CONSENT ROW: always at the bottom of the strip, a checkbox with
 * the texting-consent wording — and it starts UNCHECKED, always
 * (pre-ticked consent is not valid consent; Ron's platform rule).
 * Only the visitor's own tap ticks it — or their spoken yes to
 * her ask, which ticks it VISIBLY (the proxy re-sends the strip
 * with smsConsentVerbal and the box locks to their answer). The
 * answer and its source (strip_checkbox vs verbal) are recorded
 * with the save; an unticked box records nothing.
 *
 * Fully controlled by the parent (GeminiConversation's draft
 * store): field values render from props and every keystroke
 * lifts through onDraftChange. When the presenter corrects a
 * detail by voice, the proxy re-sends the strip with the new
 * base; the parent's stale-draft rule retires the old draft and
 * the strip re-renders with the corrected values. The consent
 * tick is NOT part of the draft (the modal card's rule: consent
 * is re-given on every presentation). The strip never completes
 * verbally: only the "Yes, it's correct" tap saves, and the
 * saved values are exactly what the strip shows.
 */
export default function ContactCheckCard({ action, onAnswer, onDraftChange, presenterName, presenterLine }: {
  action: VoiceAction;
  onAnswer: (approved: boolean, contact?: CheckedContactValues & { smsConsent?: boolean; consentSource?: 'verbal' }) => void;
  onDraftChange?: (contact: CheckedContactValues) => void;
  /** The presenter actually speaking this session — the "as heard"
   *  note names her/him, never a hardcoded Aspen. */
  presenterName?: string;
  /** Her current spoken line, shown as text at the top of the
   *  strip while it substitutes the captions — a captions-on
   *  visitor loses nothing while the strip is up. */
  presenterLine?: string;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const [ticked, setTicked] = useState(false);
  const values: CheckedContactValues = {
    name: action.contact?.name ?? '',
    email: action.contact?.email ?? '',
    phone: action.contact?.phone ?? '',
    company: action.contact?.company ?? '',
    website: action.contact?.website ?? '',
  };
  const spelling = contactReadback(values);
  const highlight = CHECK_FIELDS.includes(action.checkField as CheckField) ? (action.checkField as CheckField) : undefined;
  const fieldClass = (field: CheckField) => highlight === field ? 'border-primary ring-2 ring-primary/60' : '';
  const labelClass = (field: CheckField) => highlight === field ? 'font-bold text-foreground' : '';

  // AUTO-SCROLL: an OPTIONAL field she is asking about (website /
  // company — the mains live in the fixed flow now and are always
  // visible) is brought into view inside the strip's own scroll
  // column — a manual scrollTo on the container, so the page
  // outside never moves.
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fieldRefs = useRef<Partial<Record<CheckField, HTMLLabelElement | null>>>({});
  useEffect(() => {
    if (!highlight) return;
    const container = scrollRef.current;
    const el = fieldRefs.current[highlight];
    if (!container || !el || !container.contains(el)) return;
    const target = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    if (typeof container.scrollTo === 'function') container.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
  }, [highlight, action.id]);

  // CONSENT: the box is the visitor's. A verbal answer locks it
  // to what they said (the proxy re-sends the strip); otherwise
  // only their tap moves it, and only with a number to text.
  const verbal = typeof action.smsConsentVerbal === 'boolean' ? action.smsConsentVerbal : undefined;
  const consentChecked = verbal !== undefined ? verbal : ticked;
  const consentDisabled = verbal !== undefined || !values.phone.trim();

  // IDLE COLLAPSE: no interaction at all → the strip hands the
  // slot back to the captions, details unconfirmed.
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answeredRef = useRef(false);
  const armIdle = () => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      if (answeredRef.current) return;
      answeredRef.current = true;
      onAnswer(false);
    }, CHECK_STRIP_IDLE_MS);
  };
  useEffect(() => {
    armIdle();
    return () => { if (idleTimerRef.current) clearTimeout(idleTimerRef.current); };
    // Armed once per presentation; interactions re-arm via poke().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action.id]);
  const poke = () => { if (!answeredRef.current) armIdle(); };
  // CONVERSATION ACTIVITY re-arms the idle clock too (growth fix,
  // 2026-12-11): her spoken line advancing, or the highlight
  // moving to a new field, means the check is being talked
  // through right now — the strip must not collapse under an
  // active check just because the visitor is answering by voice
  // instead of touching the screen.
  useEffect(() => { poke(); }, [presenterLine, highlight]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = (contact: CheckedContactValues & { smsConsent?: boolean; consentSource?: 'verbal' }) => {
    answeredRef.current = true;
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    onAnswer(true, contact);
  };
  const dismiss = () => {
    answeredRef.current = true;
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    onAnswer(false);
  };
  const set = (patch: Partial<CheckedContactValues>) => { poke(); setError(''); onDraftChange?.({ ...values, ...patch }); };
  const confirmFields = () => {
    poke();
    try {
      const valid = checkedContactFromCard(values);
      if (verbal !== undefined) finish({ ...valid, smsConsent: verbal, consentSource: 'verbal' });
      else if (ticked && values.phone.trim()) finish({ ...valid, smsConsent: true });
      else finish(valid);
    } catch (e) { setError(e instanceof Error ? e.message : t('card.checkDetails')); }
  };

  return (
    <section aria-label={t('card.titleCheck')} onPointerDown={poke} onKeyDown={poke} className="relative flex min-h-0 w-full flex-1 flex-col gap-3 rounded-2xl border border-primary/40 bg-card p-4 shadow-sm">
      <button type="button" aria-label={t('card.close')} onClick={dismiss} className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
        <X className="h-5 w-5" />
      </button>
      {presenterLine?.trim() && (
        <p className="shrink-0 pr-10 text-sm italic leading-snug text-muted-foreground">
          <span className="font-semibold not-italic">{presenterName || 'Aspen'}:</span> {presenterLine.trim()}
        </p>
      )}
      <div className="shrink-0 space-y-1 pr-10">
        <h3 className="text-base font-bold leading-snug">{t('card.titleCheck')}</h3>
        <p className="text-sm text-muted-foreground">{t('card.descCheck')}</p>
        <p className="text-xs text-muted-foreground">{t('card.asHeardNote', { name: presenterName || 'Aspen' })}</p>
      </div>
      <div className="shrink-0 space-y-3">
        <label ref={el => { fieldRefs.current.name = el; }} className={`block space-y-1 text-sm font-medium ${labelClass('name')}`}>{t('card.nameLabel')}
          <Input aria-label={t('card.nameAria')} data-highlighted={highlight === 'name' || undefined} value={values.name} maxLength={100} autoComplete="name" onChange={e => set({ name: e.target.value })} className={`h-12 text-base ${fieldClass('name')}`} />
        </label>
        <label ref={el => { fieldRefs.current.phone = el; }} className={`block space-y-1 text-sm font-medium ${labelClass('phone')}`}>{t('card.phoneLabel')}
          <Input aria-label={t('card.phoneAria')} data-highlighted={highlight === 'phone' || undefined} type="tel" value={values.phone} maxLength={30} autoComplete="tel" onChange={e => set({ phone: e.target.value })} className={`h-12 text-base ${fieldClass('phone')}`} />
        </label>
        <label ref={el => { fieldRefs.current.email = el; }} className={`block space-y-1 text-sm font-medium ${labelClass('email')}`}>{t('card.emailLabel')}
          <Input aria-label={t('card.emailAria')} data-highlighted={highlight === 'email' || undefined} type="email" value={values.email} maxLength={255} autoComplete="email" onChange={e => set({ email: e.target.value })} className={`h-12 text-base ${fieldClass('email')}`} />
        </label>
      </div>
      <div ref={scrollRef} className="aspen-check-scroll relative h-32 min-h-0 shrink space-y-3 overflow-y-auto overscroll-contain pr-0.5" style={{ WebkitOverflowScrolling: 'touch' }}>
        <label ref={el => { fieldRefs.current.website = el; }} className={`block space-y-1 text-sm font-medium ${labelClass('website')}`}>{t('card.urlLabel')}
          <Input aria-label={t('card.urlAria')} data-highlighted={highlight === 'website' || undefined} type="url" inputMode="url" value={values.website} maxLength={255} autoComplete="url" onChange={e => set({ website: e.target.value })} className={`h-12 text-base ${fieldClass('website')}`} />
        </label>
        <label ref={el => { fieldRefs.current.company = el; }} className={`block space-y-1 text-sm font-medium ${labelClass('company')}`}>{t('card.companyLabel')}
          <Input aria-label={t('card.companyAria')} data-highlighted={highlight === 'company' || undefined} value={values.company} maxLength={100} autoComplete="organization" onChange={e => set({ company: e.target.value })} className={`h-12 text-base ${fieldClass('company')}`} />
        </label>
        <div className="space-y-1 border-y border-border py-2 text-sm text-muted-foreground">
          {spelling.name && <p className="break-words">{t('card.nameSpelling')} {spelling.name}</p>}
          {spelling.email && <p className="break-words">{t('card.emailSpelling')} {spelling.email}</p>}
          {spelling.phone && <p className="break-words">{t('card.phoneDigits')} {spelling.phone}</p>}
          {values.company.trim() && <p className="break-words">{t('card.companyLabel')}: {values.company.trim()}</p>}
        </div>
      </div>
      <div className="shrink-0 space-y-2">
        <div className="space-y-1">
          <p className="text-sm font-medium">{t('card.textingQuestion')}</p>
          <label className={`flex items-start gap-2 text-sm ${consentDisabled && verbal === undefined ? 'text-muted-foreground' : ''}`}>
            <input type="checkbox" aria-label={t('card.textingConsent')} checked={consentChecked} disabled={consentDisabled} onChange={e => { poke(); setTicked(e.target.checked); }} className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{t('card.textingConsent')}</span>
          </label>
          {verbal === true && <p className="text-xs text-muted-foreground">{t('card.verbalTickNote')}</p>}
          {verbal === false && <p className="text-xs text-muted-foreground">{t('card.textingNoNote')}</p>}
          <p className="text-[11px] leading-snug text-muted-foreground">{t('card.smsDisclosure', { defaultValue: 'Msg frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Consent is not a condition of purchase.' })} <a href="/privacy" className="underline underline-offset-2">Privacy Policy</a> {' · '} <a href="/terms" className="underline underline-offset-2">Terms</a></p>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button variant="outline" onClick={dismiss} className="h-11">{t('card.notNow')}</Button>
          <Button onClick={confirmFields} className="h-11 flex-1">{t('card.confirmCheck')}</Button>
        </div>
      </div>
    </section>
  );
}
