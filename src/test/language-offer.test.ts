// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  LANGUAGE_OFFER_LINES,
  languageOfferAffirmation,
  languageOfferForLead,
  languageOfferFromConfig,
  languageOfferProtocol,
  offeredLanguageInModelTurn,
} from "../../supabase/functions/_shared/language-offer";
import { requestedConversationLanguage } from "../../supabase/functions/_shared/conversation-language";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const geminiSession = read("../../supabase/functions/gemini-session/index.ts");
const liveProxy = read("../../supabase/functions/gemini-live-proxy/index.ts");

const PRO_CAR_LEAD = "488bae46-10ef-48db-85b0-60fa0dd80449";
// A real pinned example lead (Essig Pools) — a demo lead with NO
// offer setting, standing in for every ordinary lead.
const CONTROL_LEAD = "720da556-14df-44d6-83f8-f3e6b778176e";

describe("per-lead language offer setting (Ron's rule, 2026-12-02)", () => {
  it("enables Portuguese + Spanish offers for the Pro Car lead only", () => {
    expect(languageOfferForLead(PRO_CAR_LEAD)).toEqual({ languages: ["Portuguese", "Spanish"] });
  });

  it("is OFF for every other lead — the standard explicit-request rule stands", () => {
    expect(languageOfferForLead(CONTROL_LEAD)).toBeNull();
    expect(languageOfferForLead("00000000-0000-0000-0000-000000000000")).toBeNull();
    expect(languageOfferForLead(null)).toBeNull();
    expect(languageOfferForLead(undefined)).toBeNull();
    expect(languageOfferForLead(42)).toBeNull();
  });

  it("validates the session-config stamp and rejects malformed stamps", () => {
    expect(languageOfferFromConfig({ languageOffer: { languages: ["Portuguese", "Spanish"] } }))
      .toEqual({ languages: ["Portuguese", "Spanish"] });
    expect(languageOfferFromConfig({})).toBeNull();
    expect(languageOfferFromConfig({ languageOffer: true })).toBeNull();
    expect(languageOfferFromConfig({ languageOffer: { languages: [] } })).toBeNull();
    expect(languageOfferFromConfig({ languageOffer: { languages: [42] } })).toBeNull();
    expect(languageOfferFromConfig(null)).toBeNull();
  });
});

describe("offer-and-confirm protocol text", () => {
  const protocol = languageOfferProtocol(["Portuguese", "Spanish"]);

  it("carries the canonical offer lines IN Portuguese and Spanish", () => {
    expect(protocol).toContain(LANGUAGE_OFFER_LINES.Portuguese);
    expect(LANGUAGE_OFFER_LINES.Portuguese).toContain("Quer que eu continue em português?");
    expect(protocol).toContain(LANGUAGE_OFFER_LINES.Spanish);
    expect(LANGUAGE_OFFER_LINES.Spanish).toContain("¿Quiere que continúe en español?");
  });

  it("is offer-and-confirm, never auto-switch: confirmation is the only trigger", () => {
    expect(protocol).toContain("Switch ONLY if they clearly confirm the offer");
    expect(protocol).toContain("detection alone never authorizes a switch");
    expect(protocol).toContain("call select_conversation_language");
  });

  it("never authorizes a switch from an accent, a name, or an unclear turn", () => {
    expect(protocol).toContain("never just an accent");
    expect(protocol).toContain("NEVER switch because of an accent or a guess");
    expect(protocol).toContain("A turn you cannot clearly understand is never a trigger");
  });

  it("offers once and stays put on a decline", () => {
    expect(protocol).toContain("do not offer that language again");
  });
});

