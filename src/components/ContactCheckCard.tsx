import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { checkedContactFromCard } from '../../supabase/functions/_shared/visitor-followup';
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

type CheckField = 'name' | 'email' | 'phone';
const CHECK_FIELDS: CheckField[] = ['name', 'email', 'phone'];

/**
 * CONTACT CHECK STRIP (2026-12-11 — Ron's EMD rehearsal direction,
 * placement + field specs same day; REDESIGNED the same evening
 * after Ron's Meridian live test). When the presenter collects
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
 * REDESIGN (2026-12-11 evening — Ron's verdict on the grown
 * strip: "this entire thing needs to be redone"): the first grown
 * layout still clipped inside the bounded shell — its ~700px
 * (presenter line + 3-line header + five fields + a 128px scroll
 * column + consent + buttons) never fit the shell's cap, so the
 * phone field was cut and the Confirm button unreachable. The
 * strip is now a SHORT FORM, not a transcript companion:
 * - NO presenter line: the captions already show her words (the
 *   CC line sits right there); duplicating the spoken line as a
 *   pseudo-caption inside the form burned the scarcest pixels in
 *   the widget. The presenterLine prop survives ONLY as the
 *   idle-collapse re-arm signal (conversation activity = the
 *   check is live); the card renders nothing from it.
 * - Header is two lines: the title ("Enter your information
 *   below") + one instruction line. No "as heard" third line.
 * - THREE fields, in form order: full name, email, phone. The
 *   website/company inputs, the spelling read-back block and the
 *   strip's internal scroll column are GONE — nothing inside the
 *   strip scrolls, ever. Website/company values the conversation
 *   collected by voice still ride the values object into the
 *   save untouched; they are simply not rendered or edited here.
 * - The shell makes room instead (index.css :has() rules keyed
 *   on .aspen-caption-region-check): while the strip is up the
 *   shell's cap rises to the full available height, the portrait
 *   yields to the compact 150×120 framing pair, and the sales
 *   actions hide until the strip closes.
 * The validator (checkedContactFromCard) needs the name plus an
 * email OR a phone — the form says exactly that.
 *
 * ONE CARD FOR EVERY FLOW (forensics, 2026-12-11 late): Ron's
 * evening Meridian re-test showed the OLD five-field card inside
 * a BOOKING flow and it was natural to suspect a second,
 * booking-specific check component. There is none: the proxy has
 * exactly one request_contact_check tool and this strip is its
 * only renderer — the booking gate issues the same action. What
 * Ron saw was the pre-redesign bundle still running in a tab
 * loaded before the redesign's deploy (a voice session never
 * reloads the page). The booking path was re-proven in the
 * real-shell harness: old card = Confirm outside shell AND
 * viewport on desktop and phone; this card = fully inside both.
 *
 * DENSITY PASS (same night, Ron's word on the card he saw: too
 * much empty space inside each field and between them): inputs
 * h-10 → h-9 with py-1, label gaps space-y-1 → space-y-0.5,
 * field stack space-y-2 → space-y-1.5, section padding py-3 →
 * py-2.5, buttons h-11 → h-10. Input text stays text-base —
 * below 16px iPhones auto-zoom on focus, which would cost more
 * room than the tighter padding saves.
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
export default function ContactCheckCard({ action, onAnswer, onDraftChange, presenterLine }: {
  action: VoiceAction;
  onAnswer: (approved: boolean, contact?: CheckedContactValues & { smsConsent?: boolean; consentSource?: 'verbal' }) => void;
  onDraftChange?: (contact: CheckedContactValues) => void;
  /** The presenter actually speaking this session — kept in the
   *  props for the parent's wiring; the redesigned strip renders
   *  no presenter-attributed text (no spoken-line echo, no
   *  "as heard" note). */
  presenterName?: string;
  /** Her current spoken line. NOT rendered (the captions show
   *  her words; the strip is a form, not a second caption line)
   *  — it survives as the idle-collapse re-arm signal: a new
   *  line means the check is being talked through right now. */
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
  const highlight = CHECK_FIELDS.includes(action.checkField as CheckField) ? (action.checkField as CheckField) : undefined;
  const fieldClass = (field: CheckField) => highlight === field ? 'border-primary ring-2 ring-primary/60' : '';
  const labelClass = (field: CheckField) => highlight === field ? 'font-bold text-foreground' : '';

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
  // instead of touching the screen. The line itself is never
  // rendered (redesign, same day) — signal only.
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
    <section aria-label={t('card.titleCheck')} onPointerDown={poke} onKeyDown={poke} className="relative flex min-h-0 w-full flex-1 flex-col gap-1.5 rounded-2xl border border-primary/40 bg-card px-3.5 py-2.5 shadow-sm">
      <button type="button" aria-label={t('card.close')} onClick={dismiss} className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
        <X className="h-5 w-5" />
      </button>
      <div className="shrink-0 space-y-0.5 pr-10">
        <h3 className="text-base font-bold leading-snug">{t('card.titleCheck')}</h3>
        <p className="text-xs leading-snug text-muted-foreground">{t('card.descCheck')}</p>
      </div>
      <div className="shrink-0 space-y-1.5">
        <label className={`block space-y-0.5 text-xs font-medium ${labelClass('name')}`}>{t('card.nameLabel')}
          <Input aria-label={t('card.nameAria')} data-highlighted={highlight === 'name' || undefined} value={values.name} maxLength={100} autoComplete="name" onChange={e => set({ name: e.target.value })} className={`h-9 py-1 text-base ${fieldClass('name')}`} />
        </label>
        <label className={`block space-y-0.5 text-xs font-medium ${labelClass('email')}`}>{t('card.emailLabel')}
          <Input aria-label={t('card.emailAria')} data-highlighted={highlight === 'email' || undefined} type="email" value={values.email} maxLength={255} autoComplete="email" onChange={e => set({ email: e.target.value })} className={`h-9 py-1 text-base ${fieldClass('email')}`} />
        </label>
        <label className={`block space-y-0.5 text-xs font-medium ${labelClass('phone')}`}>{t('card.phoneLabel')}
          <Input aria-label={t('card.phoneAria')} data-highlighted={highlight === 'phone' || undefined} type="tel" value={values.phone} maxLength={30} autoComplete="tel" onChange={e => set({ phone: e.target.value })} className={`h-9 py-1 text-base ${fieldClass('phone')}`} />
        </label>
      </div>
      <div className="shrink-0 space-y-1.5">
        <div className="space-y-1">
          <p className="text-xs font-medium">{t('card.textingQuestion')}</p>
          <label className={`flex items-start gap-2 text-xs ${consentDisabled && verbal === undefined ? 'text-muted-foreground' : ''}`}>
            <input type="checkbox" aria-label={t('card.textingConsent')} checked={consentChecked} disabled={consentDisabled} onChange={e => { poke(); setTicked(e.target.checked); }} className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{t('card.textingConsent')}</span>
          </label>
          {verbal === true && <p className="text-xs text-muted-foreground">{t('card.verbalTickNote')}</p>}
          {verbal === false && <p className="text-xs text-muted-foreground">{t('card.textingNoNote')}</p>}
          <p className="text-[11px] leading-snug text-muted-foreground">{t('card.smsDisclosure', { defaultValue: 'Msg frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Consent is not a condition of purchase.' })} <a href="/privacy" className="underline underline-offset-2">Privacy Policy</a> {' · '} <a href="/terms" className="underline underline-offset-2">Terms</a></p>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button variant="outline" onClick={dismiss} className="h-10 whitespace-nowrap">{t('card.notNow')}</Button>
          <Button onClick={confirmFields} className="h-10 flex-1 whitespace-nowrap">{t('card.confirmCheck')}</Button>
        </div>
      </div>
    </section>
  );
}
