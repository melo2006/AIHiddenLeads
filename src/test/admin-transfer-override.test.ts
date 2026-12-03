// @vitest-environment node
// ADMIN LIVE-TRANSFER OVERRIDE (2026-12-03 — Ron's direction): while
// presenting a demo, Ron (signed in as a platform admin) types a
// prospect's number into the demo pages' "Admin — live transfer"
// panel and that session's Talk-to-manager handoff rings it. These
// tests pin the whole chain's pure layers: the resolver matrix
// (admins only, E.164 only), the installed composition carrying the
// override over the business's own agent-draft target, the sales
// composition stamp, the client's payload builder, the no-override
// compositions staying untouched, and the source wiring that feeds
// them (gemini-session's single resolution point + the three branch
// applications, and the client mint path).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  resolveAdminTransferOverride,
  resolveInstalledTransferTarget,
  transferTargetFromOverride,
} from "../../supabase/functions/_shared/language-offer";
import {
  applyAdminTransferOverride,
  businessDemoConfig,
  businessInstalledConfig,
  installedTransferRule,
} from "../../supabase/functions/_shared/voice-config";
import { buildTransferOverride } from "@/lib/adminTransferOverride";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

const PRO_CAR_LEAD_ID = "488bae46-10ef-48db-85b0-60fa0dd80449";
const PRO_CAR_KNOWLEDGE = [
  "Pro Car Auto Body Shop — collision repair in Pompano Beach, FL.",
  "=== CLIENT SETUP (configured by Ai Hidden Leads, 2026-12-02) ===",
  "Business: Pro Car Auto Body Shop — collision repair and auto body shop at 1705 N Dixie Hwy, Pompano Beach, FL 33060.",
  "GUARDRAILS — WHAT NOT TO SAY: Never quote a firm repair price or a firm completion date.",
].join("\n");
// The Pro Car demo agent's saved settings (wizard / account
// Conversation tab): Tiago's cell with his name.
const PRO_CAR_AGENT_DRAFT = { transferPhone: "+15618090887", transferManagerName: "Tiago" };

describe("transferTargetFromOverride — payload validation", () => {
  it("accepts a named target and trims both fields", () => {
    expect(transferTargetFromOverride({ phone: " +15618090887 ", name: " Tiago " })).toEqual({
      transferPhone: "+15618090887",
      transferManagerName: "Tiago",
    });
  });

  it("accepts an unnamed target — no name key rides along (generic-name rule)", () => {
    const target = transferTargetFromOverride({ phone: "+15618090887" });
    expect(target).toEqual({ transferPhone: "+15618090887" });
    expect(target && "transferManagerName" in target).toBe(false);
  });

  it("treats a blank or non-string name as no name", () => {
    expect(transferTargetFromOverride({ phone: "+15618090887", name: "   " })).toEqual({
      transferPhone: "+15618090887",
    });
    expect(transferTargetFromOverride({ phone: "+15618090887", name: 42 })).toEqual({
      transferPhone: "+15618090887",
    });
  });

  it("rejects numbers that are not well-formed E.164", () => {
    for (const phone of ["5618090887", "+0123456789", "+1", "+1954", "call me", "", "  "]) {
      expect(transferTargetFromOverride({ phone })).toBeNull();
    }
  });

  it("rejects malformed payloads", () => {
    for (const bad of [null, undefined, "x", 42, true, [], {}, { phone: 123 }, { name: "Tiago" }]) {
      expect(transferTargetFromOverride(bad)).toBeNull();
    }
  });
});

