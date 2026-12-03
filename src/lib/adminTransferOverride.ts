/**
 * ADMIN LIVE-TRANSFER OVERRIDE (2026-12-03 — Ron's direction): the
 * payload the demo pages' admin-only panel sends at session mint.
 * The panel is rendered ONLY for platform admins (DemoSite checks
 * voice_platform_roles), and gemini-session re-verifies the role
 * server-side from the request's bearer token before honoring any
 * of this — this helper is pure input hygiene, never authorization.
 */

export interface TransferOverride {
  phone: string;
  name?: string;
}

/**
 * Build the mint payload from the panel's raw fields, or undefined
 * when there is nothing to send:
 * - a field with no digits at all (empty, whitespace, punctuation
 *   only) → undefined: the session mints exactly as before;
 * - exactly 10 digits (a US number typed bare or punctuated, e.g.
 *   "(954) 770-6622") → "+1" prefix;
 * - exactly 11 digits with a leading 1 → "+" prefix;
 * - anything else (an international number typed with its "+", a
 *   short local number) → the trimmed text as typed; the server's
 *   E.164 validation is the final word on whether it can be used.
 * The name rides along only when non-empty after trimming.
 */
export function buildTransferOverride(phone: string, name?: string): TransferOverride | undefined {
  const raw = String(phone ?? "");
  const digits = raw.replace(/\D/g, "");
  if (!digits) return undefined;
  let normalized: string;
  if (digits.length === 10) normalized = `+1${digits}`;
  else if (digits.length === 11 && digits.startsWith("1")) normalized = `+${digits}`;
  else normalized = raw.trim();
  const trimmedName = String(name ?? "").trim();
  return trimmedName ? { phone: normalized, name: trimmedName } : { phone: normalized };
}
