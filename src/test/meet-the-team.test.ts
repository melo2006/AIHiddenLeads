// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Pins for the "Meet the team" section (audit: meet-the-team-audit-2026-11-09.md;
 * homepage placement: Ron's call, 2026-11-09 — directly under the hero).
 *
 * Source-level pins in the style of demo-invite.test.ts: the section is
 * assembled from real shipped assets and audit-approved copy, so these
 * assertions read the real component/page sources rather than
 * re-implementing them.
 */

const read = (rel: string) =>
  readFileSync(new URL(rel, import.meta.url), "utf8");

const section = read("../components/landing/TeamSection.tsx");
const index = read("../pages/Index.tsx");
const tryDemo = read("../pages/TryDemo.tsx");

describe("meet the team section", () => {
  it("Aspen's card uses the approved Gemini loop — the real face, never a redraw", () => {
    // Ron, 2026-12-14: the old team wave (aspen-team-wave.webp) was the
    // rejected animation with the shadow/ghost hands. The card now uses
    // aspen-gemini-loop.webp — the same approved loop as the minimized
    // bubble and the featured block — and the old asset must not return.
    expect(section).toContain('from "@/assets/aspen-gemini-loop.webp"');
    expect(section).not.toContain("aspen-team-wave");
    // The widget's own usage of the same still is untouched (FloatingPersonFrame
    // pin lives in demo-invite.test.ts).
    expect(section).not.toContain("FloatingPersonFrame");
  });

  it("renders the three approved people with their audit roles", () => {
    expect(section).toContain("Aspen — your host");
    expect(section).toContain("Sara — your demo receptionist");
    expect(section).toContain("Alex — setup & support");
    // Alex is a support specialist — never an "engineer".
    expect(section.toLowerCase()).not.toContain("engineer");
  });

  it("keeps Sara's honesty wording: a mock-up, the real site unchanged", () => {
    expect(section).toContain("mock-up of your website");
    expect(section).toContain("Nothing on your real site is changed.");
  });

  it("wires Sara and Alex to their real faces and captured-loop paths", () => {
    // The catalogue stills of the exact Simli faces (personas.ts SARA_FACE_ID,
    // alex-guide.ts ALEX_FACE_ID) are the shipped fallbacks/posters.
    expect(section).toContain("f735e62c-dce7-4c0b-8e85-1c7e21774c45.webp");
    expect(section).toContain("a36d66df-a23d-4569-996b-d0e990019857.webp");
    // Captured loops drop into src/assets/team/ under these names.
    expect(section).toContain("assets/team/sara-loop.webp");
    expect(section).toContain("assets/team/alex-loop.webp");
  });

  it("loops resolve via static imports — never import.meta.glob (production regression)", () => {
    // Regression pin for the defect found live on 2026-11-09: the section
    // originally resolved the loops through
    //   import.meta.glob("../assets/team/*.webp", { eager: true })
    // Vite's glob transform joins the importer dir with the RAW pattern
    // via posix.join, so ".." cancelled the importer's last segment
    // (src/components/landing → src/components) and the scan ran against
    // the nonexistent src/components/assets/team/ — zero matches, no
    // warning, and the production bundle shipped `Object.assign({})`,
    // silently degrading both cards to the catalogue stills while every
    // source-level test stayed green. Static imports cannot fall into
    // that trap: they resolve against the file's real directory and the
    // build FAILS loudly if a committed loop file ever goes missing.
    expect(section).not.toContain("import.meta.glob");
    expect(section).toContain('import saraLoop from "@/assets/team/sara-loop.webp"');
    expect(section).toContain('import alexLoop from "@/assets/team/alex-loop.webp"');
    // And the committed loop files the imports point at must exist.
    for (const name of ["sara-loop.webp", "alex-loop.webp"]) {
      expect(existsSync(new URL(`../assets/team/${name}`, import.meta.url))).toBe(true);
    }
  });

  it("hear-her/him affordances: Aspen opens the widget, Sara goes to /demo, Alex to /setup", () => {
    expect(section).toContain("open-homepage-aspen");
    expect(section).toContain('navigate("/demo")');
    expect(section).toContain('navigate("/setup")');
  });

  it("homepage: the section sits directly under the hero, above Stats", () => {
    const hero = index.indexOf("<HeroSection");
    const team = index.indexOf("<TeamSection />");
    const stats = index.indexOf("<StatsSection");
    expect(hero).toBeGreaterThan(-1);
    expect(team).toBeGreaterThan(hero);
    expect(stats).toBeGreaterThan(team);
  });

  it("demo page: no longer mounted (Publish #73 one-screen demo page)", () => {
    // Publish #73 (owner directive, 2026-11-15) compacted /demo to a
    // single screen and removed every below-the-fold section, this one
    // included: the "meet the team / pick your face" story is now told
    // by the scan screen's avatar row (Aspen / Frank / Sara + more).
    // The section itself is untouched and still mounts on the homepage
    // (pinned above); the demo page's intake + widget mounts are intact.
    expect(tryDemo).not.toContain("<TeamSection");
    expect(tryDemo).toContain("<DemoIntakePanel");
    expect(tryDemo).toContain("<GeminiAgentWidget");
  });

  it("pre-recorded clips: every card's picture opens a labelled clip lightbox (Phase 1, 2026-12-15)", () => {
    // The clips are real captures of the exact faces above (live Simli
    // sessions fed each presenter's own TTS line — see the provenance
    // comment in TeamSection.tsx), committed as static imports in the
    // same never-glob style as the loops.
    expect(section).not.toContain("import.meta.glob");
    for (const name of ["aspen", "sara", "alex"]) {
      expect(section).toContain(`import ${name}ClipWebm from "@/assets/team/${name}-clip.webm"`);
      expect(section).toContain(`import ${name}ClipMp4 from "@/assets/team/${name}-clip.mp4"`);
      const webm = readFileSync(new URL(`../assets/team/${name}-clip.webm`, import.meta.url));
      const mp4 = readFileSync(new URL(`../assets/team/${name}-clip.mp4`, import.meta.url));
      // Real containers, not renamed stills: WebM opens with the EBML
      // magic, MP4 carries 'ftyp' at bytes 4-8.
      expect([...webm.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
      expect(mp4.subarray(4, 8).toString("latin1")).toBe("ftyp");
      // A spoken introduction, not a GIF-length loop: every clip is
      // comfortably over ten seconds of media. (WebM/MP4 durations are
      // verified at production time; the byte floor keeps a stub out.)
      expect(webm.length).toBeGreaterThan(200_000);
      expect(mp4.length).toBeGreaterThan(200_000);
    }
    // The honesty label ships in the section copy, and the lightbox
    // Talk button reuses the same per-person handler as the card's.
    expect(section).toContain("Pre-recorded example");
    expect(section).toContain('role="dialog"');
  });

  it("captured loops: whatever has landed in src/assets/team is an animated asset, not a still renamed", () => {
    // State pin: at ship time the capture may not have landed yet (the
    // component falls back to the catalogue stills). When a loop file IS
    // present it must be a real WebP (RIFF/WEBP header) or GIF.
    for (const name of ["sara-loop.webp", "alex-loop.webp"]) {
      const file = new URL(`../assets/team/${name}`, import.meta.url);
      if (!existsSync(file)) continue;
      const head = readFileSync(file).subarray(0, 12).toString("latin1");
      const isWebp = head.startsWith("RIFF") && head.slice(8, 12) === "WEBP";
      const isGif = head.startsWith("GIF8");
      expect(isWebp || isGif).toBe(true);
    }
  });
});
