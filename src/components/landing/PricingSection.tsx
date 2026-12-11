import CompetitorComparison from "./CompetitorComparison";
import { motion } from "framer-motion";
import { Check, Sparkles, Zap, Crown, Info } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link, useNavigate } from "react-router-dom";
import { formatSetupWaiverEnd } from "@/lib/setupWaiver";

const tiers = [
  {
    key: "essentials",
    price: 99,
    priceBRL: 499,
    setupFee: 99,
    setupFeeBRL: 499,
    originalSetup: 99,
    originalSetupBRL: 499,
    icon: Zap,
    popular: false,
    checkoutPlan: "essentials",
    featureCount: 10,
    minutes: 400,
    calls: 100,
    avatarPrice: 79,
    avatarTotal: 178,
    leads: 50,
  },
  {
    key: "growth",
    price: 199,
    priceBRL: 999,
    setupFee: 199,
    setupFeeBRL: 999,
    originalSetup: 199,
    originalSetupBRL: 999,
    icon: Sparkles,
    popular: true,
    checkoutPlan: "growth",
    featureCount: 10,
    minutes: 1200,
    calls: 300,
    avatarPrice: 119,
    avatarTotal: 318,
    leads: 100,
  },
  {
    key: "full",
    price: 349,
    priceBRL: 1749,
    setupFee: null,
    setupFeeBRL: null,
    originalSetup: 349,
    originalSetupBRL: 1749,
    icon: Crown,
    popular: false,
    checkoutPlan: "fullservice",
    featureCount: 10,
    minutes: 2500,
    calls: 625,
    avatarPrice: 179,
    avatarTotal: 528,
    leads: 200,
  },
] as const;

// Static feature lists by language are kept inline here as fallback English (keeps payload simple).
// They're tier-specific operational features we don't translate per-character — using i18n.exists pattern.
const FEATURES: Record<string, Record<string, string[]>> = {
  en: {
    essentials: [
      "State-of-the-art neural voice — natural, human-like speech, not robotic text-to-speech",
      "Real two-way conversation — visitors can interrupt and change topics",
      "Optional live talking video avatar — first month free, then $79/mo (add-on)",
      "AI Chat Widget on your website",
      "SMS confirmations & reminders (coming soon — carrier fees separate)",
      "Website inquiry capture & appointment requests",
      "400 website voice minutes/mo (≈ 100 typical calls at ~4 min each)",
      "50 B2B prospects/month (weekly batches)",
      "25-point Map & AI audit report — free",
      "Private browser transcripts, AI summaries & audio segments",
      "Customer calendar connection (rollout / verification required)",
      "Admin CSV & reviewed report export; customer CRM sync pending",
      "SMS summary after each call (coming soon)",
      "Extra minutes, if you ever need them: 20¢/min — one rate, video avatar included",
      "With the video avatar kept: $178/mo total",
      "14-day money-back guarantee",
    ],
    growth: [
      "Everything in Premium",
      "Warm phone transfer + 1 free local number (activated after setup and testing) — Aspen announces the caller, connects live, and returns to the caller if there's no answer; 5¢/min phone usage",
      "Optional live talking video avatar — 1,200 minutes, first month free, then $119/mo (add-on)",
      "SMS follow-up & reminders (coming soon)",
      "1,200 website voice minutes/mo (≈ 300 typical calls at ~4 min each)",
      "100 B2B prospects/month",
      "25-point Map & AI audit report — free",
      "Database reactivation of authorized contacts (agreed setup)",
      "Email campaigns & drip sequences (configured consent / opt-outs)",
      "Inquiry follow-up workflows (agreed setup)",
      "Google review management (concierge engagement, not included in any plan)",
      "CRM pipeline & tracking",
      "Extra minutes, if you ever need them: 15¢/min — one rate, video avatar included",
      "With the video avatar kept: $318/mo total",
    ],
    full: [
      "Everything in Professional",
      "Optional live talking video avatar — 2,500 minutes, first month free, then $179/mo (add-on)",
      "SMS follow-up & reminders (coming soon)",
      "2,500 website voice minutes/mo (≈ 625 typical calls at ~4 min each)",
      "200 B2B prospects/month",
      "25-point Map & AI audit report — free",
      "Social content & posting (agreed scope, accounts and approval)",
      "Website refresh included",
      "Priority support",
      "Dedicated account manager",
      "White-label reporting (agreed delivery scope)",
      "Extra minutes, if you ever need them: 10¢/min — one rate, video avatar included",
      "With the video avatar kept: $528/mo total",
    ],
  },
  "pt-BR": {
    essentials: [
      "Agente de Voz com IA (recepcionista 24/7)",
      "Chat de IA no seu site",
      "Captura de leads e agendamento automático",
      "400 minutos de voz no site/mês (≈ 100 ligações típicas de ~4 min cada)",
      "50 leads B2B qualificados por mês (lotes semanais)",
      "Notificação de lead por e-mail",
      "Painel básico de análises",
    ],
    growth: [
      "Tudo do Premium",
      "1.200 minutos de voz no site/mês (≈ 300 ligações típicas de ~4 min cada)",
      "100 leads B2B qualificados por mês",
      "Reativação de Base (recupera leads antigos)",
      "Campanhas automáticas de e-mail e follow-up",
      "Speed-to-Lead (retorno rápido por IA)",
      "Gestão de avaliações no Google",
      "Pipeline e acompanhamento no CRM",
    ],
    full: [
      "Tudo do Professional",
      "2.500 minutos de voz no site/mês (≈ 625 ligações típicas de ~4 min cada)",
      "200 leads B2B qualificados por mês",
      "Conteúdo e posts em redes sociais",
      "Refresh do site incluído",
      "Suporte prioritário",
      "Gerente de conta dedicado",
      "Relatórios white-label",
    ],
  },
  es: {
    essentials: [
      "Agente de Voz con IA (recepcionista 24/7)",
      "Chat de IA en tu sitio",
      "Captura de leads y agendamiento",
      "400 minutos de voz web/mes (≈ 100 llamadas típicas de ~4 min cada una)",
      "50 leads B2B calificados al mes (lotes semanales)",
      "Notificación de leads por correo",
      "Panel básico de analítica",
    ],
    growth: [
      "Todo lo de Premium",
      "1,200 minutos de voz web/mes (≈ 300 llamadas típicas de ~4 min cada una)",
      "100 leads B2B calificados al mes",
      "Reactivación de Base (recupera leads viejos)",
      "Campañas automáticas de correo y seguimiento",
      "Speed-to-Lead (respuesta rápida con IA)",
      "Gestión de reseñas de Google",
      "Pipeline y seguimiento en CRM",
    ],
    full: [
      "Todo lo del Professional",
      "2,500 minutos de voz web/mes (≈ 625 llamadas típicas de ~4 min cada una)",
      "200 leads B2B calificados al mes",
      "Contenido y publicaciones en redes",
      "Refresh del sitio incluido",
      "Soporte prioritario",
      "Gerente de cuenta dedicado",
      "Reportes white-label",
    ],
  },
};

