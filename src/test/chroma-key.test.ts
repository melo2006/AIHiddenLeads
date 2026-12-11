import { describe, expect, it } from "vitest";
import { chromaAlpha, despill, chromaKeyedPixel, HAIR_FILL_ALPHA } from "@/lib/chromaKey";

describe("live face background cut-out", () => {
  it("makes Simli's key-green backdrop fully transparent", () => {
    expect(chromaAlpha(0, 1, 0)).toBe(0);
  });
  it("keeps Aspen's skin, blonde hair and navy suit fully opaque", () => {
    expect(chromaAlpha(0.93, 0.76, 0.66)).toBe(1); // skin
    expect(chromaAlpha(0.86, 0.72, 0.45)).toBe(1); // blonde hair
    expect(chromaAlpha(0.1, 0.12, 0.25)).toBe(1); // navy suit
    expect(chromaAlpha(1, 1, 1)).toBe(1); // white shirt
  });
  it("removes green spill from edges", () => {
    expect(despill(0.5, 0.9, 0.4)).toBe(0.5);
  });
});

import { opaqueBounds, centeringShift, SARA_CHROMA_KEY_PROFILE, MONICA_CHROMA_KEY_PROFILE, DENISE_CHROMA_KEY_PROFILE, DIEGO_CHROMA_KEY_PROFILE, JAMES_CHROMA_KEY_PROFILE, ASPEN_CHROMA_KEY_PROFILE, chromaKeyProfileForPersona, chromaAlphaSpatial } from '@/lib/chromaKey';

describe("Monica's dark hair is subject, not padding (2026-11-22 see-through hair fix)", () => {
  const M = MONICA_CHROMA_KEY_PROFILE;
  const alphaM = (r: number, g: number, b: number) => chromaAlpha(r, g, b, M.low, M.high, M.blackLow, M.blackHigh);
  it("keys her encoded key-green backdrop fully transparent (the asset is not the problem)", () => {
    // Her live backdrop measures (0, 0.847, 0) after encoding — CbCr
    // distance 0.082 from pure green, far below the key band.
    expect(alphaM(0, 0.847, 0)).toBe(0);
  });
  it("keeps her measured dark-hair pixels opaque — they leaked under the shared band", () => {
    // Pixel values sampled from Monica's RAW live frames (2026-11-22),
    // in the hair masses beside her cheeks.
    expect(alphaM(0.020, 0.012, 0.008)).toBe(1); // her median leaked hair pixel
    expect(alphaM(0.016, 0.004, 0.000)).toBeGreaterThan(0.9);
    expect(alphaM(0.027, 0.016, 0.012)).toBe(1);
    // The defect, for the record: the shared padding band ate them.
    expect(chromaAlpha(0.020, 0.012, 0.008)).toBeLessThan(0.3);
    expect(chromaAlpha(0.016, 0.004, 0.000)).toBeLessThan(0.15);
  });
  it("still keys true black fully transparent under her profile (her stream has no padding, but black is black)", () => {
    expect(alphaM(0, 0, 0)).toBe(0);
    expect(alphaM(0.002, 0.002, 0.002)).toBe(0);
    expect(alphaM(0.004, 0.004, 0.004)).toBeLessThan(0.15);
  });
  it("composites her dark hair over a white page as hair, not a bright streak", () => {
    const a = alphaM(0.020, 0.012, 0.008);
    expect(Math.max(0.020 * a + (1 - a), 0.012 * a + (1 - a), 0.008 * a + (1 - a))).toBeLessThan(0.3);
  });
  it("routes the measured personas to their profiles; Frank and Alex keep the shared defaults", () => {
    expect(chromaKeyProfileForPersona('latina')).toBe(MONICA_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona('sara')).toBe(SARA_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona('black-professional-lady')).toBe(DENISE_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona('diego')).toBe(DIEGO_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona('james')).toBe(JAMES_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona('aspen')).toBe(ASPEN_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona('frank')).toBeUndefined();
    expect(chromaKeyProfileForPersona('alex')).toBeUndefined();
    expect(chromaKeyProfileForPersona(undefined)).toBeUndefined();
  });
});

/** Composite one keyed pixel over a white page, exactly as the browser
 *  does with the shader's premultiplied output (despill applied first). */
const overWhite = (r: number, g: number, b: number, low?: number, high?: number) => {
  const a = chromaAlpha(r, g, b, low, high);
  return [r, despill(r, g, b), b].map(c => c * a + (1 - a));
};

