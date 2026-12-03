// LEAN ASPEN (A/B experiment, 2026-12-03 — Ron's hypothesis): a
// minimal-prompt Aspen variant, selected ONLY by the explicit lean
// flag (demo page URL lean=1 → GeminiConversation mint →
// gemini-session), so Ron can A/B Aspen's instruction weight against
// the production composition on the same business. These tests pin
// the lean compositions (short; identity, stored greeting, knowledge
// essentials, transfer rule, basic behavior; NONE of the layered
// sales policy / pacing / choreography), the essentials extractor,
// the flag wiring, and that the production compositions carry no
// lean stamp (flag off → byte-identical composition inputs).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  LEAN_BASIC_BEHAVIOR,
  TRANSFER_ANNOUNCEMENT_RULE,
  businessDemoConfig,
  businessInstalledConfig,
  businessLeanDemoConfig,
  businessLeanInstalledConfig,
  leanKnowledgeEssentials,
  storedReceptionistGreeting,
} from "../../supabase/functions/_shared/voice-config";
import { transferTargetForLead } from "../../supabase/functions/_shared/language-offer";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

// The Pro Car lead's stored knowledge shape, extended to the real
// appended-section layout (CLIENT SETUP … SUPPLEMENTAL FAQ … SITE
// FACTS … INSURERS … TOWING INTAKE … GUARDRAILS last).
const PRO_CAR_GREETING =
  "Thanks for calling Pro Car Auto Body Shop — this is Aspen. We handle collision repair and insurance claims, and every paint job is backed by our lifetime warranty on paint and labor. How can I help you today?";
const PRO_CAR_KNOWLEDGE = [
  "Pro Car Auto Body Shop — collision repair in Pompano Beach, FL.",
  "=== CLIENT SETUP (configured by Ai Hidden Leads, 2026-12-02) ===",
  "Business: Pro Car Auto Body Shop — collision repair and auto body shop at 1705 N Dixie Hwy, Pompano Beach, FL 33060.",
  "Owner: Tiago. When a caller asks for the owner or asks to be transferred to a person, the transfer target is Tiago, the owner of Pro Car Auto Body Shop.",
  `Aspen's greeting when she answers for Pro Car Auto Body Shop: "${PRO_CAR_GREETING}"`,
  "SUPPLEMENTAL FAQ",
  "Q: Do you offer free estimates? A: Yes — this long FAQ body is not part of the essentials.",
  "SITE FACTS",
  "A site fact that is not part of the essentials either.",
  "INSURERS: Pro Car works with most major insurance companies, including GEICO and Progressive.",
  "TOWING INTAKE: Ask where the vehicle is and whether anyone is hurt.",
  "GUARDRAILS — WHAT NOT TO SAY: Never quote any repair price or price range — not even a ballpark. Never give a firm completion date. Never advise whether an insurer WILL cover a claim. Never offer mechanical/engine repair or car sales. Never claim to be human.",
].join("\n");

const PRO_CAR_IDENTITY = {
  name: "Aspen",
  voice: "Leda",
  videoAvatar: { provider: "simli", faceId: "aspen-face-id", enabled: true },
};

describe("leanKnowledgeEssentials", () => {
  const essentials = leanKnowledgeEssentials(PRO_CAR_KNOWLEDGE);

  it("extracts the CLIENT SETUP facts and the GUARDRAILS block", () => {
    expect(essentials).toContain("CLIENT SETUP");
    expect(essentials).toContain("1705 N Dixie Hwy, Pompano Beach, FL 33060");
    expect(essentials).toContain(PRO_CAR_GREETING);
    expect(essentials).toContain("GUARDRAILS — WHAT NOT TO SAY");
    expect(essentials).toContain("Never claim to be human");
  });

  it("excludes the later knowledge sections and never doubles the guardrails", () => {
    expect(essentials).not.toContain("this long FAQ body");
    expect(essentials).not.toContain("not part of the essentials either");
    expect(essentials).not.toContain("INSURERS:");
    expect(essentials).not.toContain("TOWING INTAKE:");
    expect(essentials.match(/GUARDRAILS/g)).toHaveLength(1);
  });

  it("returns empty for a plain scan with no configured sections", () => {
    expect(leanKnowledgeEssentials("A business with a plain scan and no setup section.")).toBe("");
    expect(leanKnowledgeEssentials("")).toBe("");
  });
});

