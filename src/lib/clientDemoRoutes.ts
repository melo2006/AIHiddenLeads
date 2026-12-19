/**
 * Client demo routes (2026-12-02): clean, query-free URLs of the form
 * /clients/<slug> that open the full /demo-site experience bound to one
 * stored lead — built for showing a prospect their own dedicated demo
 * (first built for Pro Car Auto Body Shop, Ron's first customer
 * prospect, ahead of the meeting with the owner and his web designer).
 *
 * This is NOT the homepage examples system: nothing here is pinned,
 * listed or linked from the homepage gallery. A slug only resolves
 * inside DemoSite, which substitutes the mapped leadId + website URL
 * for the query params the demo normally rides in on. An unknown slug
 * never reaches DemoSite (the route wrapper sends it home).
 */
/** Which bottom corner Aspen's frame seats in on a client demo. The
 * default is bottom-right (where she sits on the regular /demo); a
 * route overrides it when the prospect's own site already carries a
 * bottom-right widget of its own (a WhatsApp/chat button) that must
 * stay visible and clickable — never covered by Aspen. */
export type ClientDemoPosition = "bottom-left" | "bottom-right";

export const DEFAULT_CLIENT_DEMO_POSITION: ClientDemoPosition = "bottom-right";

export interface ClientDemoRoute {
  leadId: string;
  websiteUrl: string;
  businessName: string;
  /** Aspen's seat on this route; omit for the default (bottom-right). */
  position?: ClientDemoPosition;
  /**
   * Same-origin URL of a captured HTML mirror of the prospect's
   * homepage (real markup + stylesheets served from our own static
   * hosting under /mirrors/), rendered in place of the screenshot /
   * live-view fallback chain. Set only for a route whose site both
   * blocks live embedding AND bot-walls our capture browsers, so the
   * stored screenshot is the only surface the standard chain can
   * offer — a flat picture whose menus are dead pixels and which
   * shrinks as one image. The mirror keeps the demo honest (real
   * text, responsive layout, menu links that open the live site)
   * without pretending to be the site's live backend. Omit for the
   * standard presentation every other route uses.
   */
  mirrorUrl?: string;
}

