import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildTransferOverride, type TransferOverride } from "@/lib/adminTransferOverride";

/**
 * ADMIN — LIVE TRANSFER (2026-12-03, Ron's direction; UX rework
 * same day after his live phone test): the demo pages' admin-only
 * override panel. DemoSite renders the invoke pill ONLY when the
 * signed-in user's voice_platform_roles row says 'admin' — visitors
 * and clients never see any of this — and this panel only mounts
 * when Ron taps that pill; it is NOT on screen at page load.
 * gemini-session re-verifies the role server-side from the
 * request's bearer token before honoring the payload, so this panel
 * is a convenience, never the gate. Ron's presenting flow: ask the
 * prospect for their number, type it here, tap "Apply & restart" —
 * the fresh conversation's Talk-to-manager handoff rings THAT phone
 * — "the demo as if you were the owner". Edits are LOCAL until
 * Apply: the number is read at session mint, so Apply commits the
 * value AND restarts Aspen so the very next conversation starts on
 * it; Cancel closes the panel and changes nothing.
 */
export default function AdminTransferOverridePanel({
  appliedOverride,
  onApply,
  onCancel,
}: {
  appliedOverride?: TransferOverride;
  onApply: (override: TransferOverride | undefined) => void;
  onCancel: () => void;
}) {
  // Local edit state, seeded from the currently applied override —
  // or, before the first Apply, Ron's own mobile: the presenter
  // default the demo used before this feature.
  const [phone, setPhone] = useState(appliedOverride?.phone ?? "+19547706622");
  const [name, setName] = useState(appliedOverride?.name ?? "");

  return (
    <section
      aria-label="Admin live transfer override"
      className="pointer-events-auto w-full max-w-sm rounded-2xl border-2 border-amber-400 bg-amber-50/95 p-3 shadow-lg backdrop-blur"
    >
      <div className="flex items-center gap-1.5 text-amber-900">
        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
        <h2 className="text-sm font-bold tracking-tight">Admin — live transfer</h2>
      </div>
      <div className="mt-2 grid gap-2">
        <div className="grid gap-1">
          <Label htmlFor="admin-transfer-phone" className="text-xs font-semibold text-amber-900">
            Transfer rings this number
          </Label>
          <Input
            id="admin-transfer-phone"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 (___) ___-____"
            className="h-9 border-amber-300 bg-white text-sm text-foreground"
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="admin-transfer-name" className="text-xs font-semibold text-amber-900">
            Name (optional)
          </Label>
          <Input
            id="admin-transfer-name"
            type="text"
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Blank = “a member of our team”"
            className="h-9 border-amber-300 bg-white text-sm text-foreground"
          />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onApply(buildTransferOverride(phone, name))}
          className="inline-flex h-9 items-center justify-center rounded-lg bg-amber-500 px-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-amber-600"
        >
          Apply &amp; restart
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-9 items-center justify-center rounded-lg border border-amber-300 bg-white px-3 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100"
        >
          Cancel
        </button>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-amber-800">
        Applies on the next conversation start — Apply restarts Aspen now.
      </p>
    </section>
  );
}