describe("dark detail is subject, not padding (2026-11-20 zombie-eyes fix)", () => {
  it("still keys true black padding fully transparent", () => {
    expect(chromaAlpha(0, 0, 0)).toBe(0);
    expect(chromaAlpha(0.01, 0.01, 0.01)).toBe(0); // encoder ringing on black
    expect(chromaAlpha(0.02, 0.02, 0.02)).toBeLessThan(0.3);
  });
  it("keeps pupils, lashes and shadowed dark hair opaque", () => {
    expect(chromaAlpha(0.05, 0.04, 0.035)).toBe(1); // pupil
    expect(chromaAlpha(0.055, 0.045, 0.04)).toBe(1); // shadowed dark hair (Sara, Denise, Monica)
    // Lash line: the old 0.02–0.06 black band left this at ≈0.16 alpha.
    expect(chromaAlpha(0.03, 0.026, 0.022)).toBeGreaterThan(0.7);
  });
  it("composites eye detail over a white page as dark, not washed out", () => {
    for (const px of [[0.05, 0.04, 0.035], [0.03, 0.026, 0.022]] as const) {
      const [r, g, b] = overWhite(px[0], px[1], px[2]);
      expect(Math.max(r, g, b)).toBeLessThan(0.3);
    }
  });
  it("Sara's rebalanced profile restores her hair-edge blends while still suppressing the halo pixel", () => {
    const { low, high } = SARA_CHROMA_KEY_PROFILE;
    // 70% key green / 30% skin — a wispy hair-edge blend.
    expect(chromaAlpha(0.28, 0.93, 0.2, low, high)).toBeGreaterThan(0.2);
    expect(chromaAlpha(0.28, 0.93, 0.2, low, high)).toBeGreaterThan(chromaAlpha(0.28, 0.93, 0.2, 0.16, 0.26));
    // The Nov-13 halo pixel stays ~3x more transparent than under the shared default.
    expect(chromaAlpha(0.2, 0.9, 0.2, low, high)).toBeLessThan(0.15);
    expect(chromaAlpha(0.2, 0.9, 0.2, low, high)).toBeLessThan(chromaAlpha(0.2, 0.9, 0.2));
  });
});
describe('person re-centring', () => {
  it('shifts a right-offset person back to centre', () => {
    const w = 10, h = 2, d = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { d[i * 4 + 1] = 255; d[i * 4 + 3] = 255; }
    for (const x of [6, 7, 8, 9]) for (const y of [0, 1]) { const i = (y * w + x) * 4; d[i] = 200; d[i + 1] = 150; d[i + 2] = 120; }
    const b = opaqueBounds(d, w, h)!;
    expect(b.x0).toBeCloseTo(0.6); expect(centeringShift(b)).toBeCloseTo(-0.3);
  });
});

