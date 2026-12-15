import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Mic, Play, X } from "lucide-react";
// Aspen's card shows the approved Gemini loop — the same asset as the
// minimized bubble and the featured block. The old team wave was the
// rejected animation with the shadow/ghost hands; Ron ordered it
// replaced here too (2026-12-14) and that file is retired (its name is
// pinned against return in meet-the-team.test.ts).
import aspenWave from "@/assets/aspen-gemini-loop.webp";
import aspenPortrait from "@/assets/aspen-transparent-512.webp";
import saraStill from "@/assets/simli/f735e62c-dce7-4c0b-8e85-1c7e21774c45.webp";
import alexStill from "@/assets/simli/a36d66df-a23d-4569-996b-d0e990019857.webp";

// "Meet the team" — Aspen (host), Sara (demo receptionist) and Alex
// (setup & support), presented as the staff who actually serve you.
// Copy is the audit-approved draft (meet-the-team-audit-2026-11-09.md §7),
// EN/ES/PT following the landing sections' inline-copy pattern
// (cf. SpokespersonSection's POINTS table). Presentational only: no
// widget/session imports — Aspen's card talks to the floating homepage
// widget through the same public 'open-homepage-aspen' event the hero
// uses (GeminiAgentWidget listens for it; on /demo, TryDemo's own widget
// mount hears it too, and Sara's card routes to /demo itself).

// Sara's and Alex's real captured loops live in src/assets/team/ as
// sara-loop.webp / alex-loop.webp (animated WebP, live-Simli captures via
// the chroma-key canvas — audit §6). The still props on the cards point
// at the catalogue stills (the loop files' captured sibling posters are
// the same faces at src/assets/team/sara-poster.png / alex-poster.png).
//
// These MUST stay plain static imports — never resolve them through a
// Vite glob import. The glob form silently compiled to an empty map in
// the production build: Vite's toAbsoluteGlob joins the importer dir
// with the RAW "../assets/team/*.webp" pattern via posix.join, which
// normalizes ".." against the LAST segment of the dir
// (src/components/landing → src/components), landing the scan on the
// nonexistent src/components/assets/team/ — zero matches, no warning,
// and both cards fell back to the stills (found live 2026-11-09;
// regression-pinned in meet-the-team.test.ts). Static imports resolve
// ".." against the file's real directory and always emit the asset.
// The loop files are committed, so the imports always resolve; the
// stills remain the save-data / reduced-motion fallback at render time.
import saraLoop from "@/assets/team/sara-loop.webp";
import alexLoop from "@/assets/team/alex-loop.webp";

// Pre-recorded introduction clips (Phase 1, 2026-12-15): clicking a
// card's picture opens the lightbox below and plays that person's
// clip — their real presenter face and voice, captured from a live
// Simli session of the exact face each card shows (Aspen via the
// homepage-agent token branch, Sara via her client-demo lead branch,
// Alex via the persona swap chain), fed the presenter's own Gemini
// TTS line (Kore / Leda / Puck) through the product's chroma-key
// pipeline and composited on white. Honest label, always: the player
// is badged "Pre-recorded example" in every language — the LIVE
// conversation is one tap further, on the card's Talk button, which
// keeps the exact wiring the "Hear …" buttons always had.
import aspenClipWebm from "@/assets/team/aspen-clip.webm";
import aspenClipMp4 from "@/assets/team/aspen-clip.mp4";
import saraClipWebm from "@/assets/team/sara-clip.webm";
import saraClipMp4 from "@/assets/team/sara-clip.mp4";
import alexClipWebm from "@/assets/team/alex-clip.webm";
import alexClipMp4 from "@/assets/team/alex-clip.mp4";

