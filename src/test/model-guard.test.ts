// @vitest-environment node
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Model guard (cost discipline, 2026-12-12): no Gemini flagship id may
 * appear in a default/config/call position anywhere in src/, supabase/
 * or telephony-server/. Text/reasoning defaults route through
 * supabase/functions/_shared/text-models.ts (TEXT_MODEL), TTS defaults
 * through TTS_MODEL there, and Live voice through
 * supabase/functions/_shared/live-models.ts. This test fails the suite
 * if a flagship id is reintroduced outside tests and docs.
 */
const FLAGSHIP = [
  "gemini-4-hydrogen",
  "gemini-4-carbon",
  "gemini-4-neon",
  "gemini-4-argon",
  "gemini-3.1-pro",
  "gemini-3.8-flash-tts",
  "gemini-3.1-flash-tts-preview",
  "gemini-3-flash-preview",
];

const ROOTS = ["src", "supabase", "telephony-server"];
const SKIP = /(^|\/)(test|tests|__tests__)(\/|\.|$)|\.test\.[tj]sx?$|\.md$/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(name) && !SKIP.test(p)) out.push(p);
  }
  return out;
}

describe("model guard", () => {
  it("bans flagship and retired ids from default/config/call positions", () => {
    const offenders: string[] = [];
    for (const root of ROOTS) {
      for (const file of walk(root)) {
        const text = readFileSync(file, "utf8");
        for (const id of FLAGSHIP) {
          if (text.includes(id)) offenders.push(`${file}: ${id}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("keeps the central defaults on Lite models", () => {
    const cfg = readFileSync("supabase/functions/_shared/text-models.ts", "utf8");
    expect(cfg).toContain("TEXT_MODEL = 'gemini-3.1-flash-lite'");
    expect(cfg).toContain("TEXT_MODEL_CEILING = 'gemini-3.5-flash-lite'");
    expect(cfg).toContain("TTS_MODEL = 'gemini-3.8-flash-lite-tts'");
    const live = readFileSync("supabase/functions/_shared/live-models.ts", "utf8");
    expect(live).toContain("DEFAULT_LIVE_MODEL = 'gemini-3.8-live'");
  });
});
