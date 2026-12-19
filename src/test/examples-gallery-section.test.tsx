import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExamplesGallerySection from "@/components/landing/ExamplesGallerySection";
import { EXAMPLE_THUMBS } from "@/components/landing/examplesGalleryThumbs";
import {
  EXAMPLES_GALLERY,
  GALLERY_CATEGORY_ORDER,
  orderExamplesForDefaultView,
  type GalleryExample,
} from "@/data/examplesGallery";
import en from "../i18n/locales/en.json";

// Homepage examples gallery, business-first redesign (Ron's call,
// 2026-11-21): category filter chips, a business-first default view,
// a contained first-screenful grid with an expand button, and a
// "Don't see your industry?" strip whose niche list is text only.
// Expectations are computed from the gallery data + whichever
// examples currently have a real capture, so this test pins the
// BEHAVIOR and stays true as more captures land.
const { mockNavigate } = vi.hoisted(() => ({ mockNavigate: vi.fn() }));

vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      const value = key
        .split(".")
        .reduce<unknown>(
          (acc, part) =>
            acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
          en as unknown,
        );
      if (Array.isArray(value)) return value;
      if (typeof value !== "string") return key;
      return value.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => String(opts?.[name] ?? ""));
    },
  }),
}));

const visible: GalleryExample[] = EXAMPLES_GALLERY.filter((e) => EXAMPLE_THUMBS[e.slug]);
const cardLabel = (e: GalleryExample) => `Run the live demo on ${e.name}'s website`;

const gridCards = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>("[data-examples-gallery-grid] > button")];
const gridLabels = (container: HTMLElement) => gridCards(container).map((b) => b.getAttribute("aria-label"));
const chip = (container: HTMLElement, label: string) =>
  [...container.querySelectorAll<HTMLElement>("[data-examples-gallery-filters] button")].find((b) =>
    b.textContent?.startsWith(label),
  );

beforeEach(() => mockNavigate.mockClear());
afterEach(() => cleanup());