describe("resolveAdminTransferOverride — the admin gate", () => {
  const named = { phone: "+15618090887", name: "Tiago" };
  const unnamed = { phone: "+15618090887" };

  it("an admin's named payload resolves to the named target", () => {
    expect(resolveAdminTransferOverride("admin", named)).toEqual({
      transferPhone: "+15618090887",
      transferManagerName: "Tiago",
    });
  });

  it("an admin's unnamed payload resolves to the generic target", () => {
    expect(resolveAdminTransferOverride("admin", unnamed)).toEqual({ transferPhone: "+15618090887" });
  });

  it("anonymous callers resolve null — the payload is ignored entirely", () => {
    expect(resolveAdminTransferOverride(null, named)).toBeNull();
    expect(resolveAdminTransferOverride(undefined, named)).toBeNull();
    expect(resolveAdminTransferOverride("", named)).toBeNull();
  });

  it("signed-in non-admins resolve null", () => {
    for (const role of ["editor", "viewer", "owner", "Admin", "ADMIN"]) {
      expect(resolveAdminTransferOverride(role, named)).toBeNull();
    }
  });

  it("an admin with an invalid or missing payload resolves null", () => {
    expect(resolveAdminTransferOverride("admin", { phone: "5618090887" })).toBeNull();
    expect(resolveAdminTransferOverride("admin", null)).toBeNull();
    expect(resolveAdminTransferOverride("admin", undefined)).toBeNull();
  });
});

describe("installed composition — the override wins over the agent draft", () => {
  it("resolution order: agent draft first, then the admin override replaces it", () => {
    // gemini-session's installed-mode order, mirrored: the lead's
    // own resolution (agent draft ?? map) runs first…
    let target = resolveInstalledTransferTarget(PRO_CAR_LEAD_ID, PRO_CAR_AGENT_DRAFT);
    expect(target).toEqual({ transferPhone: "+15618090887", transferManagerName: "Tiago" });
    // …and a resolved admin override replaces it before composition.
    const override = resolveAdminTransferOverride("admin", { phone: "+19547706622", name: "Ron" });
    if (override) target = override;
    const config = businessInstalledConfig("Pro Car Auto Body Shop", PRO_CAR_KNOWLEDGE, {}, "", target);
    expect(config.transferPhone).toBe("+19547706622");
    expect(config.transferManagerName).toBe("Ron");
    expect(config.systemPrompt).toContain(installedTransferRule("Ron"));
  });

  it("an unnamed override composes the generic-name rule and an empty name field", () => {
    const override = resolveAdminTransferOverride("admin", { phone: "+19547706622" });
    const config = businessInstalledConfig("Pro Car Auto Body Shop", PRO_CAR_KNOWLEDGE, {}, "", override);
    expect(config.transferPhone).toBe("+19547706622");
    // The name field stays at the DEFAULT_AGENT empty string — the
    // handoff row and every downstream greeting read '' as generic.
    expect(config.transferManagerName).toBe("");
    expect(config.systemPrompt).toContain(installedTransferRule(undefined));
    expect(config.systemPrompt).toContain("a member of our team");
  });
});

describe("applyAdminTransferOverride — the sales-mode stamp", () => {
  const sales = businessDemoConfig("Pro Car Auto Body Shop", PRO_CAR_KNOWLEDGE, {});

  it("stamps phone, name, the audit flag and the honesty rule on a NEW config", () => {
    const stamped = applyAdminTransferOverride(sales, {
      transferPhone: "+15618090887",
      transferManagerName: "Tiago",
    });
    expect(stamped).not.toBe(sales);
    expect(stamped.transferPhone).toBe("+15618090887");
    expect(stamped.transferManagerName).toBe("Tiago");
    expect(stamped.adminTransferOverride).toBe(true);
    expect(stamped.systemPrompt).toBe(`${String(sales.systemPrompt)}\n${installedTransferRule("Tiago")}`);
  });

  it("an unnamed target stamps an empty name and the generic rule", () => {
    const stamped = applyAdminTransferOverride(sales, { transferPhone: "+15618090887" });
    expect(stamped.transferPhone).toBe("+15618090887");
    expect(stamped.transferManagerName).toBe("");
    expect(stamped.adminTransferOverride).toBe(true);
    expect(stamped.systemPrompt).toBe(`${String(sales.systemPrompt)}\n${installedTransferRule(undefined)}`);
  });

  it("leaves the composed config it was given untouched", () => {
    expect(sales.transferPhone).toBe("");
    expect(sales.transferManagerName).toBe("");
    expect("adminTransferOverride" in sales).toBe(false);
  });
});