describe("Monica round 2 — the dark-core fill closes the crushed-black holes (2026-11-22 retest)", () => {
  const M = MONICA_CHROMA_KEY_PROFILE;
  const alphaM = (r: number, g: number, b: number) => chromaAlpha(r, g, b, M.low, M.high, M.blackLow, M.blackHigh);
  // REAL measured pixels: an 11×11 patch from Monica's RAW live frame
  // (Aurelia Perez demo, 2026-11-22) centred on the worst residual
  // hole — the crushed-black core in the hair mass at the top of her
  // head. Values are the frame's actual [R,G,B] triples (0–255).
  const PATCH: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
    [[7, 1, 0], [4, 0, 1], [1, 0, 0], [0, 0, 0], [0, 0, 0], [6, 3, 3], [7, 3, 2], [12, 7, 6], [19, 13, 10], [20, 13, 9], [32, 24, 20]],
    [[6, 0, 0], [2, 0, 0], [2, 1, 2], [0, 0, 0], [1, 0, 0], [3, 1, 1], [7, 3, 2], [11, 6, 4], [15, 9, 7], [20, 13, 9], [29, 21, 16]],
    [[5, 0, 0], [3, 0, 0], [4, 2, 3], [0, 0, 0], [3, 1, 2], [3, 1, 1], [5, 2, 1], [8, 4, 2], [13, 7, 5], [19, 13, 10], [25, 17, 13]],
    [[10, 2, 0], [4, 0, 0], [2, 0, 0], [0, 0, 0], [2, 0, 0], [3, 1, 1], [2, 0, 0], [6, 3, 1], [12, 7, 6], [16, 11, 8], [22, 14, 11]],
    [[10, 2, 0], [4, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, 0], [3, 1, 0], [6, 3, 2], [13, 8, 7], [19, 11, 10]],
    [[9, 1, 0], [5, 0, 0], [1, 0, 0], [0, 0, 0], [0, 0, 0], [2, 1, 1], [0, 0, 0], [1, 0, 0], [4, 2, 2], [10, 6, 6], [18, 12, 11]],
    [[11, 2, 0], [6, 0, 0], [3, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [4, 2, 2], [10, 6, 6], [17, 12, 11]],
    [[13, 3, 0], [6, 0, 0], [3, 1, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [3, 1, 1], [7, 4, 4], [17, 12, 11]],
    [[17, 6, 2], [9, 2, 0], [3, 1, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [3, 1, 1], [7, 4, 4], [15, 9, 9]],
    [[20, 7, 2], [11, 3, 0], [2, 0, 0], [0, 0, 0], [0, 2, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 0, 0], [5, 2, 2], [12, 7, 7]],
    [[23, 9, 3], [14, 5, 1], [4, 1, 0], [2, 3, 0], [0, 0, 0], [0, 2, 1], [0, 0, 0], [0, 0, 0], [3, 1, 1], [7, 4, 4], [10, 6, 5]],
  ];
  const PW = 11, PH = 11;
  const patchData = new Uint8ClampedArray(PW * PH * 4);
  PATCH.forEach((row, y) => row.forEach(([r, g, b], x) => {
    const i = (y * PW + x) * 4;
    patchData[i] = r; patchData[i + 1] = g; patchData[i + 2] = b; patchData[i + 3] = 255;
  }));

  it("Monica's profile carries the fill at radius 2 (Sara gained hers in the 2026-11-22 all-avatar audit); the per-pixel residue is real (40 of 121 patch pixels under 0.5)", () => {
    expect(M.darkFillRadius).toBe(2);
    expect(SARA_CHROMA_KEY_PROFILE.darkFillRadius).toBe(2);
    let under = 0;
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const [r, g, b] = PATCH[y][x];
      if (alphaM(r / 255, g / 255, b / 255) < 0.5) under++;
    }
    expect(under).toBe(40);
  });
  it("the fill closes every hole in the measured patch (0 of 121 under 0.5, min 0.625)", () => {
    let under = 0; let min = 1;
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const a = chromaAlphaSpatial(patchData, PW, PH, x, y, M);
      if (a < 0.5) under++;
      if (a < min) min = a;
    }
    expect(under).toBe(0);
    expect(min).toBeGreaterThan(0.6);
  });
  it("true black still keys fully transparent under the fill — a uniform black field has no subject in ring reach", () => {
    const black = new Uint8ClampedArray(9 * 9 * 4);
    for (let i = 0; i < 9 * 9; i++) black[i * 4 + 3] = 255;
    expect(chromaAlphaSpatial(black, 9, 9, 4, 4, M)).toBe(0);
    // A uniform CRUSHED field (1,0,0) is not rescued either: the fill
    // only lifts pixels with brighter subject inside the ring.
    const crushed = new Uint8ClampedArray(9 * 9 * 4);
    for (let i = 0; i < 9 * 9; i++) { crushed[i * 4] = 1; crushed[i * 4 + 3] = 255; }
    expect(chromaAlphaSpatial(crushed, 9, 9, 4, 4, M)).toBeLessThan(0.15);
  });
  it("her backdrop still keys to 0 under the fill, even surrounded by hair (the chroma factor gates the fill)", () => {
    const d = new Uint8ClampedArray(5 * 5 * 4);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      const i = (y * 5 + x) * 4;
      d[i] = 13; d[i + 1] = 7; d[i + 2] = 5; d[i + 3] = 255; // her measured hair
    }
    const c = (2 * 5 + 2) * 4;
    d[c] = 0; d[c + 1] = 216; d[c + 2] = 0; // her encoded key green (0, 0.847, 0)
    expect(chromaAlphaSpatial(d, 5, 5, 2, 2, M)).toBe(0);
  });
  it("without a fill profile the spatial alpha is exactly the per-pixel alpha (no-profile and James runs untouched by the fill)", () => {
    for (const [x, y] of [[0, 0], [5, 5], [3, 7], [10, 10]] as const) {
      const [r, g, b] = PATCH[y][x];
      expect(chromaAlphaSpatial(patchData, PW, PH, x, y)).toBe(chromaAlpha(r / 255, g / 255, b / 255));
      expect(chromaAlphaSpatial(patchData, PW, PH, x, y, JAMES_CHROMA_KEY_PROFILE))
        .toBe(chromaAlpha(r / 255, g / 255, b / 255, JAMES_CHROMA_KEY_PROFILE.low, JAMES_CHROMA_KEY_PROFILE.high, JAMES_CHROMA_KEY_PROFILE.blackLow, JAMES_CHROMA_KEY_PROFILE.blackHigh));
    }
  });
});

