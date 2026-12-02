import { Navigate, useParams } from "react-router-dom";
import DemoSite from "./DemoSite";
import { clientDemoForSlug } from "@/lib/clientDemoRoutes";

/**
 * /clients/:clientSlug — a prospect's dedicated demo at a clean URL
 * (no query string). Known slugs render the standard demo experience;
 * DemoSite itself resolves the slug to the bound lead. Unknown slugs
 * go home instead of opening an empty demo.
 */
export default function ClientDemo() {
  const { clientSlug } = useParams<{ clientSlug: string }>();
  if (!clientDemoForSlug(clientSlug)) {
    return <Navigate to="/" replace />;
  }
  return <DemoSite />;
}
