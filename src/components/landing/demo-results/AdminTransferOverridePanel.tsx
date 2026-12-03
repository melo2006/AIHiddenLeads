import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildTransferOverride, type TransferOverride } from "@/lib/adminTransferOverride";

/**
 * ADMIN — LIVE TRANSFER (2026-12-03, Ron's direction): the demo
 * pages' admin-only override panel. DemoSite renders it ONLY when
 * the signed-in user's voice_platform_roles row says 'admin' —
 * visitors and clients never see it — and gemini-session
 * re-verifies that role server-side from the request's bearer
 * token before honoring the payload, so this panel is a
 * convenience, never the gate. Ron's presenting flow: ask the
 * prospect for their number, type it here, and this session's
 * Talk-to-manager handoff rings THAT phone — "the demo as if you
 * were the owner". The number is read at session mint: it applies
 * when the conversation starts, and a change typed mid-conversation
 * takes effect on the next connect.
 */
export default function AdminTransferOverridePanel({
  onOverrideChange,
}: {
  onOverrideChange: (override: TransferOverride | undefined) => void;
}) {
  // Prefilled with Ron's own mobile: untouched, the panel restates
  // the presenter default the demo used before this feature.
  const [phone, setPhone] = useState("+19547706622");
  const [name, setName] = useState("");

  useEffect(() => {
    onOverrideChange(buildTransferOverride(phone, name));
  }, [phone, name, onOverrideChange]);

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
      <p className="mt-2 text-[11px] leading-snug text-amber-800">
        Applies when the conversation starts — changes take effect on the next connect.
      </p>
    </section>
  );
}
