// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const widget = read("../components/landing/demo-results/AspenDemoWidget.tsx");
const boundary = read("../components/AssistantErrorBoundary.tsx");
const en = JSON.parse(read("../i18n/locales/en.json")) as { panel: Record<string, string> };

/**
 * Regression pin for the 2026-12-03 dead restart card: merge abfa061
 * (PR #143's conflict resolution) dropped the opening of the
 * <GeminiConversation … /> element in AspenDemoWidget, leaving its tail
 * props behind as JSX text. The orphaned {transferOverride} object child
 * then threw on every render for signed-in admins, the error boundary's
 * card appeared, and its Restart — a bare failed-flag reset — re-rendered
 * the same throwing tree, so the button appeared to do nothing. These
 * pins fail if the element or any of its union props go missing again.
 */
describe("AspenDemoWidget mounts the real GeminiConversation (merge-regression pin)", () => {
  it("renders the full conversation element with the union of the demo props", () => {
    expect(widget).toContain("<GeminiConversation");
    for (const pin of [
      "clientDemo={clientDemo}",
      "lean={lean}",
      "transferOverride={transferOverride}",
      "onUserTranscript={onUserTranscript}",
      "shellControlsRef={shellControlsRef}",
      "onShellState={setShellState}",
      "belowAvatar=",
      "windowControls=",
    ]) {
      expect(widget).toContain(pin);
    }
  });

  it("leaves no orphaned props fragment behind as JSX text", () => {
    expect(widget).not.toMatch(/^clientDemo=\{clientDemo\}/m);
  });
});

describe("AssistantErrorBoundary cannot loop on a dead Restart (2026-12-03)", () => {
  it("caps consecutive restart failures and converts to a dismissible notice", () => {
    expect(boundary).toContain("MAX_RESTART_FAILURES");
    expect(boundary).toContain("panel.errorStillBody");
    expect(boundary).toContain("panel.errorDismissButton");
    expect(boundary).toContain("resetKey");
  });

  it("has the dismiss copy in the English locale", () => {
    expect(en.panel.errorStillBody).toBeTruthy();
    expect(en.panel.errorDismissButton).toBeTruthy();
    expect(en.panel.errorRestartBody).toBeTruthy();
    expect(en.panel.errorRestartButton).toBeTruthy();
  });
});