describe("businessLeanInstalledConfig", () => {
  const target = transferTargetForLead("488bae46-10ef-48db-85b0-60fa0dd80449");
  const lean = businessLeanInstalledConfig(
    "Pro Car Auto Body Shop",
    PRO_CAR_KNOWLEDGE,
    PRO_CAR_IDENTITY,
    storedReceptionistGreeting(PRO_CAR_KNOWLEDGE),
    target,
  );
  const normal = businessInstalledConfig(
    "Pro Car Auto Body Shop",
    PRO_CAR_KNOWLEDGE,
    PRO_CAR_IDENTITY,
    storedReceptionistGreeting(PRO_CAR_KNOWLEDGE),
    target,
  );

  it("is stamped lean, installed (no simulation), with the same voice and avatar as production", () => {
    expect(lean.lean).toBe(true);
    expect(lean.simulation).toBe(false);
    expect(lean.name).toBe(normal.name);
    expect(lean.voice).toBe("Leda");
    expect(lean.voice).toBe(normal.voice);
    expect(lean.videoAvatar).toEqual(normal.videoAvatar);
  });

  it("opens with the business's stored greeting, verbatim", () => {
    expect(lean.greeting).toBe(PRO_CAR_GREETING);
    expect(lean.systemPrompt).toContain(PRO_CAR_GREETING);
  });

  it("carries identity, essentials, the transfer rules and the basic behavior", () => {
    expect(lean.systemPrompt).toContain("the receptionist for Pro Car Auto Body Shop");
    expect(lean.systemPrompt).toContain("1705 N Dixie Hwy");
    expect(lean.systemPrompt).toContain("GUARDRAILS — WHAT NOT TO SAY");
    expect(lean.systemPrompt).toContain(TRANSFER_ANNOUNCEMENT_RULE);
    // The Pro Car target carries a number with NO stored name, so the
    // generic-name live-transfer rule rides along (never a name).
    expect(lean.systemPrompt).toContain("a member of our team");
    expect(lean.systemPrompt).toContain(LEAN_BASIC_BEHAVIOR);
  });

  it("carries NONE of the layered production material", () => {
    for (const marker of [
      "THE SIMULATION ENTRY",
      "STEPPING OUT AND CLOSING THE DEMO",
      "CAPTURE THE CALLER",
      "THE COMPANY INTRODUCTION",
      "partner for growth",
      "mock-up",
      "Can I transfer you to Sara now?",
    ]) {
      expect(lean.systemPrompt).not.toContain(marker);
    }
  });

  it("is a fraction of the production prompt, and its only source knowledge is the essentials", () => {
    expect(lean.systemPrompt.length).toBeLessThan(normal.systemPrompt.length * 0.25);
    expect(lean.sourceKnowledge).toContain("GUARDRAILS — WHAT NOT TO SAY");
    expect(lean.sourceKnowledge).not.toContain("this long FAQ body");
    expect(lean.sourceKnowledge.length).toBeLessThan(normal.sourceKnowledge.length);
  });

  it("stamps the resolved transfer target exactly like production", () => {
    expect(target?.transferPhone).toBe("+19547706622");
    expect(lean.transferPhone).toBe(normal.transferPhone);
  });
});

describe("businessLeanDemoConfig", () => {
  const lean = businessLeanDemoConfig("Pro Car Auto Body Shop", PRO_CAR_KNOWLEDGE, PRO_CAR_IDENTITY);
  const normal = businessDemoConfig("Pro Car Auto Body Shop", PRO_CAR_KNOWLEDGE, PRO_CAR_IDENTITY);

  it("is stamped lean, keeps the demo machinery (simulation on) and the same voice", () => {
    expect(lean.lean).toBe(true);
    expect(lean.simulation).toBe(true);
    expect(lean.voice).toBe(normal.voice);
    expect(lean.greeting).toBe(normal.greeting);
  });

  it("carries identity, the transfer rule and the basic behavior — and no knowledge payload", () => {
    expect(lean.systemPrompt).toContain("the virtual assistant for Pro Car Auto Body Shop");
    expect(lean.systemPrompt).toContain(TRANSFER_ANNOUNCEMENT_RULE);
    expect(lean.systemPrompt).toContain(LEAN_BASIC_BEHAVIOR);
    expect(lean.sourceKnowledge).toBe("");
  });

  it("carries NONE of the sales layer or choreography", () => {
    for (const marker of [
      "THE SIMULATION ENTRY",
      "THE OPENING CONTINUES IN SHORT BEATS",
      "STEPPING OUT AND CLOSING THE DEMO",
      "partner for growth",
      "Can I transfer you to Sara now?",
      "mock-up layered over a copy",
    ]) {
      expect(lean.systemPrompt).not.toContain(marker);
    }
    expect(lean.systemPrompt.length).toBeLessThan(normal.systemPrompt.length * 0.2);
  });
});

describe("lean flag wiring", () => {
  it("gemini-session accepts the lean flag and routes it to the lean compositions", () => {
    const fn = read("../../supabase/functions/gemini-session/index.ts");
    expect(fn).toContain("lean:z.boolean().optional()");
    expect(fn).toContain("const leanMode=b.lean===true;");
    expect(fn).toContain("businessLeanInstalledConfig(");
    expect(fn).toContain("businessLeanDemoConfig(");
  });

  it("the client threads lean=1 from the page URL to the mint, the same way as clientDemo", () => {
    const page = read("../pages/DemoSite.tsx");
    expect(page).toContain('rawSearchParams.get("lean") === "1"');
    expect(page).toContain("lean={leanRequested}");
    const widget = read("../components/landing/demo-results/AspenDemoWidget.tsx");
    expect(widget).toContain("lean={lean}");
    const convo = read("../components/GeminiConversation.tsx");
    expect(convo).toContain("lean: lean || undefined");
  });

  it("production compositions carry no lean stamp (flag off → unchanged)", () => {
    expect("lean" in businessInstalledConfig("Pro Car Auto Body Shop", PRO_CAR_KNOWLEDGE, PRO_CAR_IDENTITY)).toBe(false);
    expect("lean" in businessDemoConfig("Pro Car Auto Body Shop", PRO_CAR_KNOWLEDGE, PRO_CAR_IDENTITY)).toBe(false);
  });
});
