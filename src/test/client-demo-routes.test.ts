import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CLIENT_DEMO_ROUTES,
  DEFAULT_CLIENT_DEMO_POSITION,
  clientDemoForSlug,
  clientDemoMirrorUrl,
  clientDemoPosition,
  type ClientDemoRoute,
} from "@/lib/clientDemoRoutes";

describe("client demo routes", () => {
  it("resolves the Pro Car slug to its stored lead", () => {
    const route = clientDemoForSlug("pro-car-auto-body-shop");
    expect(route).toBeDefined();
    expect(route?.leadId).toBe("488bae46-10ef-48db-85b0-60fa0dd80449");
    expect(route?.websiteUrl).toBe("https://procarautobodyshop.com/");
    expect(route?.businessName).toBe("Pro Car Auto Body Shop");
  });

  it("resolves the Meridian Flow Systems slug to its stored lead and purpose-built page", () => {
    const route = clientDemoForSlug("meridian-flow-systems");
    expect(route).toBeDefined();
    expect(route?.leadId).toBe("7b1da97b-afb0-4ebe-b919-353cdac9280d");
    expect(route?.websiteUrl).toBe("https://www.meridianflowsystems.com/");
    expect(route?.businessName).toBe("Meridian Flow Systems");
    // Fictional manufacturer: no real site to capture, so the
    // backdrop is the purpose-built demonstration page, served
    // through the same same-origin mirror mechanics as EMD's.
    expect(route?.mirrorUrl).toBe("/mirrors/meridian-flow-systems/index.html");
    expect(
      clientDemoMirrorUrl(clientDemoForSlug("meridian-flow-systems")),
    ).toBe("/mirrors/meridian-flow-systems/index.html");
  });

  it("resolves the Palmetto Premium Cigars slug to its stored lead and purpose-built page", () => {
    const route = clientDemoForSlug("palmetto-premium-cigars");
    expect(route).toBeDefined();
    expect(route?.leadId).toBe("b5eac09c-d7c6-48cf-8dbd-c643c63c01bb");
    // 2026-12-18: the route IS the Palmetto page (client demos live
    // under /clients/, never at the root); the old /palmetto/ URL
    // redirects here, so the canonical website URL is this one.
    expect(route?.websiteUrl).toBe(
      "https://aihiddenleads.com/clients/palmetto-premium-cigars",
    );
    expect(route?.businessName).toBe("Palmetto Premium Cigars");
    // Fictional distributor: no real site to capture, so the
    // backdrop is the purpose-built demonstration page, served
    // through the same same-origin mirror mechanics as Meridian's.
    expect(route?.mirrorUrl).toBe("/mirrors/palmetto-premium-cigars/index.html");
    expect(
      clientDemoMirrorUrl(clientDemoForSlug("palmetto-premium-cigars")),
    ).toBe("/mirrors/palmetto-premium-cigars/index.html");
  });

  it("returns undefined for unknown, empty and missing slugs", () => {
    expect(clientDemoForSlug("no-such-client")).toBeUndefined();
    expect(clientDemoForSlug("")).toBeUndefined();
    expect(clientDemoForSlug(undefined)).toBeUndefined();
    expect(clientDemoForSlug(null)).toBeUndefined();
  });

  it("every route carries a lead id and an https website url", () => {
    for (const route of Object.values(CLIENT_DEMO_ROUTES)) {
      expect(route.leadId).toMatch(/^[0-9a-f-]{36}$/);
      expect(route.websiteUrl).toMatch(/^https:\/\//);
      expect(route.businessName.length).toBeGreaterThan(0);
    }
  });

  it("seats Aspen bottom-left on the Pro Car route (their site has a WhatsApp button bottom-right)", () => {
    expect(clientDemoForSlug("pro-car-auto-body-shop")?.position).toBe(
      "bottom-left",
    );
    expect(
      clientDemoPosition(clientDemoForSlug("pro-car-auto-body-shop")),
    ).toBe("bottom-left");
  });

  it("defaults the position to bottom-right when a route does not set one", () => {
    expect(DEFAULT_CLIENT_DEMO_POSITION).toBe("bottom-right");
    const bareRoute: ClientDemoRoute = {
      leadId: "488bae46-10ef-48db-85b0-60fa0dd80449",
      websiteUrl: "https://example.com/",
      businessName: "Example",
    };
    expect(clientDemoPosition(bareRoute)).toBe("bottom-right");
    // No client route at all (the regular /demo) also seats bottom-right.
    expect(clientDemoPosition(undefined)).toBe("bottom-right");
    expect(clientDemoPosition(null)).toBe("bottom-right");
  });

  it("every route's position, when set, is a valid corner", () => {
    for (const route of Object.values(CLIENT_DEMO_ROUTES)) {
      if (route.position !== undefined) {
        expect(["bottom-left", "bottom-right"]).toContain(route.position);
      }
      expect(["bottom-left", "bottom-right"]).toContain(
        clientDemoPosition(route),
      );
    }
  });

  it("carries the captured-HTML mirror on the EMD, Meridian and Palmetto routes — never on Pro Car", () => {
    // EMD Serono's site refuses embedding and walls our capture
    // browsers, so its demo backdrop is the same-origin HTML mirror;
    // Meridian and Palmetto are fictional companies whose backdrops
    // are purpose-built pages on the same mirror mechanics;
    // Pro Car stays on the standard screenshot / live-view chain.
    expect(clientDemoForSlug("emd-serono")?.mirrorUrl).toBe(
      "/mirrors/emd-serono/index.html",
    );
    expect(clientDemoForSlug("pro-car-auto-body-shop")?.mirrorUrl).toBeUndefined();
    expect(
      clientDemoMirrorUrl(clientDemoForSlug("emd-serono")),
    ).toBe("/mirrors/emd-serono/index.html");
    expect(
      clientDemoMirrorUrl(clientDemoForSlug("pro-car-auto-body-shop")),
    ).toBeUndefined();
    expect(clientDemoMirrorUrl(undefined)).toBeUndefined();
    expect(clientDemoMirrorUrl(null)).toBeUndefined();
  });

  it("every route's mirror url, when set, is a same-origin static page", () => {
    for (const route of Object.values(CLIENT_DEMO_ROUTES)) {
      if (route.mirrorUrl !== undefined) {
        expect(route.mirrorUrl).toMatch(/^\/mirrors\/[a-z0-9-]+\/index\.html$/);
      }
    }
  });

  // The EMD mirror is a small site, not one page (2026-12-11): the
  // homepage plus the four top-nav landing pages, cross-linked so the
  // demo iframe navigates between them in place and the assistant
  // overlay (mounted in the parent page) follows the visitor. Every
  // mirrored page carries the standard demo banner. These read
  // the shipped static files — a mirror rebuild that drops a page,
  // the banner, or the internal links fails here.
  describe("EMD Serono mirror files", () => {
    const mirrorDir = resolve(process.cwd(), "public/mirrors/emd-serono");
    const pages = [
      "index.html",
      "company.html",
      "expertise.html",
      "research.html",
      "patients-and-caregivers.html",
    ];
    const readPage = (name: string): string =>
      readFileSync(join(mirrorDir, name), "utf8");

    it("ships the homepage plus the four top-nav landing pages", () => {
      for (const page of pages) {
        expect(existsSync(join(mirrorDir, page))).toBe(true);
        expect(readPage(page).length).toBeGreaterThan(50_000);
      }
    });

    it("carries the standard demo banner on every mirrored page", () => {
      for (const page of pages) {
        const html = readPage(page);
        expect(html).toContain('class="aihl-demo-banner"');
        // The STANDARD demo banner — the same bar the regular /demo
        // flow's DemoSite header shows, in its COMPACT one-line form
        // (Ron's direction, 2026-12-11): Simulation preview + the
        // business's name on one line with the unchanged-site line,
        // the Mock-up pill and the captured-copy note.
        expect(html).toContain("Simulation preview");
        expect(html).toContain("EMD Serono");
        expect(html).toContain("Your real website is not changed.");
        expect(html).toContain("Mock-up — site untouched");
        expect(html).toContain("this demo runs on a captured copy");
        // The banner pushes their fixed header down by its own measured
        // height instead of covering it or being covered. The compact
        // banner is one line at every width (43.8px measured), so a
        // single 44px offset applies — and the old multi-row offsets
        // must be gone.
        expect(html).toContain(".navigation-header{top:44px!important}");
        // STICKY (Ron's direction, later 2026-12-11): like the regular
        // /demo flow's shell bar, the banner must stay visible for the
        // whole scroll — fixed at the top of the iframe viewport with
        // an explicit 44px height (exact stack in every font
        // environment), and a 44px body padding-top replacing the
        // space the in-flow banner used to occupy, so the unscrolled
        // layout is unchanged and nothing is covered.
        expect(html).toContain(".aihl-demo-banner{position:fixed;top:0;left:0;right:0;height:44px;");
        expect(html).toContain("body{padding-top:44px!important}");
        expect(html).not.toContain(".navigation-header{top:111px!important}");
        expect(html).not.toContain("aihl-demo-banner-row2");
      }
    });

    it("keeps top-nav navigation inside the mirror on every page", () => {
      for (const page of pages) {
        const html = readPage(page);
        for (const target of pages) {
          expect(html).toContain(`href="${target}"`);
        }
        // No mirrored destination may still point at the live site
        // (anchor tags only — the provenance comment quotes the
        // original URLs in prose).
        for (const target of pages.slice(1)) {
          expect(html).not.toMatch(
            new RegExp(
              `<a[^>]*href="https://www\\.emdserono\\.com/us-en/${target}"`,
            ),
          );
        }
      }
    });
  });

  // The Palmetto mirror + public page (2026-12-16 rebuild): light
  // redesign, photo-led, wholesale-first, with the scripted chat
  // panel and ALL mirror/local data gone — Frank is the LIVE
  // platform agent launched through this route, never a script in
  // the page. These read the shipped static files.
  // 2026-12-18: the /clients/ route IS the Palmetto page now (the
  // mirror below is its visible site); the old root /palmetto/ page
  // is a redirect stub, so the content assertions apply to the
  // mirror only and the stub is pinned as a redirect.
  describe("Palmetto Premium Cigars pages", () => {
    const mirrorPage = readFileSync(
      resolve(process.cwd(), "public/mirrors/palmetto-premium-cigars/index.html"),
      "utf8",
    );
    const publicPage = readFileSync(
      resolve(process.cwd(), "public/palmetto/index.html"),
      "utf8",
    );

    it("ships the mirror page with the standard demo banner", () => {
      expect(mirrorPage).toContain('class="aihl-demo-banner"');
      expect(mirrorPage).toContain("Simulation preview");
      expect(mirrorPage).toContain("Palmetto Premium Cigars");
      expect(mirrorPage).toContain("Your real website is not changed.");
      expect(mirrorPage).toContain("Mock-up — site untouched");
      expect(mirrorPage).toContain("purpose-built demonstration site");
    });

    it("carries the fictional-demo disclosure and retail prices with tier percentages in prose only", () => {
      for (const page of [mirrorPage]) {
        expect(page).toContain("fictional company");
        expect(page).toContain("25% off");
        expect(page).toContain("40% off");
        // Retail box prices are public and printed…
        expect(page).toContain("$289.00");
        expect(page).toContain("$320.00");
        // …but a fixed TIER price must never be printed: it could
        // disagree with Frank's live Salesforce tool.
        expect(page).not.toContain("$216.75");
        expect(page).not.toContain("$173.40");
        expect(page).not.toContain("$202.30");
        expect(page).not.toContain("$151.20");
      }
    });

    it("shows Frank himself in the Meet Frank section of the page", () => {
      // 2026-12-18 (Ron's live check): the section named Meet Frank
      // showed a lounge photo, so the page named Frank without ever
      // showing him. The section now carries his own portrait.
      expect(mirrorPage).toContain("/palmetto/img/frank-portrait.webp");
      expect(mirrorPage).toContain(
        "Frank, Palmetto Premium Cigars' receptionist",
      );
    });

    it("follows the Meridian demo page system (2026-12-19 rebuild, Ron's order)", () => {
      // Ron: "create this new Palmetto website very similar to the
      // Meridian look, but with our Frank as the avatar." The mirror
      // now runs on the Meridian page system — sticky dark header,
      // photo hero with the stats strip inside it, tagged why
      // panels, catalog grid with a view-all expander, split
      // service section with a "Try it — ask Frank" panel, FAQ
      // accordion and a split company section — with Palmetto's own
      // content throughout.
      expect(mirrorPage).toContain('class="site-header"');
      expect(mirrorPage).toContain('class="hero"');
      expect(mirrorPage).toContain('class="stats"');
      expect(mirrorPage).toContain('id="why"');
      expect(mirrorPage).toContain('id="cigars"');
      expect(mirrorPage).toContain('id="frank"');
      expect(mirrorPage).toContain('id="support"');
      expect(mirrorPage).toContain("Try it — ask Frank");
      expect(mirrorPage).toContain('id="faq"');
      expect(mirrorPage).toContain('id="company"');
      expect(mirrorPage).toContain("View all 6 cigar lines");
    });

    it("keeps the old root /palmetto/ URL as a redirect to the /clients/ page", () => {
      // The static stub is the fallback for the VPS nginx 301: any
      // existing /palmetto/ link must land on the /clients/ page.
      expect(publicPage).toContain(
        'content="0; url=/clients/palmetto-premium-cigars"',
      );
      expect(publicPage).toContain(
        'location.replace("/clients/palmetto-premium-cigars")',
      );
      // …and the stub carries none of the old page's content.
      expect(publicPage).not.toContain("Premium cigars, imported");
    });

    it("has no scripted chat panel, no mirror data and no admin switch", () => {
      for (const page of [mirrorPage, publicPage]) {
        expect(page).not.toContain("palmetto.js");
        expect(page).not.toContain("frankPanel");
        expect(page).not.toContain("adminOverlay");
        expect(page).not.toContain("localStorage");
        expect(page).not.toContain("SF_PROXY_URL");
      }
      // The old public page only points at the platform
      // client-demo route bound to the Palmetto lead, where the
      // LIVE Frank runs.
      expect(publicPage).toContain("/clients/palmetto-premium-cigars");
    });
  });
});