describe("no-override compositions stay untouched", () => {
  it("the sales composition pins transferPhone '' and carries no override stamp", () => {
    const config = businessDemoConfig("Pro Car Auto Body Shop", PRO_CAR_KNOWLEDGE, {});
    expect(config.transferPhone).toBe("");
    expect("adminTransferOverride" in config).toBe(false);
    expect(config.systemPrompt).not.toContain("LIVE TRANSFER — THE ON-SCREEN");
  });

  it("the installed composition without a target pins the same", () => {
    const config = businessInstalledConfig("Pro Car Auto Body Shop", PRO_CAR_KNOWLEDGE, {}, "", null);
    expect(config.transferPhone).toBe("");
    expect("adminTransferOverride" in config).toBe(false);
    expect(config.systemPrompt).not.toContain("LIVE TRANSFER — THE ON-SCREEN");
  });
});

describe("buildTransferOverride — the panel's payload builder", () => {
  it("empty or digit-free input sends nothing", () => {
    expect(buildTransferOverride("")).toBeUndefined();
    expect(buildTransferOverride("   ")).toBeUndefined();
    expect(buildTransferOverride("()- ")).toBeUndefined();
  });

  it("a bare or punctuated 10-digit US number gains the +1 prefix", () => {
    expect(buildTransferOverride("9547706622")).toEqual({ phone: "+19547706622" });
    expect(buildTransferOverride("(954) 770-6622")).toEqual({ phone: "+19547706622" });
    expect(buildTransferOverride("954-770-6622")).toEqual({ phone: "+19547706622" });
  });

  it("an 11-digit number with a leading 1 gains only the +", () => {
    expect(buildTransferOverride("19547706622")).toEqual({ phone: "+19547706622" });
    expect(buildTransferOverride("+19547706622")).toEqual({ phone: "+19547706622" });
    expect(buildTransferOverride("+1 (954) 770-6622")).toEqual({ phone: "+19547706622" });
  });

  it("anything else is sent trimmed, exactly as typed (the server validates)", () => {
    expect(buildTransferOverride(" +44 20 7946 0958 ")).toEqual({ phone: "+44 20 7946 0958" });
  });

  it("the name rides along only when non-empty", () => {
    expect(buildTransferOverride("9547706622", " Tiago ")).toEqual({
      phone: "+19547706622",
      name: "Tiago",
    });
    expect(buildTransferOverride("9547706622", "  ")).toEqual({ phone: "+19547706622" });
    expect(buildTransferOverride("9547706622")).toEqual({ phone: "+19547706622" });
  });
});

describe("wiring — server (gemini-session)", () => {
  const fn = read("../../supabase/functions/gemini-session/index.ts");

  it("the request schema admits the override payload, bounded", () => {
    expect(fn).toContain(
      "transferOverride:z.object({phone:z.string().max(32),name:z.string().max(100).optional()}).optional()",
    );
  });

  it("resolution happens ONCE, from the server-loaded role, right after the role read", () => {
    expect(fn).toContain(
      "const adminTransferOverride=resolveAdminTransferOverride(role?.role, b.transferOverride);",
    );
    const roleRead = fn.indexOf("voice_platform_roles");
    const resolution = fn.indexOf("const adminTransferOverride=");
    expect(roleRead).toBeGreaterThan(-1);
    expect(resolution).toBeGreaterThan(roleRead);
  });

  it("installed mode: the override replaces the resolved target before composition, then stamps", () => {
    expect(fn).toContain("if(installedMode && adminTransferOverride) installedTransferTarget=adminTransferOverride;");
    expect(fn).toContain("if(installedMode && adminTransferOverride) config.adminTransferOverride=true;");
  });

  it("sales mode: the composed config is stamped through applyAdminTransferOverride", () => {
    expect(fn).toContain(
      "if(!installedMode && adminTransferOverride) config=applyAdminTransferOverride(config, adminTransferOverride);",
    );
  });

  it("the published-agent branch stamps fields only (no prompt append)", () => {
    expect(fn).toContain(
      "if(adminTransferOverride) { config.transferPhone=adminTransferOverride.transferPhone; config.transferManagerName=adminTransferOverride.transferManagerName ?? ''; config.adminTransferOverride=true; }",
    );
  });
});