const COPY = {
  en: {
    title: "Meet the team behind Aspen",
    intro:
      "Three people, one job each — so you are never left talking to a machine with no one behind it.",
    aspen: {
      role: "Aspen — your host",
      text: "Aspen greets your visitors and callers, answers questions about AiHiddenLeads, and starts your free demo. She's the voice you'll hear first — here, and on the phone.",
      cta: "Talk to Aspen",
      alt: "Aspen, your AI host, waving",
    },
    sara: {
      role: "Sara — your demo receptionist",
      text: "Sara steps onto a mock-up of your website and shows you exactly how your own AI receptionist would greet customers, answer questions and take the booking. Nothing on your real site is changed.",
      cta: "Talk to Sara",
      alt: "Sara, who runs your website demo",
    },
    alex: {
      role: "Alex — setup & support",
      text: "Once you're on board, Alex walks you — or your tech person — through setup step by step, including the one small snippet that puts your assistant on your site, whether it's WordPress, Wix or plain HTML.",
      cta: "Talk to Alex",
      alt: "Alex, your setup and support specialist",
    },
    watch: "Watch the introduction",
    preRecorded: "Pre-recorded example",
    close: "Close",
  },
  pt: {
    title: "Conheça a equipe por trás da Aspen",
    intro:
      "Três pessoas, uma função cada — para nunca ficar a falar com uma máquina sem ninguém por trás.",
    aspen: {
      role: "Aspen — a sua anfitriã",
      text: "A Aspen recebe os seus visitantes e quem liga, responde a perguntas sobre a AiHiddenLeads e inicia a sua demonstração gratuita. É a voz que vai ouvir primeiro — aqui e ao telefone.",
      cta: "Falar com a Aspen",
      alt: "Aspen, a sua anfitriã de IA, a acenar",
    },
    sara: {
      role: "Sara — a recepcionista da sua demonstração",
      text: "A Sara entra numa maquete do seu site e mostra-lhe exatamente como a sua própria recepcionista de IA receberia os clientes, responderia a perguntas e faria a marcação. Nada no seu site real é alterado.",
      cta: "Falar com a Sara",
      alt: "Sara, que apresenta a demonstração do seu site",
    },
    alex: {
      role: "Alex — configuração e apoio",
      text: "Quando estiver a bordo, o Alex acompanha-o — ou ao seu técnico — na configuração, passo a passo, incluindo o pequeno excerto de código que coloca o seu assistente no seu site, seja WordPress, Wix ou HTML simples.",
      cta: "Falar com o Alex",
      alt: "Alex, o seu especialista de configuração e apoio",
    },
    watch: "Ver a apresentação",
    preRecorded: "Exemplo pré-gravado",
    close: "Fechar",
  },
  es: {
    title: "Conoce al equipo detrás de Aspen",
    intro:
      "Tres personas, una función cada una, para que nunca hables con una máquina sin nadie detrás.",
    aspen: {
      role: "Aspen — tu anfitriona",
      text: "Aspen recibe a tus visitantes y a quienes llaman, responde preguntas sobre AiHiddenLeads e inicia tu demostración gratuita. Es la voz que escucharás primero, aquí y por teléfono.",
      cta: "Hablar con Aspen",
      alt: "Aspen, tu anfitriona de IA, saludando",
    },
    sara: {
      role: "Sara — la recepcionista de tu demostración",
      text: "Sara entra en una maqueta de tu sitio web y te muestra exactamente cómo tu propia recepcionista de IA recibiría a los clientes, respondería preguntas y tomaría la reserva. Nada en tu sitio real cambia.",
      cta: "Hablar con Sara",
      alt: "Sara, que presenta la demostración de tu sitio",
    },
    alex: {
      role: "Alex — configuración y soporte",
      text: "Cuando ya estás a bordo, Alex te acompaña a ti —o a tu técnico— en la configuración, paso a paso, incluido el pequeño fragmento de código que pone tu asistente en tu sitio, ya sea WordPress, Wix o HTML simple.",
      cta: "Hablar con Alex",
      alt: "Alex, tu especialista de configuración y soporte",
    },
    watch: "Ver la presentación",
    preRecorded: "Ejemplo pregrabado",
    close: "Cerrar",
  },
  fr: {
    title: "Rencontrez l'équipe derrière Aspen",
    intro:
      "Trois personnes, un rôle chacune — pour que vous ne parliez jamais à une machine sans personne derrière.",
    aspen: {
      role: "Aspen — votre hôtesse",
      text: "Aspen accueille vos visiteurs et vos appelants, répond aux questions sur AiHiddenLeads et démarre votre démo gratuite. C'est la voix que vous entendrez en premier — ici, et au téléphone.",
      cta: "Parler à Aspen",
      alt: "Aspen, votre hôtesse IA, qui fait un signe de la main",
    },
    sara: {
      role: "Sara — la réceptionniste de votre démo",
      text: "Sara entre dans une maquette de votre site Web et vous montre exactement comment votre propre réceptionniste IA accueillerait les clients, répondrait aux questions et prendrait la réservation. Rien sur votre vrai site n'est modifié.",
      cta: "Parler à Sara",
      alt: "Sara, qui présente la démo de votre site Web",
    },
    alex: {
      role: "Alex — configuration et soutien",
      text: "Une fois à bord, Alex vous accompagne — vous ou votre technicien — dans la configuration, étape par étape, y compris le petit extrait de code qui met votre assistant sur votre site, que ce soit WordPress, Wix ou du HTML simple.",
      cta: "Parler à Alex",
      alt: "Alex, votre spécialiste de configuration et de soutien",
    },
    watch: "Voir la présentation",
    preRecorded: "Exemple préenregistré",
    close: "Fermer",
  },
} as const;

