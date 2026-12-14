import { PhoneOff, Voicemail, TrendingUp, Timer, MailX, Star, ExternalLink, Users, Globe, ArrowRight } from "lucide-react";
import type { NicheData } from "@/data/nicheData";
import { HOMEPAGE_EVIDENCE } from '../../../supabase/functions/_shared/homepage-evidence';
import { SERVICE_DETAILS } from "@/data/serviceDetails";
import { homepageSalesCopy } from "@/data/homepageSalesCopy";
import { Link } from "react-router-dom";
import { useTranslation } from 'react-i18next';
const icons = [PhoneOff, Voicemail, TrendingUp, Timer, MailX, Star];
// Homepage consolidation (Ron's approval, 2026-12-14): the former
// standalone "We find the leads you're already losing" services
// section is merged into this one combined "why" section. Of its
// eight cards, only the three that add something the statistics
// above don't already say survive here — referrals drying up
// (leads), happy customers staying silent (reputation) and the
// outdated, slow site (website). The other five (voice, video,
// b2c, search, social) merely restated this section or duplicated
// the hero checklist / add-on packages, and were cut from the
// homepage; their /services/:id detail pages are untouched. The
// block carries id="services" so the navbar Services link and the
// detail pages' "All services" back-link keep a live target.
const KEPT_SERVICE_IDS = ["leads", "reputation", "website"] as const;
const keptServiceIcons: Record<string, typeof Users> = { leads: Users, reputation: Star, website: Globe };
// The before/after phone mockups that used to sit under this grid were
// removed 2026-11-18 (Ron's call): the business-examples gallery
// (ExamplesGallerySection) replaces that visual proof on the homepage.
// The `niche` prop stays for the Index call site's stability.
const StatsSection = ({ niche }: { niche: NicheData }) => {
  void niche;
  const { i18n, t } = useTranslation();
  const english = !i18n.language || i18n.language.startsWith("en");
  const copy = homepageSalesCopy(i18n.language);
  const keptDetails = SERVICE_DETAILS.filter((s) => (KEPT_SERVICE_IDS as readonly string[]).includes(s.id));
  const keptServices = copy.services.filter((s) => (KEPT_SERVICE_IDS as readonly string[]).includes(s.id));
  const pt = i18n.language.startsWith('pt'); const es = i18n.language.startsWith('es'); const fr = i18n.language.startsWith('fr');
  const labels = pt ? ['Disseram ter abandonado uma empresa após uma chamada sem resposta','Desligaram no correio de voz sem deixar mensagem','Prospects por telefone convertidos durante a chamada','Mais chance de qualificar um lead contatado em até uma hora','Das empresas nunca responderam a um lead online','Usariam uma empresa que responde a todas as avaliações'] : es ? ['Dijeron haber abandonado una empresa tras una llamada sin respuesta','Colgaron en el buzón de voz sin dejar mensaje','Prospectos telefónicos convertidos durante la llamada','Más probable calificar un lead contactado en una hora','De empresas nunca respondieron a un lead web','Usarían una empresa que responde a todas las reseñas'] : fr ? ['Ont dit avoir abandonné une entreprise après un appel sans réponse','Ont raccroché sur la boîte vocale sans laisser de message','Prospects téléphoniques convertis pendant l\'appel','Plus de chances de qualifier un prospect contacté en moins d\'une heure','Des entreprises n\'ont jamais répondu à un prospect en ligne','Utiliseraient une entreprise qui répond à tous les avis'] : HOMEPAGE_EVIDENCE.map(e => e.label);
  return <section id="benefits" className="py-12 sm:py-16"><div className="container mx-auto px-5 sm:px-6">
    <h2 className="text-2xl sm:text-3xl font-bold mb-3">{pt ? 'Chamadas, correio de voz e leads do site: responder importa.' : es ? 'Llamadas, buzón de voz y leads web: responder importa.' : fr ? 'Appels, boîte vocale et prospects du site Web : chaque réponse compte.' : 'Calls, voicemail and website leads: every answer matters.'}</h2>
    <p className="text-sm text-muted-foreground mb-6">{pt ? 'Estudos externos, não resultados dos nossos clientes nem garantias.' : es ? 'Estudios externos, no resultados de nuestros clientes ni garantías.' : fr ? 'Recherches externes — pas les résultats de nos clients, ni une estimation de marché 2026, ni une garantie de rendement.' : 'External research—not our client results, a 2026 market estimate or a performance guarantee.'}</p>
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5">
      {HOMEPAGE_EVIDENCE.map((e, i) => { const Icon = icons[i] || Star; return <article key={e.value} className="rounded-lg border border-border bg-card p-4 sm:p-5">
        <div className="flex items-center gap-3 sm:gap-3.5"><Icon className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 text-primary" /><p className="text-3xl sm:text-4xl font-bold text-primary leading-none">{e.value}</p></div>
        <h3 className="mt-2.5 text-xl sm:text-2xl font-bold leading-snug">{labels[i]}</h3><p className="mt-3 text-xs text-muted-foreground leading-relaxed">{e.caveat}</p>
        <a className="mt-4 inline-flex gap-1 items-center text-xs text-primary underline" href={e.url} target="_blank" rel="noopener noreferrer">{e.source}<ExternalLink className="h-3 w-3 shrink-0" /></a>
      </article>; })}
    </div>
    <div id="services" className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-5">
      {english ? keptDetails.map((s) => { const Icon = keptServiceIcons[s.id] || Star; return <article key={s.id} className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-4 sm:p-5">
        <Icon className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 text-primary" />
        <h3 className="mt-3 text-lg sm:text-xl font-bold leading-snug">{s.problem}</h3>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{s.today}</p>
        <p className="mt-4 text-xs font-medium uppercase text-primary">{s.name}</p>
        <p className="mt-1 text-sm leading-relaxed">{s.solution}</p>
        <div className="mt-auto pt-3"><Link to={`/services/${s.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary underline">{t("landing.learnMore")} <ArrowRight className="h-4 w-4" /></Link></div>
      </article>; }) : keptServices.map((s) => { const Icon = keptServiceIcons[s.id] || Star; return <article key={s.id} className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-4 sm:p-5">
        <Icon className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 text-primary" />
        {s.problem && <h3 className="mt-3 text-lg sm:text-xl font-bold leading-snug">{s.problem}</h3>}
        <p className="mt-4 text-xs font-medium uppercase text-primary">{s.name}</p>
        {s.solution && <p className="mt-1 text-sm leading-relaxed">{s.solution}</p>}
        <p className="mt-2 text-xs font-medium text-primary">{s.scope}</p>
        <div className="mt-auto pt-3"><Link to={`/services/${s.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary underline">{t("landing.learnMore")} <ArrowRight className="h-4 w-4" /></Link></div>
      </article>; })}
    </div>
  </div></section>;
};
export default StatsSection;