const PricingSection = ({ recommendedPlan }: { recommendedPlan?: string } = {}) => {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const lang = (FEATURES[i18n.language] ? i18n.language : "en") as keyof typeof FEATURES;

  const handleCheckout = (plan: string) => {
    navigate(`/checkout?plan=${plan}`);
  };

  return (
    <section id="pricing" className="py-16 sm:py-24 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-background via-card/30 to-background" />
      <div className="container mx-auto px-4 sm:px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-14"
        >
          <Badge variant="outline" className="mb-4 border-primary/30 text-primary">
            {t("pricing.badge")}
          </Badge>
          <h2 className="text-3xl sm:text-4xl font-bold mb-4">
            {t("pricing.title")} <span className="text-gradient-primary">{t("pricing.titleAccent")}</span>
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            {t("pricing.sub")}
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {tiers.map((tier, i) => {
            const features = FEATURES[lang][tier.key];
            return (
              <motion.div
                id={`plan-${tier.checkoutPlan}`}
                key={tier.key}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className={`relative scroll-mt-6 rounded-2xl border p-6 sm:p-8 flex flex-col ${recommendedPlan === tier.checkoutPlan ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''} ${
                  tier.popular
                    ? "border-primary bg-primary/5 shadow-lg shadow-primary/10"
                    : "border-border bg-card"
                }`}
              >
                {tier.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-primary text-primary-foreground px-4 py-1 text-xs font-semibold">
                      {t("pricing.mostPopular")}
                    </Badge>
                  </div>
                )}

                <div className="mb-6">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-3">
                    <tier.icon className="w-5 h-5 text-primary" />
                  </div>
                  <h3 className="text-xl font-bold">{t(`pricing.${tier.key}.name`)}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{t(`pricing.${tier.key}.tag`)}</p>
                </div>

                <div className="mb-6">
                  {lang === "pt-BR" ? (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-extrabold">R$ {tier.priceBRL.toLocaleString("pt-BR")}</span>
                        <span className="text-muted-foreground text-sm">{t("pricing.perMo")}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">(≈ ${tier.price} USD{t("pricing.perMo")})</p>
                    </>
                  ) : (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-extrabold">${tier.price}</span>
                        <span className="text-muted-foreground text-sm">{t("pricing.perMo")}</span>
                      </div>
                    </>
                  )}
                  <p className="text-xs text-primary font-medium mt-2">
                    {tier.minutes.toLocaleString()} {t("pricing.webMinutes")} (≈ {tier.calls} {t("pricing.typicalCalls")})
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t("pricing.withAvatar")} <span className="text-foreground font-semibold">${tier.avatarTotal}{t("pricing.perMo")}</span>{" "}
                    {t("pricing.withAvatarNote")}
                  </p>
                  <p className="text-xs text-muted-foreground mt-2">
                    {t("pricing.setup")} <span className="line-through">${tier.originalSetup}</span>{" "}
                    <span className="text-primary font-semibold">{t("pricing.free")}</span>{" "}
                    <span className="text-muted-foreground">
                      {t("pricing.setupPromo", { date: formatSetupWaiverEnd(lang) })}
                    </span>
                  </p>
                </div>

                <ul className="space-y-3 mb-6 flex-1">
                  {features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5 text-sm">
                      <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                      <span className="text-muted-foreground">{feature}</span>
                    </li>
                  ))}
                </ul>

                <Button
                  onClick={() => handleCheckout(tier.checkoutPlan)}
                  variant={tier.popular ? "default" : "outline"}
                  className="w-full"
                >
                  {t(`pricing.${tier.key}.cta`)}
                </Button>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-8 max-w-5xl mx-auto"><CompetitorComparison /></div>

        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          className="mt-8 max-w-3xl mx-auto space-y-4"
        >
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-5">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-foreground mb-1">
                  {t("pricing.transparencyTitle")}
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  <Trans i18nKey="pricing.transparencyBody" components={{ strong: <span className="text-foreground font-medium" /> }} />
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card/50 p-5">
            <p className="text-sm text-center text-muted-foreground leading-relaxed">
              <span className="font-semibold text-foreground">{t("pricing.compareTitle")}</span>{" "}
              <Trans i18nKey="pricing.compareBody" components={{ strong: <span className="text-primary font-medium" /> }} />
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card/50 p-5">
            <p className="text-sm text-center text-muted-foreground leading-relaxed">
              <span className="font-semibold text-foreground">{t("pricing.telephonyTitle")}</span>{" "}
              <Trans i18nKey="pricing.telephonyBody" components={{ strong: <span className="text-primary font-medium" /> }} />
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card/50 p-5">
            <p className="text-sm text-center text-muted-foreground leading-relaxed">
              <span className="font-semibold text-foreground">Live video avatar add-on — matches your plan's minutes.</span>{" "}
              Every plan includes natural voice with a still photo of your assistant. Add a live, lip-synced video face — your <span className="text-primary font-medium">first month of the avatar is free</span> on every plan; from month 2 it is <span className="text-primary font-medium">$79/mo on Premium, $119/mo on Professional and $179/mo on Platinum</span> — <span className="text-primary font-medium">$178/mo, $318/mo and $528/mo total with the avatar</span> — and only if you keep it; otherwise it switches off automatically and you are never charged. Included video minutes match your plan's voice minutes (Premium 400, Professional 1,200, Platinum 2,500). During the free month there are no overage charges — if the included video minutes run out, the avatar pauses to voice-only for the rest of that month. Once you keep it, extra minutes are <span className="text-primary font-medium">one single rate with the avatar included — 20¢/min on Premium, 15¢/min on Professional, 10¢/min on Platinum</span> — never a stacked voice-plus-video charge. Pick any face from our avatar library <span className="text-primary font-medium">free</span>, or have a custom avatar built from your own photo for a <span className="text-primary font-medium">$50 one-time fee</span>. Custom faces can take several minutes up to about 24 hours to build. Your free website demo uses our live video assistant so you can see the full experience. Every plan comes with a <span className="text-primary font-medium">14-day money-back guarantee</span>.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card/50 p-5">
            <p className="text-xs text-center text-muted-foreground leading-relaxed">
              Business-to-business only. Prospect lists and database reactivation are provided where available and where your area and industry permit. Reactivation reaches only contacts who previously gave the business their details and permission to be contacted. Quantities vary by market.
            </p>
          </div>
        </motion.div>

        <p className="mt-8 text-center text-sm">
          <Link to="/help#faq-integrations" className="font-medium text-primary underline">
            {t("integrationsFaq.moreLink")}
          </Link>
        </p>
      </div>
    </section>
  );
};

export default PricingSection;
