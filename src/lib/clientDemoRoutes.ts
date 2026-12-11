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