describe("All-avatar audit (2026-11-22) — Denise, Diego and James had the Monica defect; Frank and Aspen did not", () => {
  const D = DENISE_CHROMA_KEY_PROFILE;
  const DG = DIEGO_CHROMA_KEY_PROFILE;
  const J = JAMES_CHROMA_KEY_PROFILE;
  const alphaD = (r: number, g: number, b: number) => chromaAlpha(r, g, b, D.low, D.high, D.blackLow, D.blackHigh);
  const alphaDG = (r: number, g: number, b: number) => chromaAlpha(r, g, b, DG.low, DG.high, DG.blackLow, DG.blackHigh);
  const alphaJ = (r: number, g: number, b: number) => chromaAlpha(r, g, b, J.low, J.high, J.blackLow, J.blackHigh);

  it("keeps Denise's measured dark-hair pixels opaque — they leaked under the shared band", () => {
    // Pixel values sampled from Denise's RAW live frames (Ann
    // Chamberlain demo, 2026-11-22), in the hair masses beside her face.
    expect(alphaD(6 / 255, 6 / 255, 4 / 255)).toBe(1);
    expect(alphaD(5 / 255, 5 / 255, 3 / 255)).toBe(1);
    // The defect, for the record: the shared band ate them.
    expect(chromaAlpha(6 / 255, 6 / 255, 4 / 255)).toBeLessThan(0.5);
    expect(chromaAlpha(5 / 255, 5 / 255, 3 / 255)).toBeLessThan(0.5);
  });
  it("Denise's crushed core is the fill's job: per-pixel it stays dark even under her narrowed band", () => {
    expect(alphaD(1 / 255, 1 / 255, 0)).toBeLessThan(0.15);
    expect(D.darkFillRadius).toBe(8);
  });
  it("keys Denise's encoded key-green backdrop fully transparent and true black too", () => {
    expect(alphaD(0, 0.847, 0)).toBe(0);
    expect(alphaD(0, 0, 0)).toBe(0);
  });
  it("keeps Diego's measured dark-hair pixels opaque — they leaked under the shared band", () => {
    expect(alphaDG(6 / 255, 6 / 255, 6 / 255)).toBe(1);
    expect(alphaDG(5 / 255, 5 / 255, 5 / 255)).toBe(1);
    expect(chromaAlpha(6 / 255, 6 / 255, 6 / 255)).toBeLessThan(0.5);
    expect(chromaAlpha(5 / 255, 5 / 255, 5 / 255)).toBeLessThan(0.5);
    expect(DG.darkFillRadius).toBe(2);
    expect(alphaDG(0, 0.847, 0)).toBe(0);
  });
  it("keeps James's measured hairline pixels opaque with the narrowed band alone — no fill, none was proven", () => {
    expect(alphaJ(6 / 255, 6 / 255, 4 / 255)).toBe(1);
    expect(alphaJ(6 / 255, 6 / 255, 5 / 255)).toBe(1);
    expect(chromaAlpha(6 / 255, 6 / 255, 4 / 255)).toBeLessThan(0.5);
    expect('darkFillRadius' in J).toBe(false);
    expect(alphaJ(0, 0.847, 0)).toBe(0);
  });
  it("Sara audit addendum: her bun/hairline pixels leaked on the shared black band her profile never overrode — now opaque, chroma band untouched", () => {
    const S = SARA_CHROMA_KEY_PROFILE;
    const alphaS = (r: number, g: number, b: number) => chromaAlpha(r, g, b, S.low, S.high, S.blackLow, S.blackHigh);
    // Pixel values sampled from Sara's RAW live doorway-segment
    // frames (Cool Air USA demo, 2026-11-22): her bun and hairline.
    expect(alphaS(6 / 255, 5 / 255, 0)).toBe(1);
    expect(alphaS(5 / 255, 3 / 255, 0)).toBe(1);
    expect(alphaS(6 / 255, 4 / 255, 2 / 255)).toBe(1);
    // Under her pre-audit profile (shared black band) they leaked.
    expect(chromaAlpha(6 / 255, 5 / 255, 0, S.low, S.high)).toBeLessThan(0.5);
    // Her chroma band — the halo erosion — is exactly as rebalanced in 2026-11-20.
    expect(S.low).toBe(0.14);
    expect(S.high).toBe(0.24);
    expect(alphaS(0, 0.847, 0)).toBe(0);
  });

  // REAL measured pixels: a 21×21 patch from Denise's RAW live frame
  // (Ann Chamberlain demo, 2026-11-22) centred on a crushed-black
  // hole inside the hair mass beside her face (frame pixel 500,455).
  // The whole patch is subject; per-pixel her narrowed band still
  // leaves 326 of its 441 pixels under alpha 0.5.
  const DPATCH: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [3, 3, 3], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [5, 5, 5], [5, 5, 5]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [3, 3, 3], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [5, 5, 5], [5, 5, 5]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [3, 3, 3], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [3, 3, 3], [2, 2, 2], [2, 2, 2]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [2, 1, 1], [2, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[2, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [2, 1, 1], [2, 1, 1], [2, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [0, 0, 0], [1, 1, 1], [0, 0, 0], [1, 0, 0], [3, 1, 1], [2, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [1, 1, 1], [0, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [2, 2, 2], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[0, 0, 0], [1, 1, 1], [0, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, 0], [2, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [1, 1, 1], [1, 1, 1], [2, 2, 2], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
    [[2, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, 0], [2, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [1, 1, 1], [1, 1, 1], [2, 2, 2], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
    [[0, 0, 0], [1, 1, 1], [0, 0, 0], [0, 0, 0], [1, 0, 0], [0, 0, 0], [1, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [2, 1, 1], [2, 1, 1], [3, 2, 2], [3, 2, 2], [3, 2, 2], [3, 2, 2], [3, 2, 2], [1, 0, 0], [1, 0, 0], [1, 0, 0]],
    [[1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0], [2, 0, 0], [1, 0, 0], [1, 0, 0], [3, 1, 0], [1, 0, 0], [1, 0, 0], [3, 1, 0], [4, 2, 1], [4, 2, 1], [4, 2, 1], [6, 4, 3], [7, 4, 3], [7, 4, 3], [7, 4, 3], [5, 2, 1], [5, 2, 1]],
    [[2, 2, 2], [0, 0, 0], [0, 0, 0], [2, 1, 1], [2, 1, 1], [3, 1, 1], [3, 1, 1], [3, 1, 1], [3, 1, 0], [3, 1, 0], [3, 1, 0], [4, 2, 1], [4, 2, 1], [4, 2, 1], [4, 2, 1], [7, 4, 3], [9, 5, 4], [9, 5, 4], [11, 7, 7], [10, 6, 5], [9, 5, 4]],
  ];
  const DW = 21, DH = 21;
  const dData = new Uint8ClampedArray(DW * DH * 4);
  DPATCH.forEach((row, y) => row.forEach(([r, g, b], x) => {
    const i = (y * DW + x) * 4;
    dData[i] = r; dData[i + 1] = g; dData[i + 2] = b; dData[i + 3] = 255;
  }));

  it("Denise's radius-8 fill closes every hole in the measured patch (326 of 441 under 0.5 per-pixel → 0, min 0.625)", () => {
    let underPix = 0, underSpatial = 0, minSpatial = 1;
    for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) {
      const [r, g, b] = DPATCH[y][x];
      if (alphaD(r / 255, g / 255, b / 255) < 0.5) underPix++;
      const a = chromaAlphaSpatial(dData, DW, DH, x, y, D);
      if (a < 0.5) underSpatial++;
      if (a < minSpatial) minSpatial = a;
    }
    expect(underPix).toBe(326);
    expect(underSpatial).toBe(0);
    expect(minSpatial).toBeGreaterThan(0.6);
  });
  it("Denise's fill does not lift true black or a uniform crushed field, and her backdrop still keys to 0 inside hair", () => {
    const black = new Uint8ClampedArray(21 * 21 * 4);
    for (let i = 0; i < 21 * 21; i++) black[i * 4 + 3] = 255;
    expect(chromaAlphaSpatial(black, 21, 21, 10, 10, D)).toBe(0);
    const crushed = new Uint8ClampedArray(21 * 21 * 4);
    for (let i = 0; i < 21 * 21; i++) { crushed[i * 4] = 1; crushed[i * 4 + 3] = 255; }
    expect(chromaAlphaSpatial(crushed, 21, 21, 10, 10, D)).toBeLessThan(0.15);
    const d = new Uint8ClampedArray(21 * 21 * 4);
    for (let i = 0; i < 21 * 21; i++) { d[i * 4] = 6; d[i * 4 + 1] = 6; d[i * 4 + 2] = 4; d[i * 4 + 3] = 255; }
    const c = (10 * 21 + 10) * 4;
    d[c] = 0; d[c + 1] = 216; d[c + 2] = 0; // encoded key green (0, 0.847, 0)
    expect(chromaAlphaSpatial(d, 21, 21, 10, 10, D)).toBe(0);
  });
});

describe("Aspen's live edge on light pages (2026-12-11 — Ron's homepage screenshots: dark rim + sparkle strip at the jaw/neck)", () => {
  const A = ASPEN_CHROMA_KEY_PROFILE;
  const alphaA = (r: number, g: number, b: number) => chromaAlpha(r, g, b, A.low, A.high, A.blackLow, A.blackHigh);
  // Her encoded backdrop and blonde, as measured on the roster's
  // streams (backdrop uniformly (0, 0.847, 0) after encoding; her
  // hair interior sampled from her own frame grab).
  const GREEN: readonly [number, number, number] = [0, 0.847, 0];
  const HAIR: readonly [number, number, number] = [0.85, 0.70, 0.45];
  const blend = (f: number): [number, number, number] =>
    HAIR.map((v, i) => (1 - f) * v + f * GREEN[i]) as [number, number, number];
  // The homepage's light background in Ron's screenshots.
  const PAGE: readonly [number, number, number] = [248 / 255, 250 / 255, 252 / 255];
  const overPage = (px: readonly [number, number, number], a: number) =>
    [px[0], despill(px[0], px[1], px[2]), px[2]].map((c, i) => c * a + (1 - a) * PAGE[i]);

  it("carries the raised chroma band, the narrowed black band and the radius-2 fill", () => {
    expect(A.low).toBe(0.16);
    expect(A.high).toBe(0.30);
    expect(A.blackLow).toBe(0.002);
    expect(A.blackHigh).toBe(0.012);
    expect(A.darkFillRadius).toBe(2);
    expect(A.hairFillRadius).toBe(2);
  });
  it("keys her encoded backdrop and true black fully transparent", () => {
    expect(alphaA(0, 0.847, 0)).toBe(0);
    expect(alphaA(0, 0, 0)).toBe(0);
    expect(alphaA(0.002, 0.002, 0.002)).toBe(0);
    expect(alphaA(0.004, 0.004, 0.004)).toBeLessThan(0.15);
  });
  it("keeps her whole palette fully opaque — skin, blonde, hair shadow, jaw shadow, navy, white", () => {
    expect(alphaA(0.93, 0.76, 0.66)).toBe(1); // skin
    expect(alphaA(0.85, 0.70, 0.45)).toBe(1); // blonde interior
    expect(alphaA(0.45, 0.36, 0.22)).toBe(1); // dark hair shadow
    expect(alphaA(0.72, 0.52, 0.40)).toBe(1); // jaw shadow on skin
    expect(alphaA(57 / 255, 25 / 255, 6 / 255)).toBe(1); // deepest neck shadow sampled in her frame grab
    expect(alphaA(0.1, 0.12, 0.25)).toBe(1); // navy blazer
    expect(alphaA(1, 1, 1)).toBe(1); // white shirt
  });
  it("fades the hair-edge blend rows that printed as the dark rim under the shared band", () => {
    // Ron's rim pixels sample as (127,127,76), (81,81,62), (78,78,76)
    // over the page — R=G, the despill fingerprint of blonde×green
    // blends at 60–75% green keying ~opaque under the shared band.
    for (const f of [0.65, 0.7]) {
      expect(chromaAlpha(...blend(f))).toBeGreaterThan(0.99);
    }
    expect(chromaAlpha(...blend(0.75))).toBeGreaterThan(0.8);
    expect(alphaA(...blend(0.65))).toBeLessThan(0.7);
    expect(alphaA(...blend(0.7))).toBeLessThan(0.5);
    expect(alphaA(...blend(0.75))).toBeLessThan(0.25);
    // The 50% row stays ~opaque — in a hair tone, as the silhouette's edge.
    expect(alphaA(...blend(0.5))).toBeGreaterThan(0.99);
  });
  it("composites the worst rim row over the light page as a soft edge, not a dark line", () => {
    const px = blend(0.7);
    const before = overPage(px, chromaAlpha(...px));
    const after = overPage(px, alphaA(...px));
    expect(Math.max(...before)).toBeLessThan(0.3); // the dark line Ron circled
    expect(Math.max(...after)).toBeGreaterThan(0.65); // washed toward the page
  });
  it("keeps the neck-shadow sliver class opaque — it semi-keyed on the shared black band", () => {
    // The audit's Aspen leak class (2026-11-22): strand/shadow cores
    // at max-channel 3–7/255 in the strip where her hair falls
    // behind the jaw/neck, sparkling against the encoder's bright
    // ringing pixels beside them.
    for (const px of [[6, 5, 2], [4, 3, 1], [7, 6, 3]] as const) {
      expect(chromaAlpha(px[0] / 255, px[1] / 255, px[2] / 255)).toBeLessThan(0.65);
      expect(alphaA(px[0] / 255, px[1] / 255, px[2] / 255)).toBe(1);
    }
  });
  it("the fill closes a crushed core inside her hair, and the chroma factor still gates it", () => {
    const W = 5, H = 5;
    const d = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) { d[i * 4] = 30; d[i * 4 + 1] = 18; d[i * 4 + 2] = 10; d[i * 4 + 3] = 255; }
    const c = (2 * W + 2) * 4;
    d[c] = 1; d[c + 1] = 0; d[c + 2] = 0; // encoder-crushed core
    expect(alphaA(1 / 255, 0, 0)).toBeLessThan(0.15); // per-pixel residue is real
    expect(chromaAlphaSpatial(d, W, H, 2, 2, A)).toBe(1); // the ring rescues it
    d[c] = 0; d[c + 1] = 216; d[c + 2] = 0; // encoded key green inside subject
    expect(chromaAlphaSpatial(d, W, H, 2, 2, A)).toBe(0); // still keys out
    const crushed = new Uint8ClampedArray(9 * 9 * 4);
    for (let i = 0; i < 9 * 9; i++) { crushed[i * 4] = 1; crushed[i * 4 + 3] = 255; }
    expect(chromaAlphaSpatial(crushed, 9, 9, 4, 4, A)).toBeLessThan(0.15); // no floor lift
  });
});

describe("Aspen round 2 — the hair fill closes strand gaps in hair colour (2026-12-11 Meridian retest)", () => {
  const A = ASPEN_CHROMA_KEY_PROFILE;
  const NOFILL = { ...A, hairFillRadius: undefined } as const;
  // Her measured colours (0–255): blonde interior and the encoded key green.
  const HAIR: readonly [number, number, number] = [217, 179, 115];
  const SKIN: readonly [number, number, number] = [237, 194, 168];
  const NAVY: readonly [number, number, number] = [26, 31, 64];
  const GREEN: readonly [number, number, number] = [0, 216, 0];
  const blend = (fg: readonly [number, number, number], f: number): [number, number, number] =>
    fg.map((v, i) => Math.round((1 - f) * v + f * GREEN[i])) as [number, number, number];
  const patch = (fill: readonly [number, number, number], centre: readonly [number, number, number], size = 9) => {
    const d = new Uint8ClampedArray(size * size * 4);
    for (let i = 0; i < size * size; i++) { d[i * 4] = fill[0]; d[i * 4 + 1] = fill[1]; d[i * 4 + 2] = fill[2]; d[i * 4 + 3] = 255; }
    const c = ((size >> 1) * size + (size >> 1)) * 4;
    d[c] = centre[0]; d[c + 1] = centre[1]; d[c + 2] = centre[2];
    return { d, mid: size >> 1, size };
  };
  const PAGE: readonly [number, number, number] = [248 / 255, 250 / 255, 252 / 255];
  const overPage = (px: { r: number; g: number; b: number; a: number }) =>
    [px.r, px.g, px.b].map((c, i) => c * px.a + (1 - px.a) * PAGE[i]);

  it("a 65%-green strand pixel inside her hair mass reads as an olive dot before, and as blonde after", () => {
    const { d, mid, size } = patch(HAIR, blend(HAIR, 0.65));
    const before = chromaKeyedPixel(d, size, size, mid, mid, NOFILL);
    // The defect, for the record: mid alpha, and despill leaves R=G —
    // the olive fingerprint Ron called "green dots".
    expect(before.a).toBeGreaterThan(0.4);
    expect(before.a).toBeLessThan(0.8);
    expect(Math.abs(before.r - before.g)).toBeLessThan(0.02);
    const after = chromaKeyedPixel(d, size, size, mid, mid, A);
    expect(after.a).toBeGreaterThanOrEqual(HAIR_FILL_ALPHA - 0.01);
    // Recoloured from the surrounding hair: within 0.10 of her blonde per channel.
    expect(Math.abs(after.r - HAIR[0] / 255)).toBeLessThan(0.1);
    expect(Math.abs(after.g - HAIR[1] / 255)).toBeLessThan(0.1);
    expect(Math.abs(after.b - HAIR[2] / 255)).toBeLessThan(0.1);
    // Over the light page the after pixel is far closer to hair than to page.
    const comp = overPage(after);
    const dHair = Math.abs(comp[0] - HAIR[0] / 255) + Math.abs(comp[1] - HAIR[1] / 255) + Math.abs(comp[2] - HAIR[2] / 255);
    const dPage = Math.abs(comp[0] - PAGE[0]) + Math.abs(comp[1] - PAGE[1]) + Math.abs(comp[2] - PAGE[2]);
    expect(dHair).toBeLessThan(dPage);
  });
  it("an 80%-green strand pixel inside her hair mass is a page-coloured speck before, and blonde after", () => {
    const { d, mid, size } = patch(HAIR, blend(HAIR, 0.8));
    const before = chromaKeyedPixel(d, size, size, mid, mid, NOFILL);
    expect(before.a).toBeLessThan(0.1); // the white speck: page shows through the silhouette
    const after = chromaKeyedPixel(d, size, size, mid, mid, A);
    expect(after.a).toBeGreaterThanOrEqual(HAIR_FILL_ALPHA - 0.01);
    expect(Math.abs(after.r - HAIR[0] / 255)).toBeLessThan(0.1);
  });
  it("a pure-green gap centre inside her hair still keys fully transparent — real gaps stay open", () => {
    const { d, mid, size } = patch(HAIR, GREEN);
    expect(chromaKeyedPixel(d, size, size, mid, mid, A).a).toBe(0);
  });
  it("a silhouette-edge blend pixel keeps its alpha EXACTLY and is only recoloured toward the hair beside it", () => {
    // Straight vertical boundary: hair columns 0..4, green 5..8; the
    // blend pixel sits on the green side of the edge — support 3 of 8,
    // below the interior bar, so the boundary tier applies: round 1's
    // alpha (the silhouette shape is never the fill's to change), but
    // the olive blend colour is pulled toward the neighbouring hair
    // so the outline reads as soft blonde fuzz, not dirt stipple.
    const size = 9;
    const d = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const px = x <= 4 ? HAIR : GREEN;
      d[i] = px[0]; d[i + 1] = px[1]; d[i + 2] = px[2]; d[i + 3] = 255;
    }
    const c = (4 * size + 5) * 4;
    const b = blend(HAIR, 0.5);
    d[c] = b[0]; d[c + 1] = b[1]; d[c + 2] = b[2];
    const before = chromaKeyedPixel(d, size, size, 5, 4, NOFILL);
    const after = chromaKeyedPixel(d, size, size, 5, 4, A);
    // The defect, for the record: a 50% blend lands just past her band
    // top, so it keys FULLY OPAQUE — an olive dot sitting on the outline.
    expect(before.a).toBe(1);
    expect(Math.abs(before.r - before.g)).toBeLessThan(0.02);
    expect(after.a).toBe(before.a);
    const dist = (px: { r: number; g: number; b: number }) =>
      Math.abs(px.r - HAIR[0] / 255) + Math.abs(px.g - HAIR[1] / 255) + Math.abs(px.b - HAIR[2] / 255);
    expect(dist(after)).toBeLessThan(dist(before));
    // And over the light page the recoloured pixel is warmer (R-B spread grows).
    const warm = (px: { r: number; g: number; b: number; a: number }) => {
      const [cr, , cb] = overPage(px);
      return cr - cb;
    };
    expect(warm(after)).toBeGreaterThan(warm(before));
  });
  it("a skin-edge blend pixel likewise keeps its alpha — the jaw line cannot smear, only de-olive", () => {
    const size = 9;
    const d = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const px = x <= 4 ? SKIN : GREEN;
      d[i] = px[0]; d[i + 1] = px[1]; d[i + 2] = px[2]; d[i + 3] = 255;
    }
    const c = (4 * size + 5) * 4;
    const b = blend(SKIN, 0.6);
    d[c] = b[0]; d[c + 1] = b[1]; d[c + 2] = b[2];
    const before = chromaKeyedPixel(d, size, size, 5, 4, NOFILL);
    const after = chromaKeyedPixel(d, size, size, 5, 4, A);
    expect(after.a).toBe(before.a); // PR #186's jaw wash-out is an alpha property — untouched
    const dist = (px: { r: number; g: number; b: number }) =>
      Math.abs(px.r - SKIN[0] / 255) + Math.abs(px.g - SKIN[1] / 255) + Math.abs(px.b - SKIN[2] / 255);
    expect(dist(after)).toBeLessThan(dist(before));
  });
  it("a green-mixed pixel inside the navy blazer never fills — the neighbours' average is not warm", () => {
    const { d, mid, size } = patch(NAVY, blend(NAVY, 0.6));
    expect(chromaKeyedPixel(d, size, size, mid, mid, A)).toEqual(chromaKeyedPixel(d, size, size, mid, mid, NOFILL));
  });
  it("profiles without a hair fill are untouched: the keyed pixel reduces to the spatial alpha + despill", () => {
    const { d, mid, size } = patch([30, 18, 10], [1, 0, 0], 5);
    const keyed = chromaKeyedPixel(d, size, size, mid, mid, MONICA_CHROMA_KEY_PROFILE);
    expect(keyed.a).toBe(chromaAlphaSpatial(d, size, size, mid, mid, MONICA_CHROMA_KEY_PROFILE));
    expect(keyed.a).toBe(1); // Monica's dark-core fill still closes her crushed core
    const plain = chromaKeyedPixel(d, size, size, mid, mid, JAMES_CHROMA_KEY_PROFILE);
    expect(plain.a).toBe(chromaAlpha(1 / 255, 0, 0, JAMES_CHROMA_KEY_PROFILE.low, JAMES_CHROMA_KEY_PROFILE.high, JAMES_CHROMA_KEY_PROFILE.blackLow, JAMES_CHROMA_KEY_PROFILE.blackHigh));
    expect(plain.g).toBe(despill(1 / 255, 0, 0));
  });
});