describe("proxy corroboration: detecting the model's offer", () => {
  const offered = ["Portuguese", "Spanish"];

  it("detects the canonical offers", () => {
    expect(offeredLanguageInModelTurn(LANGUAGE_OFFER_LINES.Portuguese, offered)).toBe("Portuguese");
    expect(offeredLanguageInModelTurn(LANGUAGE_OFFER_LINES.Spanish, offered)).toBe("Spanish");
    expect(offeredLanguageInModelTurn("Would you like me to continue in Portuguese?", offered)).toBe("Portuguese");
  });

  it("a mere mention of a language is not an offer", () => {
    expect(offeredLanguageInModelTurn("We also serve many Portuguese-speaking customers here in Pompano Beach.", offered)).toBeNull();
    expect(offeredLanguageInModelTurn("Our owner speaks Spanish and Portuguese.", offered)).toBeNull();
    expect(offeredLanguageInModelTurn("", offered)).toBeNull();
  });

  it("an offer of a language outside the stamp does not arm", () => {
    expect(offeredLanguageInModelTurn("Voulez-vous que je continue en français?", offered)).toBeNull();
  });
});

describe("proxy corroboration: the visitor's confirmation", () => {
  it("accepts bare affirmations in the offered language", () => {
    expect(languageOfferAffirmation("Sim!", "Portuguese")).toBe(true);
    expect(languageOfferAffirmation("Sim, por favor.", "Portuguese")).toBe(true);
    expect(languageOfferAffirmation("Claro que sim", "Portuguese")).toBe(true);
    expect(languageOfferAffirmation("Quero sim", "Portuguese")).toBe(true);
    expect(languageOfferAffirmation("Sí, claro", "Spanish")).toBe(true);
    expect(languageOfferAffirmation("Sí, por favor", "Spanish")).toBe(true);
    expect(languageOfferAffirmation("Yes, please", "Portuguese")).toBe(true);
  });

  it("rejects declines, new topics, and content-bearing turns", () => {
    expect(languageOfferAffirmation("Não, obrigado", "Portuguese")).toBe(false);
    expect(languageOfferAffirmation("No, gracias", "Spanish")).toBe(false);
    expect(languageOfferAffirmation("Quanto custa o reparo do meu carro?", "Portuguese")).toBe(false);
    expect(languageOfferAffirmation("Sim, e quanto custa o reparo?", "Portuguese")).toBe(false);
    expect(languageOfferAffirmation("", "Portuguese")).toBe(false);
  });

  it("a bare yes in the WRONG offered language does not confirm", () => {
    // "sim" is Portuguese; it must not confirm a Spanish offer.
    expect(languageOfferAffirmation("Sim", "Spanish")).toBe(false);
  });

  it("full directed requests still belong to the standing detector, not the affirmation path", () => {
    expect(languageOfferAffirmation("Pode falar português", "Portuguese")).toBe(false);
    expect(requestedConversationLanguage("Pode falar português")).toBe("Portuguese");
    expect(requestedConversationLanguage("Habla español por favor")).toBe("Spanish");
    // …and the bare affirmations the gate corroborates are invisible
    // to the directed-request detector — which is exactly why the
    // corroboration path exists.
    expect(requestedConversationLanguage("Sim!")).toBeNull();
    expect(requestedConversationLanguage("Sí, claro")).toBeNull();
  });
});

describe("composition wiring", () => {
  it("gemini-session stamps the offer from the server-fetched lead id and splices the protocol", () => {
    expect(geminiSession).toContain("languageOfferForLead(b.leadId)");
    expect(geminiSession).toContain("config.languageOffer={languages:languageOffer.languages}");
    expect(geminiSession).toContain("languageOfferProtocol(languageOffer.languages)");
  });

  it("the proxy corroborates only on stamped sessions and leaves the directed-request rule first", () => {
    expect(liveProxy).toContain("languageOfferFromConfig(config)");
    expect(liveProxy).toContain("pendingLanguageOffer");
    expect(liveProxy).toContain("language_offer_confirmed");
    const gate = liveProxy.indexOf("select_conversation_language') {");
    const directed = liveProxy.indexOf("callerLanguageRequest &&", gate);
    const corroborated = liveProxy.indexOf("languageOfferAffirmation(callerUtterance", gate);
    expect(directed).toBeGreaterThan(gate);
    expect(corroborated).toBeGreaterThan(directed);
  });
});
