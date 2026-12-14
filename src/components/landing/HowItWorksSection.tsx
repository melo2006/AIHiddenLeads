import { motion } from "framer-motion";
import { Zap, Bot, PhoneCall, TrendingUp, ArrowRight, Clock3 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import alexPoster from "@/assets/team/alex-poster.png";
import wizardStep1 from "@/assets/wizard/wizard-step1-business.webp";
import wizardStep2 from "@/assets/wizard/wizard-step2-learn.webp";
import wizardStep3 from "@/assets/wizard/wizard-step3-face.webp";

const stepKeys = ["s1", "s2", "s3", "s4"] as const;
const stepIcons = [Zap, Bot, PhoneCall, TrendingUp];
const stepAccents = ["primary", "accent", "primary", "accent"];
const wizardStepKeys = ["s1", "s2", "s3", "s4", "s5", "s6"] as const;

// One combined "How it works" section (homepage consolidation,
// Ron's approval, 2026-12-14). This section used to be two: the
// "From website visit to a real conversation" steps stood alone,
// and the setup-wizard showcase ("Your own voice assistant with
// an avatar — live in 15 to 20 minutes", the former WizardSection)
// repeated the same journey right below it. They are one section
// now: the four visit-to-conversation steps up top, then the
// wizard's own heading, its six setup steps, its real screenshots
// and its CTA. Alex — previously a 16:9 billboard frame — is a
// small guide portrait beside the setup steps. Every line of copy
// below is the two sections' own existing copy; nothing new was
// written for the merge.
const HowItWorksSection = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const shots = [
    { src: wizardStep1, alt: t("wizardSection.shot1Alt"), caption: t("wizardSection.shot1Caption") },
    { src: wizardStep2, alt: t("wizardSection.shot2Alt"), caption: t("wizardSection.shot2Caption") },
    { src: wizardStep3, alt: t("wizardSection.shot3Alt"), caption: t("wizardSection.shot3Caption") },
  ];

  return (
    <section id="how-it-works" className="py-14 sm:py-20 relative">
      <div className="container mx-auto px-5 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-10 sm:mb-14"
        >
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold mb-4">
            {t("how.title1")}{" "}
            <span className="text-gradient-primary">{t("how.title2")}</span>
          </h2>
          <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mx-auto">
            {t("how.sub")}
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-5 max-w-6xl mx-auto">
          {stepKeys.map((key, i) => {
            const Icon = stepIcons[i];
            const accent = stepAccents[i];
            return (
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.12 }}
                className="relative"
              >
                {i < stepKeys.length - 1 && (
                  <div className="hidden lg:block absolute top-10 left-[60%] w-[80%] h-px bg-gradient-to-r from-border to-transparent" />
                )}
                <div className="flex flex-col items-center text-center">
                  <div className="relative mb-5">
                    <div className={`w-20 h-20 rounded-2xl bg-${accent}/10 border border-${accent}/20 flex items-center justify-center`}>
                      <Icon className={`w-8 h-8 text-${accent}`} />
                    </div>
                    <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-bold text-foreground">
                      {i + 1}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-semibold mb-2">{t(`how.${key}.title`)}</h3>
                  <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">{t(`how.${key}.desc`)}</p>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Setup wizard — folded in from the former WizardSection
            (same heading and sub, one size down: it is a sub-part of
            this section now, not a second top-level section). */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mt-16 sm:mt-20 mb-10 sm:mb-12"
        >
          <h3 className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-4">
            {t("wizardSection.title1")}{" "}
            <span className="text-gradient-primary">{t("wizardSection.title2")}</span>
          </h3>
          <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mx-auto">
            {t("wizardSection.sub")}
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 max-w-6xl mx-auto items-start">
          {/* Alex — small guide portrait beside the setup steps (he
              was the old section's 16:9 visual anchor; the poster is
              a square cutout, so a small framed portrait is his
              natural size). His name/role/line and the time chip are
              the wizard section's own copy, kept with him. */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="lg:col-span-4"
          >
            <div className="mx-auto max-w-[220px] overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/15 via-card to-accent/15 shadow-md">
              <img
                src={alexPoster}
                alt={t("wizardSection.alexAlt")}
                className="block h-auto w-full"
                loading="lazy"
              />
            </div>
            <div className="mt-4 text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <Clock3 className="h-3.5 w-3.5" />
                {t("wizardSection.timeChip")}
              </span>
              <p className="mt-3 font-semibold leading-tight">
                {t("wizardSection.alexName")} ·{" "}
                <span className="text-primary">{t("wizardSection.alexRole")}</span>
              </p>
              <p className="text-sm text-muted-foreground leading-snug mt-0.5">
                {t("wizardSection.alexLine")}
              </p>
            </div>
          </motion.div>

          {/* The wizard's six steps — the numbered rail, unchanged. */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="lg:col-span-8"
          >
            <h4 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-5">
              {t("wizardSection.stepsTitle")}
            </h4>
            <ol className="relative space-y-5">
              <span aria-hidden className="absolute left-[17px] top-2 bottom-2 w-px bg-border" />
              {wizardStepKeys.map((key, i) => (
                <li key={key} className="relative flex gap-4">
                  <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-sm font-bold text-primary">
                    {i + 1}
                  </span>
                  <div className="min-w-0 pt-1">
                    <p className="font-semibold leading-tight">{t(`wizardSection.${key}.title`)}</p>
                    <p className="text-sm text-muted-foreground leading-relaxed mt-0.5">
                      {t(`wizardSection.${key}.desc`)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </motion.div>
        </div>

        {/* Real wizard screens — the same three captures the wizard
            section showed (steps 1, 2 and 3 · Face & voice). */}
        <div className="max-w-6xl mx-auto mt-10 sm:mt-12">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {shots.map((shot, i) => (
              <motion.figure
                key={shot.caption}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="overflow-hidden rounded-2xl border border-border bg-card shadow-md"
              >
                <img src={shot.src} alt={shot.alt} className="w-full h-auto block" loading="lazy" />
                <figcaption className="px-4 py-2.5 text-sm font-medium border-t border-border">
                  {shot.caption}
                </figcaption>
              </motion.figure>
            ))}
          </div>
          <p className="text-center text-xs sm:text-sm text-muted-foreground mt-4">
            {t("wizardSection.shotsNote")}
          </p>
        </div>

        <div className="text-center mt-10">
          <Button size="lg" className="h-auto min-h-11 whitespace-normal" onClick={() => navigate("/plans")}>
            {t("wizardSection.cta")}
            <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
          </Button>
          <p className="text-sm text-muted-foreground mt-3">{t("wizardSection.ctaNote")}</p>
          <Button asChild variant="link" className="h-auto whitespace-normal px-0 mt-1">
            <Link to="/demo">{t("wizardSection.demoLink")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
};

export default HowItWorksSection;
