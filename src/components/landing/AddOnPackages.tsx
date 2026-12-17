import { motion } from "framer-motion";
import { Blocks, CalendarCheck2, DatabaseZap, MessageSquareText, PhoneCall, ScanFace, Wrench, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import salesforceLogo from "@/assets/integrations/salesforce.svg";
import zohoLogo from "@/assets/integrations/zoho.svg";
import sapLogo from "@/assets/integrations/sap.svg";
import netsuiteLogo from "@/assets/integrations/netsuite.svg";
import oracleLogo from "@/assets/integrations/oracle.svg";
import zapierLogo from "@/assets/integrations/zapier.png";

// Paid ranking tiers (Google Maps Boost / AI Search Optimization / bundle)
// were pulled on 2026-11-23 by Ron's decision. On 2026-12-05 Ron decided
// to pull the 25-point selling entirely: the free audit stays on /demo as
// a plain diagnostic only — no add-on card, no homepage pitch — because
// ranking improvement was never proven or delivered.
//
// 2026-12-10 (Ron's decision): the section became "Add-On Services &
// Integrations" — a featured CRM & Business Systems Integration card
// (Salesforce methodology + the Salesforce platform clouds, other CRMs,
// Zapier, calendar/booking) above the per-service cards: database
// reactivation, texting (SMS) activation, website modernization and the
// custom avatar.
const CLOUD_KEYS = ["sales", "service", "marketing", "field", "data", "agentforce"] as const;

// Integration logo wall (Ron's call, 2026-12-14): the genuine vendor
// logos for the platforms named in this card, shown as labeled tiles
// in the CRM integration card. Salesforce is the one wired live in
// the Meridian demo above; the rest follow the same methodology (see
// otherCrms / zapier lines). NetSuite's tile carries its official
// "N" emblem — no clean full-lockup file could be sourced — with the
// name captioned under it like every other tile. The footer carries
// the independent-integrator / trademark disclaimer for all of them.
const INTEGRATION_LOGOS = [
  { name: "Salesforce", src: salesforceLogo },
  { name: "Zoho", src: zohoLogo },
  { name: "SAP", src: sapLogo },
  { name: "NetSuite", src: netsuiteLogo },
  { name: "Oracle", src: oracleLogo },
  { name: "Zapier", src: zapierLogo },
] as const;

const addOns = [
  {
    key: "reactivation",
    icon: DatabaseZap,
    price: "$299–$999",
    priceBRL: null as string | null,
  },
  {
    key: "texting",
    icon: MessageSquareText,
    price: "$149",
    priceBRL: null as string | null,
  },
  {
    key: "websiteRefresh",
    icon: Wrench,
    price: "$99",
    priceBRL: "R$ 499" as string | null,
  },
  {
    key: "customAvatar",
    icon: ScanFace,
    price: "$50",
    priceBRL: null as string | null,
  },
  {
    // AI Secret Shopper (Ron's go-ahead, 2026-12-17): the one card in
    // this grid that links to its own page instead of scrolling to the
    // demo form — the pilot claim form lives on /secret-shopper.
    key: "secretShopper",
    icon: PhoneCall,
    price: "$49",
    priceBRL: null as string | null,
    href: "/secret-shopper",
  },
];

const AddOnPackages = () => {
  const { t, i18n } = useTranslation();
  const isPT = i18n.language === "pt-BR";
  const scrollToDemo = () => {
    document.getElementById("demo-form")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section id="addons" className="py-16 sm:py-20 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-background via-card/30 to-background" />
      <div className="container mx-auto px-4 sm:px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-12"
        >
          <Badge variant="outline" className="mb-4 border-primary/30 text-primary">
            {t("addons.badge")}
          </Badge>
          <h2 className="text-3xl sm:text-4xl font-bold mb-4">
            {t("addons.title")} <span className="text-gradient-primary">{t("addons.titleAccent")}</span>
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            {t("addons.sub")}
          </p>
        </motion.div>

        {/* Featured: CRM & Business Systems Integration */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="rounded-2xl border border-primary/30 bg-primary/5 p-6 sm:p-8 max-w-5xl mx-auto mb-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                <Blocks className="w-5 h-5 text-primary" />
              </div>
              <h3 className="text-xl font-bold">{t("addons.items.crmIntegration.title")}</h3>
            </div>
            <div className="text-right">
              <span className="text-2xl font-extrabold text-primary">$1,500–$2,500</span>
              <p className="text-xs text-muted-foreground">{t("addons.items.crmIntegration.note")}</p>
            </div>
          </div>

          <p className="text-sm text-muted-foreground leading-relaxed mb-4">
            {t("addons.items.crmIntegration.description")}
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            {t("addons.items.crmIntegration.salesforce")}
          </p>

          <h4 className="text-sm font-semibold text-foreground uppercase tracking-wide mb-3">
            {t("addons.items.crmIntegration.platformTitle")}
          </h4>
          <div className="grid sm:grid-cols-2 gap-4 mb-6">
            {CLOUD_KEYS.map((cloud) => (
              <div key={cloud} className="rounded-xl border border-border bg-card/60 p-4">
                <p className="text-sm font-semibold text-foreground mb-1">
                  {t(`addons.items.crmIntegration.clouds.${cloud}.name`)}
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {t(`addons.items.crmIntegration.clouds.${cloud}.text`)}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-3 mb-6">
            <p className="text-sm text-muted-foreground leading-relaxed flex gap-2.5">
              <Blocks className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <span>{t("addons.items.crmIntegration.otherCrms")}</span>
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed flex gap-2.5">
              <Zap className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <span>{t("addons.items.crmIntegration.zapier")}</span>
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed flex gap-2.5">
              <CalendarCheck2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <span>{t("addons.items.crmIntegration.calendar")}</span>
            </p>
          </div>

          <h4 className="text-sm font-semibold text-foreground uppercase tracking-wide mb-3">
            {t("addons.items.crmIntegration.logoStripTitle")}
          </h4>
          <div className="flex flex-wrap gap-3 mb-6" data-integration-logos>
            {INTEGRATION_LOGOS.map((logo) => (
              <div
                key={logo.name}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-3 ring-1 ring-black/5"
              >
                <img
                  src={logo.src}
                  alt={logo.name}
                  loading="lazy"
                  className="h-8 w-auto max-w-44 object-contain"
                />
                <span className="text-[11px] font-medium leading-none text-slate-600">
                  {logo.name}
                </span>
              </div>
            ))}
          </div>

          <Button onClick={scrollToDemo} variant="outline" size="sm" className="w-full sm:w-auto">
            {t("addons.learnMore")}
          </Button>
        </motion.div>

        <div className="grid md:grid-cols-2 xl:grid-cols-5 gap-4 max-w-6xl mx-auto">
          {addOns.map((addon, i) => (
            <motion.div
              key={addon.key}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              className="group rounded-2xl border border-border bg-card p-6 flex flex-col hover:border-primary/30 transition-all duration-300"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <addon.icon className="w-5 h-5 text-primary" />
                </div>
              </div>

              <h3 className="text-lg font-semibold mb-1">{t(`addons.items.${addon.key}.title`)}</h3>
              <div className="flex items-baseline gap-1 mb-1">
                <span className="text-2xl font-extrabold text-primary">
                  {isPT && addon.priceBRL ? addon.priceBRL : addon.price}
                </span>
              </div>
              {isPT && addon.priceBRL && (
                <p className="text-[11px] text-muted-foreground mb-3">(≈ {addon.price} USD)</p>
              )}

              <p className="text-sm text-muted-foreground leading-relaxed flex-1 mb-4">
                {t(`addons.items.${addon.key}.description`)}
              </p>

              <p className="text-xs text-muted-foreground italic mb-4">{t(`addons.items.${addon.key}.note`)}</p>

              {"href" in addon && addon.href ? (
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link to={addon.href}>{t("addons.learnMore")}</Link>
                </Button>
              ) : (
                <Button
                  onClick={scrollToDemo}
                  variant="outline"
                  size="sm"
                  className="w-full"
                >
                  {t("addons.learnMore")}
                </Button>
              )}
            </motion.div>
          ))}
        </div>

        <p className="mt-10 text-center text-sm">
          <Link to="/help#faq-integrations" className="font-medium text-primary underline">
            {t("integrationsFaq.moreLink")}
          </Link>
        </p>

      </div>
    </section>
  );
};

export default AddOnPackages;
