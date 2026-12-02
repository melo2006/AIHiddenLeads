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
export interface ClientDemoRoute {
  leadId: string;
  websiteUrl: string;
  businessName: string;
}

export const CLIENT_DEMO_ROUTES: Record<string, ClientDemoRoute> = {
  "pro-car-auto-body-shop": {
    leadId: "488bae46-10ef-48db-85b0-60fa0dd80449",
    websiteUrl: "https://procarautobodyshop.com/",
    businessName: "Pro Car Auto Body Shop",
  },
};

export function clientDemoForSlug(
  slug: string | undefined | null,
): ClientDemoRoute | undefined {
  if (!slug) return undefined;
  return CLIENT_DEMO_ROUTES[slug];
}