type TeamCopy = {
  title: string;
  intro: string;
  aspen: { role: string; text: string; cta: string; alt: string };
  sara: { role: string; text: string; cta: string; alt: string };
  alex: { role: string; text: string; cta: string; alt: string };
  watch: string;
  preRecorded: string;
  close: string;
};

/**
 * Whether the visitor asked the browser to save data or cut motion. When
 * either is on, Sara/Alex cards keep their still poster instead of loading
 * the animated loop (Aspen's shipped wave GIF is exempt — it is the
 * hero's own asset and already on the page).
 */
function useSaveDataOrReducedMotion() {
  const [frugal, setFrugal] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData =
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
        ?.saveData === true;
    setFrugal(reduced || saveData);
  }, []);
  return frugal;
}

interface TeamSectionProps {
  /** Compact = the /demo seam variant: tighter padding, no intro line. */
  compact?: boolean;
}

const TeamSection = ({ compact = false }: TeamSectionProps) => {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const frugal = useSaveDataOrReducedMotion();
  const copy: TeamCopy = i18n.language.startsWith("pt")
    ? COPY.pt
    : i18n.language.startsWith("es")
      ? COPY.es
      : i18n.language.startsWith("fr")
        ? COPY.fr
        : COPY.en;

  const [activeKey, setActiveKey] = useState<"aspen" | "sara" | "alex" | null>(
    null,
  );

  const people = [
    {
      key: "aspen",
      animated: aspenWave,
      still: aspenPortrait,
      clipWebm: aspenClipWebm,
      clipMp4: aspenClipMp4,
      ...copy.aspen,
      onHear: () =>
        window.dispatchEvent(
          new CustomEvent("open-homepage-aspen", {
            detail: { mode: "voice", start: true },
          }),
        ),
    },
    {
      key: "sara",
      animated: saraLoop,
      still: saraStill,
      clipWebm: saraClipWebm,
      clipMp4: saraClipMp4,
      ...copy.sara,
      onHear: () => navigate("/demo"),
    },
    {
      key: "alex",
      animated: alexLoop,
      still: alexStill,
      clipWebm: alexClipWebm,
      clipMp4: alexClipMp4,
      ...copy.alex,
      onHear: () => navigate("/setup"),
    },
  ] as const;

  const active = people.find((p) => p.key === activeKey) ?? null;

  // Lightbox chrome: Escape closes, and the page behind stays put
  // while the clip is open.
  useEffect(() => {
    if (!activeKey) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveKey(null);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [activeKey]);

  return (
    <section
      aria-labelledby="meet-the-team-title"
      className={compact ? "mt-8" : "py-10 sm:py-12"}
    >
      <div className={compact ? undefined : "container mx-auto px-5 sm:px-6"}>
        <h2
          id="meet-the-team-title"
          className={
            compact
              ? "text-lg font-bold text-foreground"
              : "text-2xl sm:text-3xl font-bold mb-3"
          }
        >
          {copy.title}
        </h2>
        {!compact && (
          <p className="text-sm text-muted-foreground max-w-3xl mb-6">{copy.intro}</p>
        )}
        <div
          className={`grid grid-cols-1 gap-4 sm:grid-cols-3 ${
            compact ? "mt-3 max-w-none" : "max-w-4xl"
          }`}
        >
          {people.map((person) => (
            <article
              key={person.key}
              className="flex min-w-0 flex-col items-center rounded-lg border border-border bg-card p-5 text-center"
            >
              <button
                type="button"
                onClick={() => setActiveKey(person.key)}
                aria-label={`${copy.watch} — ${person.role}`}
                className="group relative block w-full max-w-[200px] rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <img
                  src={frugal ? person.still : person.animated}
                  alt={person.alt}
                  loading="lazy"
                  width={200}
                  height={200}
                  className="aspect-square w-full rounded-lg object-cover object-top"
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform group-hover:scale-110"
                >
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                </span>
              </button>
              <h3 className="mt-4 text-base font-semibold">{person.role}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {person.text}
              </p>
              <button
                type="button"
                onClick={person.onHear}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded"
              >
                <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                {person.cta}
              </button>
            </article>
          ))}
        </div>
      </div>
      {active && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${copy.watch} — ${active.role}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActiveKey(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-card p-4 shadow-2xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">{active.role}</h3>
                <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-primary"
                  />
                  {copy.preRecorded}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveKey(null)}
                aria-label={copy.close}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <video
              key={active.key}
              className="aspect-square w-full rounded-lg bg-white object-cover"
              poster={active.still}
              autoPlay
              controls
              playsInline
              preload="auto"
            >
              <source src={active.clipWebm} type="video/webm" />
              <source src={active.clipMp4} type="video/mp4" />
            </video>
            <button
              type="button"
              onClick={() => {
                setActiveKey(null);
                active.onHear();
              }}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
              {active.cta}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default TeamSection;