describe("wiring — client (panel → DemoSite → widget → conversation → mint)", () => {
  const panel = read("../components/landing/demo-results/AdminTransferOverridePanel.tsx");
  const demoSite = read("../pages/DemoSite.tsx");
  const widget = read("../components/landing/demo-results/AspenDemoWidget.tsx");
  const conversation = read("../components/GeminiConversation.tsx");

  it("the panel carries the label, seeds its fields from the applied override (or Ron's number) and the Apply-restarts note", () => {
    expect(panel).toContain("Admin — live transfer");
    expect(panel).toContain('useState(appliedOverride?.phone ?? "+19547706622")');
    expect(panel).toContain('useState(appliedOverride?.name ?? "")');
    expect(panel).toContain("Applies on the next conversation start — Apply restarts Aspen now.");
  });

  it("the panel commits ONLY through Apply & restart, and Cancel just closes it", () => {
    expect(panel).toContain("onApply(buildTransferOverride(phone, name))");
    expect(panel).toContain("Apply &amp; restart");
    expect(panel).toContain("onClick={onCancel}");
    // No live-push of edits anymore: nothing leaves the panel until Apply.
    expect(panel).not.toContain("onOverrideChange");
    expect(panel).not.toContain("useEffect");
  });

  it("DemoSite gates the pill on the protected platform role and forwards the value", () => {
    expect(demoSite).toContain('supabase.from("voice_platform_roles").select("role").eq("user_id", authUser.id)');
    expect(demoSite).toContain('r.role === "admin"');
    expect(demoSite).toContain("{hasAnyPreview && isPlatformAdmin && (");
    expect(demoSite).toContain("transferOverride={transferOverride}");
  });

  it("the pill sits fixed at the viewport top-left and the panel stays closed until invoked", () => {
    expect(demoSite).toContain("fixed left-3 top-3 z-50");
    expect(demoSite).toContain("setTransferPanelOpen((open) => !open)");
    expect(demoSite).toContain("const [transferPanelOpen, setTransferPanelOpen] = useState(false);");
    expect(demoSite).toContain("{transferPanelOpen && (");
    expect(demoSite).toContain("appliedOverride={transferOverride}");
    expect(demoSite).toContain("onApply={applyTransferOverride}");
    expect(demoSite).toContain("onCancel={() => setTransferPanelOpen(false)}");
  });

  it("Apply commits the value, closes the panel and bumps the restart epoch that remounts the widget", () => {
    expect(demoSite).toContain("setTransferOverride(override);");
    expect(demoSite).toContain("setTransferRestartEpoch((epoch) => epoch + 1);");
    expect(demoSite).toContain("key={`admin-transfer-restart-${transferRestartEpoch}`}");
  });

  it("the widget forwards the override into the conversation", () => {
    expect(widget).toContain("transferOverride?: TransferOverride;");
    expect(widget).toContain("transferOverride={transferOverride}");
  });

  it("the conversation sends the override in the session mint body", () => {
    expect(conversation).toContain("transferOverride?: { phone: string; name?: string }");
    expect(conversation).toContain("clientDemo: clientDemo || undefined, transferOverride, draft, preview,");
  });
});
