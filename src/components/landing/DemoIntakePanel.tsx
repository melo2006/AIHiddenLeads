import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  Globe,
  Loader2,
  Mail,
  User,
  Phone,
  ChevronDown,
  FileText,
  Upload,
  X,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { formatPhoneNumber, sanitizeUrlInput } from "@/lib/formatters";
import aspenPortrait from "@/assets/aspen-video-frame-final.webp";
import type { DemoLeadData } from "@/components/landing/demo-results/demoResultsUtils";
import {
  DEMO_CONSENT_DISCLOSURE,
  DEMO_SMS_CONSENT_LABEL,
  DEMO_TEST_TOGGLE,
  SMS_VERIFICATION_ENABLED,
  requestDemoCode,
  shouldVerifyDemo,
} from "@/lib/demoVerification";
import { trackCampaignEvent } from "@/lib/campaignTracking";

/**
 * Demo-mode intake: the chat-widget-style form that replaces the heavy /demo
 * page form (Verified Demo Gate, phase 1). Aspen's portrait heads the card;
 * the fields are name / email / phone / website URL, an OPTIONAL unchecked
 * SMS-consent checkbox sits above the action (Telnyx TFV fix — ticking it
 * is the only way a website demo lead consents to texts; the choice is
 * recorded on the lead via set_demo_lead_sms_consent), the consent
 * disclosure sits directly at the action, and submitting creates the lead, sends the
 * 4-digit verification code (email — the live channel) and hands the parent
 * everything it needs to navigate into the gated demo. Advanced teaching
 * options (extra page, crawl depth, documents) stay available collapsed —
 * they are page-level extras, not part of the in-widget intake.
 */