describe("ExamplesGallerySection (business-first, 2026-11-21)", () => {
  it("renders an All chip plus one chip per category that has a rendered example", () => {
    const { container } = render(<ExamplesGallerySection />);
    const chips = [...container.querySelectorAll("[data-examples-gallery-filters] button")];
    const present = GALLERY_CATEGORY_ORDER.filter((category) =>
      visible.some((e) => e.category === category),
    );
    expect(chips).toHaveLength(present.length + 1);
    expect(chip(container, "All")).toBeTruthy();
    for (const category of present) {
      const count = visible.filter((e) => e.category === category).length;
      const found = chips.find((b) => b.textContent?.includes(`(${count})`));
      expect(found, category).toBeTruthy();
    }
    expect(chip(container, "All")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("the default view is business-first and contained to the first screenful", () => {
    const { container } = render(<ExamplesGallerySection />);
    const expected = orderExamplesForDefaultView(visible);
    const labels = gridLabels(container);
    expect(labels).toHaveLength(Math.min(9, expected.length));
    expect(labels).toEqual(expected.slice(0, 9).map(cardLabel));
    expect(labels[0]).toBe(cardLabel(expected[0]));
    expect(expected[0].kind).toBe("b2b");
    // The ≤3-realtors-in-the-first-9 shape needs at least 6 rendered
    // B2B examples; while only some B2B captures exist, the rendered
    // subset cannot satisfy it (the data test pins the rule on the
    // full gallery). Once every B2B capture lands, this asserts live.
    if (visible.filter((e) => e.kind === "b2b").length >= 6) {
      expect(expected.slice(0, 9).filter((e) => e.kind === "realtor").length).toBeLessThanOrEqual(3);
    }
  });

  it("Show all expands the grid in place and Show fewer collapses it back", () => {
    const { container, getByRole } = render(<ExamplesGallerySection />);
    if (visible.length <= 9) return; // nothing to expand with this few captures
    fireEvent.click(getByRole("button", { name: `Show all ${visible.length} examples` }));
    expect(gridCards(container)).toHaveLength(visible.length);
    fireEvent.click(getByRole("button", { name: "Show fewer examples" }));
    expect(gridCards(container)).toHaveLength(9);
  });

  it("the Real Estate filter shows only realtors, and switching filters resets the expansion", () => {
    const { container, getByRole } = render(<ExamplesGallerySection />);
    const realtors = visible.filter((e) => e.category === "real-estate");
    if (visible.length > 9) {
      fireEvent.click(getByRole("button", { name: `Show all ${visible.length} examples` }));
      expect(gridCards(container)).toHaveLength(visible.length);
    }
    fireEvent.click(chip(container, "Real Estate")!);
    const labels = gridLabels(container);
    expect(labels).toHaveLength(Math.min(9, realtors.length));
    expect(labels).toEqual(realtors.slice(0, 9).map(cardLabel));
    if (realtors.length > 9) {
      fireEvent.click(getByRole("button", { name: `Show all ${realtors.length} examples` }));
      expect(gridCards(container)).toHaveLength(realtors.length);
    }
    // Back to All: collapsed to the first screenful again.
    fireEvent.click(chip(container, "All")!);
    expect(gridCards(container)).toHaveLength(Math.min(9, visible.length));
  });

  it("clicking a card still launches the pinned sample demo through /demo", () => {
    const { container } = render(<ExamplesGallerySection />);
    const first = orderExamplesForDefaultView(visible)[0];
    fireEvent.click(gridCards(container)[0]);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    const target = String(mockNavigate.mock.calls[0][0]);
    expect(target.startsWith("/demo?")).toBe(true);
    expect(target).toContain(`leadId=${first.leadId}`);
    expect(target).toContain("sample=1");
  });

  it("the featured Meridian demo sits above the filter chips with its try-it script", () => {
    const { container, getByRole } = render(<ExamplesGallerySection />);
    const featured = container.querySelector("[data-examples-gallery-featured]");
    expect(featured).toBeTruthy();
    const filters = container.querySelector("[data-examples-gallery-filters]");
    expect(
      featured!.compareDocumentPosition(filters!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(featured?.textContent).toContain("See a live Salesforce example");
    expect(featured?.textContent).toContain("Meridian Flow Systems");
    expect(featured?.textContent).toContain(
      "In this demo Aspen works in Sales Cloud and Service Cloud",
    );
    expect(featured?.textContent).toContain("See the integration details below");
    expect(featured?.textContent).toContain(
      "Do you have part MM-1180 — and is it in stock?",
    );
    // Steps accordion (Ron's call, 2026-12-12): only the first two
    // steps show until the visitor taps to see all of them.
    expect(featured?.textContent).not.toContain(
      "Open a case for me about a pump problem.",
    );
    // Since 2026-12-19 the Palmetto card below carries the same
    // accordion with the same button label, so reach the Meridian
    // one inside its own card.
    const meridianSeeAll = [
      ...(featured as HTMLElement).querySelectorAll("button"),
    ].find((b) => b.textContent?.includes("Tap here to see all the steps"));
    fireEvent.click(meridianSeeAll!);
    expect(featured?.textContent).toContain(
      "Open a case for me about a pump problem.",
    );
    expect(featured?.textContent).toContain(
      "She opens a real Salesforce case while you talk",
    );
    expect(featured?.textContent).toContain(
      "We can connect Aspen to your company's CRM the same way.",
    );
    const meridianCta = [
      ...(featured as HTMLElement).querySelectorAll("button"),
    ].find((b) => b.textContent === "Try the live demo");
    fireEvent.click(meridianCta!);
    expect(mockNavigate).toHaveBeenCalledWith("/clients/meridian-flow-systems");
  });

  it("the CRM intro above the featured demos states the integration offer plainly", () => {
    const { container } = render(<ExamplesGallerySection />);
    const intro = container.querySelector("[data-examples-gallery-crm-intro]");
    expect(intro).toBeTruthy();
    expect(intro?.textContent).toContain(
      "Connected to your CRM — answering from your live data",
    );
    expect(intro?.textContent).toContain("connected to a real CRM — Salesforce");
    expect(intro?.textContent).toContain(
      "other CRM and ERP back-office systems",
    );
    expect(intro?.textContent).toContain("looks answers up live");
    expect(intro?.textContent).toContain(
      "your visitors, your leads and your existing customers",
    );
    expect(intro?.textContent).toContain("sales and support questions");
    // The intro leads both featured cards.
    const featured = container.querySelector("[data-examples-gallery-featured]");
    expect(
      intro!.compareDocumentPosition(featured!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("the featured Palmetto demo sits alongside Meridian with its try-it script", () => {
    const { container, getByRole } = render(<ExamplesGallerySection />);
    const palmetto = container.querySelector(
      "[data-examples-gallery-featured-palmetto]",
    );
    expect(palmetto).toBeTruthy();
    // Below the Meridian card, above the filter chips.
    const featured = container.querySelector("[data-examples-gallery-featured]");
    expect(
      featured!.compareDocumentPosition(palmetto!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const filters = container.querySelector("[data-examples-gallery-filters]");
    expect(
      palmetto!.compareDocumentPosition(filters!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(palmetto?.textContent).toContain("See a live Salesforce example");
    expect(palmetto?.textContent).toContain("Palmetto Premium Cigars");
    expect(palmetto?.textContent).toContain(
      "In this demo Frank works in Sales Cloud and Service Cloud",
    );
    expect(palmetto?.textContent).toContain(
      "Do you have the Palmetto Reserve No. 2 — and is it in stock?",
    );
    // Same steps accordion shape as Meridian: later steps wait for the tap.
    expect(palmetto?.textContent).not.toContain(
      "A shipment arrived damaged — open a case for me.",
    );
    // Both cards' accordions share the button label, so reach the
    // Palmetto one inside its own card.
    const palmettoCard = palmetto as HTMLElement;
    const seeAll = [...palmettoCard.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Tap here to see all the steps"),
    );
    fireEvent.click(seeAll!);
    expect(palmetto?.textContent).toContain(
      "A shipment arrived damaged — open a case for me.",
    );
    expect(palmetto?.textContent).toContain(
      "He opens a real Salesforce case while you talk",
    );
    expect(palmetto?.textContent).toContain(
      "We can connect Frank to your company's CRM the same way.",
    );
    const cta = [...palmettoCard.querySelectorAll("button")].find(
      (b) => b.textContent === "Try the live demo",
    );
    fireEvent.click(cta!);
    expect(mockNavigate).toHaveBeenCalledWith("/clients/palmetto-premium-cigars");
  });

  it("the industry strip lists niches as plain text (not demos) with the free-demo CTA", () => {
    const { container, getByRole } = render(<ExamplesGallerySection />);
    expect(container.textContent).toContain("Don't see your industry?");
    const stripHeading = [...container.querySelectorAll("h3")].find((h) =>
      h.textContent?.includes("Don't see your industry?"),
    );
    const strip = stripHeading?.closest("div");
    const nicheItems = [...(strip?.querySelectorAll("li") ?? [])].map((li) => li.textContent);
    expect(nicheItems).toContain("Chiropractors");
    expect(nicheItems).toContain("E-commerce stores");
    expect(nicheItems).toHaveLength(13);
    fireEvent.click(getByRole("button", { name: "Try Aspen live on your own website — free" }));
    expect(mockNavigate).toHaveBeenCalledWith("/demo");
  });
});