export const CLIENT_DEMO_ROUTES: Record<string, ClientDemoRoute> = {
  "emd-serono": {
    // EMD Serono patient-support navigator demo (built 2026-12-10 for
    // Ron's EMD Serono interview prep): lead created via the public
    // create_demo_lead RPC and enriched by a scan-website run over
    // emdserono.com, the same build path as the pinned examples.
    leadId: "8e5c4aff-3c98-4a15-bbe8-b6e3fc445c48",
    websiteUrl: "https://www.emdserono.com/us-en",
    businessName: "EMD Serono",
    // emdserono.com is Akamai-walled: it refuses iframe embedding and
    // blocks our datacenter capture browsers, so the standard chain
    // could only ever show the flat full-page screenshot (Ron's live
    // test, 2026-12-11: "this is just a static picture"). The demo
    // backdrop is a captured HTML mirror instead — real markup served
    // from public/mirrors/emd-serono/ (assets captured from the
    // Wayback Machine's 2026-11-12 snapshot). The mirror covers the
    // homepage plus the four top-nav landing pages (Company,
    // Expertise, Research, Patients & Caregivers): links between
    // mirrored pages stay inside the mirror, so the iframe navigates
    // in place and Sara's widget overlay — mounted in this parent
    // page, keyed on the demo's homepage URL, never on the iframe's
    // location — stays alive across the navigation. Links to pages
    // the mirror does not carry open the live site in a new tab.
    // Every mirrored page carries the platform's standard demo banner
    // at its top (in-flow — the same Simulation preview bar the
    // regular /demo flow shows, reproduced in the mirror markup).
    mirrorUrl: "/mirrors/emd-serono/index.html",
  },
  "meridian-flow-systems": {
    // Meridian Flow Systems manufacturer demo (built 2026-12-11 for
    // Ron's EMD Serono interview): a FICTIONAL manufacturer, so there
    // is no real site to capture — the backdrop is a purpose-built
    // demonstration page served from public/mirrors/meridian-flow-
    // systems/ (same mirror mechanics as EMD: same-origin static
    // page in the backdrop iframe, standard demo banner on top).
    // Aspen fronts it (the lead carries no demo agent, so the
    // installed composition keeps the default Aspen identity), and
    // her sessions are stamped salesforceDemo server-side: her part
    // and case answers come from LIVE lookups into the Salesforce
    // Developer Edition org seeded with Meridian's catalog and
    // cases, and she can open a real case there (see
    // _shared/salesforce.ts).
    leadId: "7b1da97b-afb0-4ebe-b919-353cdac9280d",
    websiteUrl: "https://www.meridianflowsystems.com/",
    businessName: "Meridian Flow Systems",
    mirrorUrl: "/mirrors/meridian-flow-systems/index.html",
  },
  "palmetto-premium-cigars": {
    // Palmetto Premium Cigars demo (built 2026-12-16 for Ron's
    // Tabacalera interview): a FICTIONAL cigar importer/distributor,
    // so — like Meridian — the backdrop is a purpose-built
    // demonstration page served from public/mirrors/
    // palmetto-premium-cigars/ (with the standard demo banner on
    // top). Frank fronts it (the lead's own demo agent), and his
    // sessions are stamped salesforceDemo + salesforceDemoProfile
    // 'palmetto' server-side: his stock, tier-price, account and
    // case answers come from LIVE lookups into the same Salesforce
    // Developer Edition org, seeded with Palmetto's catalog and
    // trade accounts, and he can open a real case there under
    // Sunrise Cigar Co. (see _shared/salesforce.ts).
    // 2026-12-18 (Ron's direction): this route IS the Palmetto
    // page — client demos live under /clients/, never at the root.
    // The old root URL /palmetto/ redirects here (VPS nginx 301 +
    // a static redirect page in public/palmetto/), and the route's
    // websiteUrl is this page's own canonical URL. (The lead's
    // stored website field was aligned to this canonical URL on
    // 2026-12-19 — while it still spelled the old /palmetto/ URL,
    // the merged record flipped the demo's on-screen URL and
    // DemoSite's fresh-lead-data wait held the building screen
    // forever. Sessions bind by leadId either way.)
    leadId: "b5eac09c-d7c6-48cf-8dbd-c643c63c01bb",
    websiteUrl: "https://aihiddenleads.com/clients/palmetto-premium-cigars",
    businessName: "Palmetto Premium Cigars",
    mirrorUrl: "/mirrors/palmetto-premium-cigars/index.html",
  },
  "pro-car-auto-body-shop": {
    leadId: "488bae46-10ef-48db-85b0-60fa0dd80449",
    websiteUrl: "https://procarautobodyshop.com/",
    businessName: "Pro Car Auto Body Shop",
    // Pro Car's own site carries a WhatsApp button at bottom-right;
    // Aspen seats bottom-left so it stays visible and clickable.
    position: "bottom-left",
  },
};

export function clientDemoForSlug(
  slug: string | undefined | null,
): ClientDemoRoute | undefined {
  if (!slug) return undefined;
  return CLIENT_DEMO_ROUTES[slug];
}

/** The seat a client demo route resolves to — the route's own
 * position when set, otherwise the default (bottom-right). Also the
 * answer for the regular /demo (no client route): bottom-right. */
export function clientDemoPosition(
  route: ClientDemoRoute | undefined | null,
): ClientDemoPosition {
  return route?.position ?? DEFAULT_CLIENT_DEMO_POSITION;
}

/** The captured-HTML mirror a client demo route renders as its
 * backdrop, when the route carries one. Undefined for every route
 * on the standard screenshot / live-view chain — and for no route
 * at all (the regular /demo). */
export function clientDemoMirrorUrl(
  route: ClientDemoRoute | undefined | null,
): string | undefined {
  return route?.mirrorUrl;
}