const MAX_FILES = 3;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_FILE_TYPES = [
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export const normalizeDemoUrl = (raw: string): string => {
  let url = raw.trim().replace(/^["']+|["']+$/g, "").trim();
  url = url.replace(/^(?:https?:\/\/)/i, "");
  url = url.replace(/\/+$/, "");
  if (!url) return raw.trim();
  return `https://${url}`;
};

const looksLikeDomain = (value: string) => {
  const host = value
    .trim()
    .replace(/^(?:https?:\/\/)/i, "")
    .replace(/^www\./i, "")
    .split(/[/?#]/)[0];
  return /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/.test(host);
};

export const extractBusinessName = (url: string): string => {
  try {
    const clean = url.replace(/^(?:https?:\/\/)/i, "").replace(/^www\./i, "");
    const domain = clean.split("/")[0].split(".")[0];
    // Nothing derivable from the host: use a neutral phrase that reads
    // as a description, never the bare word "Business" as a fake name.
    if (!domain) return "this business";
    return domain.charAt(0).toUpperCase() + domain.slice(1);
  } catch {
    return "this business";
  }
};

const buildFormSchema = (t: (key: string) => string) =>
  z.object({
    fullName: z.string().trim().min(1, t("intake.errName")),
    phone: z.string().trim().max(30).optional().or(z.literal("")),
    email: z.string().trim().email(t("intake.errEmail")),
    url: z
      .string()
      .trim()
      .min(1, t("intake.errUrlRequired"))
      .max(255)
      .refine((v) => looksLikeDomain(v), { message: t("intake.errUrlInvalid") })
      .transform(normalizeDemoUrl),
  });

export interface DemoIntakeReady {
  leadData: DemoLeadData;
  gateChannel: "email" | "sms";
  maskedTarget: string;
  /** Whether the verification gate applies to this demo session (TEST-ONLY toggle — see DEMO_TEST_TOGGLE). */
  verifyDemo: boolean;
}

interface Props {
  url: string;
  onUrlChange: (value: string) => void;
  auditBusinessName?: string;
  onReady: (ready: DemoIntakeReady) => void;
}

export default function DemoIntakePanel({ url, onUrlChange, auditBusinessName, onReady }: Props) {
  const { t } = useTranslation();
  const formSchema = useMemo(() => buildFormSchema(t), [t]);
  const { toast } = useToast();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  // OPTIONAL SMS consent (Telnyx TFV fix): unchecked by default, never
  // required — submission proceeds identically either way; the value is
  // recorded on the lead after creation (see handleSubmit).
  const [smsConsent, setSmsConsent] = useState(false);
  const [channel, setChannel] = useState<"email" | "sms">("email");
  // TEST-ONLY toggle (DEMO_TEST_TOGGLE): default OFF so testers can walk the
  // flow with no code step; ON runs the real verification gate.
  const [verifyDemoChoice, setVerifyDemoChoice] = useState(false);
  const verifyDemo = shouldVerifyDemo(verifyDemoChoice);
  const [secondaryUrl, setSecondaryUrl] = useState("");
  const [crawlDepth, setCrawlDepth] = useState<1 | 2>(1);
  const [files, setFiles] = useState<File[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFileAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    const valid = incoming.filter((f) => {
      if (!ALLOWED_FILE_TYPES.includes(f.type)) {
        toast({ title: t("intake.toastUnsupportedTitle"), description: t("intake.toastUnsupportedDesc", { name: f.name }), variant: "destructive" });
        return false;
      }
      if (f.size > MAX_FILE_SIZE) {
        toast({ title: t("intake.toastTooLargeTitle"), description: t("intake.toastTooLargeDesc", { name: f.name }), variant: "destructive" });
        return false;
      }
      return true;
    });
    setFiles((prev) => [...prev, ...valid].slice(0, MAX_FILES));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const uploadFiles = async (leadId: string) => {
    const paths: string[] = [];
    for (const file of files) {
      const ext = file.name.split(".").pop() || "bin";
      const filePath = `${leadId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("lead-uploads").upload(filePath, file);
      if (error) {
        console.error("File upload error:", error);
        continue;
      }
      paths.push(filePath);
    }
    return paths;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsed = formSchema.safeParse({ fullName, phone, email, url });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      toast({
        title: t("intake.toastAlmostTitle"),
        description: first?.message || t("intake.toastAlmostDesc"),
        variant: "destructive",
      });
      return;
    }

    const { fullName: name, phone: ph, email: em, url: websiteUrl } = parsed.data;
    const businessName = auditBusinessName?.trim() || extractBusinessName(websiteUrl);

    setIsSubmitting(true);
    try {
      void trackCampaignEvent("scan_started");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped RPC (same cast the original TryDemo used)
      const { data: leadId, error } = await (supabase as any).rpc("create_demo_lead", {
        _business_name: businessName,
        _full_name: name,
        _phone: ph,
        _email: em,
        _website_url: websiteUrl,
        _niche: "general",
        _secondary_url: secondaryUrl.trim() ? normalizeDemoUrl(secondaryUrl) : null,
      });
      if (error) throw error;
      if (!leadId) throw new Error(t("intake.leadNotCreated"));

      // Record the SMS checkbox choice on the lead (leads.sms_consent —
      // the follow-up pack column). Best-effort like the uploads attach
      // below: a failed write must never block the demo.
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped RPC (same cast as create_demo_lead above)
        const { error: consentError } = await (supabase as any).rpc("set_demo_lead_sms_consent", {
          _lead_id: leadId,
          _sms_consent: smsConsent,
        });
        if (consentError) console.error("Could not record SMS consent:", consentError);
      } catch (consentErr) {
        console.error("Could not record SMS consent:", consentErr);
      }

      let filePaths: string[] = [];
      if (files.length > 0) {
        filePaths = await uploadFiles(leadId);
        if (filePaths.length > 0) {
          try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped RPC (same cast the original TryDemo used)
            await (supabase as any).rpc("set_demo_lead_uploads", { _lead_id: leadId, _uploaded_files: filePaths });
          } catch (uploadErr) {
            console.error("Could not attach uploads:", uploadErr);
          }
        }
      }

      // Verified Demo Gate: send the 4-digit code now (email is the live
      // channel in phase 1) so it lands while the demo builds. TEST-ONLY
      // toggle OFF skips this entirely — no code, no gate, and the lead
      // keeps its default flags (contact_verified=false,
      // code_not_completed=false), so a test skip never looks abandoned.
      let sentMaskedTarget: string | null = null;
      if (verifyDemo) {
        const codeResult = await requestDemoCode(leadId, "email", em);
        // NOTE: tsconfig strict:false disables discriminant narrowing on the
        // result union — compare `ok` explicitly instead of relying on `!ok`.
        if (codeResult.ok === false) {
          throw new Error(
            codeResult.error === "resend_cooldown"
              ? t("intake.codeResendCooldown")
              : t("intake.codeSendFailed"),
          );
        }
        sentMaskedTarget = codeResult.ok === true ? codeResult.maskedTarget : null;
      }

      const leadData: DemoLeadData = {
        leadId,
        previewVersion: new Date().toISOString(),
        fullName: name,
        phone: ph,
        email: em,
        businessName,
        websiteUrl,
        niche: "general",
        secondaryUrls: secondaryUrl.trim() ? [normalizeDemoUrl(secondaryUrl)] : [],
        uploadedFiles: filePaths,
        crawlDepth,
      };

      onReady({ leadData, gateChannel: "email", maskedTarget: sentMaskedTarget || em, verifyDemo });
    } catch (err) {
      console.error("Demo intake error:", err);
      toast({
        title: t("intake.toastErrorTitle"),
        description: err instanceof Error ? err.message : t("intake.toastErrorDesc"),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.form
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.3 }}
      onSubmit={handleSubmit}
      className="w-full space-y-2.5 rounded-[1.75rem] border border-border bg-card/80 p-3.5 shadow-xl backdrop-blur-sm sm:space-y-3 sm:p-5"
      aria-label={t("intake.formAria")}
    >
      {/* Aspen heads the intake, like the expanded widget. The portrait is a
          plain img of the approved still: PersonPortrait's shared widget CSS
          (.aspen-person-portrait) pins the image to the 234x188 livebox box,
          which inside this 56px circle rendered as a squashed face sliver.
          h-full/w-full + object-cover/object-top gives the face-dominant
          head-and-shoulders crop at any container size. */}
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-primary/50 bg-primary/10 sm:h-14 sm:w-14">
          <img
            src={aspenPortrait}
            alt="Aspen"
            width={512}
            height={512}
            decoding="async"
            draggable={false}
            className="h-full w-full object-cover object-top"
          />
        </div>
        <div className="min-w-0 text-left">
          <p className="text-[13px] font-bold text-foreground sm:text-sm">{t("intake.greetingTitle")}</p>
          <p className="text-[11px] leading-snug text-muted-foreground sm:text-xs">
            {t("intake.greetingBody")}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="relative">
          <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("intake.namePlaceholder")}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="h-11 rounded-xl border-border bg-card pl-9 text-sm focus-visible:ring-primary sm:h-12"
            disabled={isSubmitting}
            aria-label={t("intake.nameAria")}
          />
        </div>
        <div className="relative">
          <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("intake.phonePlaceholder")}
            type="tel"
            value={phone}
            onChange={(e) => setPhone(formatPhoneNumber(e.target.value))}
            className="h-11 rounded-xl border-border bg-card pl-9 text-sm focus-visible:ring-primary sm:h-12"
            disabled={isSubmitting}
            aria-label={t("intake.phoneAria")}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="relative">
          <Globe className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("intake.urlPlaceholder")}
            value={url}
            onChange={(e) => onUrlChange(sanitizeUrlInput(e.target.value))}
            onBlur={() => {
              if (url.trim()) {
                const normalized = normalizeDemoUrl(url);
                if (normalized !== url) onUrlChange(normalized);
              }
            }}
            className="h-11 rounded-xl border-border bg-card pl-9 text-sm focus-visible:ring-primary sm:h-12"
            disabled={isSubmitting}
            aria-label={t("intake.urlAria")}
          />
        </div>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("intake.emailPlaceholder")}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 rounded-xl border-border bg-card pl-9 text-sm focus-visible:ring-primary sm:h-12"
            disabled={isSubmitting}
            aria-label={t("intake.emailAria")}
          />
        </div>
      </div>

      {/* Verification channel choice — one channel only (pointless while the TEST-ONLY toggle skips verification, so hidden then) */}
      {verifyDemo && (
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("intake.channelAria")}>
        <button
          type="button"
          role="radio"
          aria-checked={channel === "email"}
          onClick={() => setChannel("email")}
          className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
            channel === "email" ? "border-primary bg-primary/10" : "border-border bg-card/60 hover:border-primary/50"
          }`}
        >
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Mail className="h-3.5 w-3.5 text-primary" /> {t("intake.channelEmailTitle")}
          </span>
          <span className="mt-0.5 block text-[10px] text-muted-foreground">{t("intake.channelEmailHint")}</span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={channel === "sms"}
          disabled={!SMS_VERIFICATION_ENABLED}
          onClick={() => SMS_VERIFICATION_ENABLED && setChannel("sms")}
          className="rounded-xl border border-border bg-card/40 px-3 py-2.5 text-left opacity-70"
          title={SMS_VERIFICATION_ENABLED ? undefined : t("intake.channelSmsTitleAttr")}
        >
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <MessageSquareText className="h-3.5 w-3.5 text-primary" /> {t("intake.channelSmsTitle")}
            {!SMS_VERIFICATION_ENABLED && (
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted-foreground">{t("intake.channelSmsSoon")}</span>
            )}
          </span>
          <span className="mt-0.5 block text-[10px] text-muted-foreground">
            {SMS_VERIFICATION_ENABLED ? t("intake.channelSmsSentHint") : t("intake.channelSmsSoonHint")}
          </span>
        </button>
      </div>
      )}

      {/* Advanced teaching options (page-level extras, collapsed) */}
      <div className="rounded-xl border border-border bg-card/40 text-left">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-foreground/90"
        >
          <span className="flex items-center gap-2">
            <FileText className="h-3.5 w-3.5 text-primary" />
            {t("intake.advancedTitle")}
          </span>
          <ChevronDown className={`h-4 w-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`} />
        </button>
        {showAdvanced && (
          <div className="space-y-3 px-4 pb-4">
            <div className="relative">
              <Globe className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={t("intake.secondaryUrlPlaceholder")}
                value={secondaryUrl}
                onChange={(e) => setSecondaryUrl(sanitizeUrlInput(e.target.value))}
                className="h-11 rounded-xl border-border bg-card pl-9 text-sm focus-visible:ring-primary"
                disabled={isSubmitting}
              />
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-foreground/80">{t("intake.depthTitle")}</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: 1 as const, label: t("intake.depth1Label"), hint: t("intake.depth1Hint") },
                  { value: 2 as const, label: t("intake.depth2Label"), hint: t("intake.depth2Hint") },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCrawlDepth(opt.value)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                      crawlDepth === opt.value ? "border-primary bg-primary/10" : "border-border bg-card/60 hover:border-primary/50"
                    }`}
                  >
                    <span className="block text-[11px] font-semibold leading-tight text-foreground">{opt.label}</span>
                    <span className="block text-[10px] text-muted-foreground">{opt.hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <input ref={fileInputRef} type="file" multiple accept=".pdf,.txt,.md,.csv,.doc,.docx" onChange={handleFileAdd} className="hidden" />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSubmitting || files.length >= MAX_FILES}
                className="h-9 gap-1.5 rounded-xl text-xs"
              >
                <Upload className="h-3.5 w-3.5" /> {t("intake.uploadButton", { max: MAX_FILES })}
              </Button>
              {files.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {files.map((file, index) => (
                    <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card/60 px-2.5 py-1.5">
                      <span className="truncate text-[11px] text-foreground/90">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={t("intake.removeFile", { name: file.name })}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* TEST-ONLY toggle (DEMO_TEST_TOGGLE in lib/demoVerification.ts) — remove at public launch. */}
      {DEMO_TEST_TOGGLE && (
        <div className="flex items-center justify-between px-1">
          <label htmlFor="demo-verify-toggle" className="text-[11px] font-medium text-muted-foreground">
            {t("intake.verifyToggleLabel")} <span className="text-muted-foreground/70">{t("intake.verifyToggleHint")}</span>
          </label>
          <Switch
            id="demo-verify-toggle"
            checked={verifyDemoChoice}
            onCheckedChange={setVerifyDemoChoice}
            disabled={isSubmitting}
            aria-label={t("intake.verifyToggleAria")}
          />
        </div>
      )}

      {/* OPTIONAL SMS consent (Telnyx TFV fix): a real checkbox, unchecked
          by default — the demo starts and completes identically whether or
          not it is ticked. Ticking it is the only website path that grants
          SMS consent; the choice is recorded on the lead at submit. */}
      <div className="flex items-start gap-2.5 px-1 text-left">
        <Checkbox
          id="demo-sms-consent"
          checked={smsConsent}
          onCheckedChange={(value) => setSmsConsent(value === true)}
          disabled={isSubmitting}
          aria-label={t("intake.smsConsentAria")}
          className="mt-0.5"
        />
        <div>
          <label htmlFor="demo-sms-consent" className="cursor-pointer text-[11px] leading-snug text-muted-foreground">
            {t("consent.smsLabel", { defaultValue: DEMO_SMS_CONSENT_LABEL })}
          </label>
          {/* Privacy/Terms hyperlinks directly at the opt-in (Telnyx TFV
              case #883917 — Allen Rhodes required them at the opt-in point;
              same pattern as the in-conversation contact cards). */}
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            <a href="/privacy" className="underline underline-offset-2">Privacy Policy</a> {' · '} <a href="/terms" className="underline underline-offset-2">Terms</a>
          </p>
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting || !url.trim() || !fullName.trim() || !email.trim()}
        className="h-12 w-full rounded-xl bg-primary text-base font-bold text-primary-foreground shadow-[0_0_30px_-5px_hsl(var(--primary)/0.4)] transition-all hover:bg-primary/90 hover:shadow-[0_0_40px_-5px_hsl(var(--primary)/0.6)] sm:h-14"
      >
        {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" /> : t("intake.submit", { defaultValue: "Show me my talking website" })}
      </Button>

      {/* Consent disclosure — directly at the action; texts are governed by the optional checkbox above, never by continuing */}
      <p className="flex items-start gap-1.5 px-1 text-left text-[10px] leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
        <span>{t("consent.disclosure", { defaultValue: DEMO_CONSENT_DISCLOSURE })}</span>
      </p>

      {/* Trust line under the action: the demo costs nothing and never touches the live site */}
      <p className="text-center text-[11px] font-medium text-muted-foreground">
        {t("intake.trustLine", { defaultValue: "Free · No credit card · Your site is never changed" })}
      </p>
    </motion.form>
  );
}
