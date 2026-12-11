import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));
vi.mock('simli-client', () => ({ LogLevel: { ERROR: 0 }, SimliClient: class {} }));
import { personaForResolvedFaceId } from '@/components/SimliAvatar';
import { chromaAlpha, chromaKeyProfileForPersona, SARA_CHROMA_KEY_PROFILE, MONICA_CHROMA_KEY_PROFILE, DENISE_CHROMA_KEY_PROFILE, DIEGO_CHROMA_KEY_PROFILE, JAMES_CHROMA_KEY_PROFILE, ASPEN_CHROMA_KEY_PROFILE } from '@/lib/chromaKey';
import { SARA_FACE_ID, LATINA_FACE_ID, BLACK_PROFESSIONAL_LADY_FACE_ID, JAMES_FACE_ID, DIEGO_FACE_ID, FRANK_FACE_ID, ASPEN_PORTRAIT_FACE_ID } from '../../supabase/functions/_shared/personas';

// 2026-12-11 — Ron's EMD demo screenshots: a white rim on Sara's hair
// and lashes in LIVE sessions on the bright mirrored page. Root cause:
// client demos mount SimliAvatar with no persona prop (the face is
// resolved server-side from the lead's demo agent), so the keying used
// the SHARED defaults and Sara lost her measured key profile + the
// keyed backdrop — the exact configuration that produced her fringe in
// November before the profile existed. The token response has always
// carried the resolved faceId; sessionToken now surfaces it and the
// keying resolves the persona from it.
describe('keying persona resolves from the token face (client demos carry no persona prop)', () => {
  it('maps every registry face to its persona', () => {
    expect(personaForResolvedFaceId(SARA_FACE_ID)).toBe('sara');
    expect(personaForResolvedFaceId(LATINA_FACE_ID)).toBe('latina');
    expect(personaForResolvedFaceId(BLACK_PROFESSIONAL_LADY_FACE_ID)).toBe('black-professional-lady');
    expect(personaForResolvedFaceId(JAMES_FACE_ID)).toBe('james');
    expect(personaForResolvedFaceId(DIEGO_FACE_ID)).toBe('diego');
    expect(personaForResolvedFaceId(FRANK_FACE_ID)).toBe('frank');
  });
  it("names Aspen from her portrait face — wherever that exact face renders, it is Aspen (2026-12-11 Meridian retest)", () => {
    // Aspen's registry binding has no constant faceId (snapshot-resolved),
    // so the registry loop cannot name her. Her portrait face IS a
    // constant, though, and it is the face her client demos render:
    // before this match, her live Meridian session keyed on the shared
    // defaults and showed every pre-profile defect at once (rim, notch
    // sparkle, hair stipple — Ron's screenshots, 2026-12-11).
    expect(personaForResolvedFaceId(ASPEN_PORTRAIT_FACE_ID)).toBe('aspen');
    expect(personaForResolvedFaceId('99126e69-c224-404c-9aed-80805c1c9a94')).toBeUndefined(); // Sophie, a stock face with no profile
    expect(personaForResolvedFaceId(undefined)).toBeUndefined();
    expect(personaForResolvedFaceId(null)).toBeUndefined();
    expect(personaForResolvedFaceId('')).toBeUndefined();
  });
  it("routes the resolved faces to their measured key profiles — the EMD payoff, Aspen included now", () => {
    expect(chromaKeyProfileForPersona(personaForResolvedFaceId(SARA_FACE_ID))).toBe(SARA_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona(personaForResolvedFaceId(LATINA_FACE_ID))).toBe(MONICA_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona(personaForResolvedFaceId(BLACK_PROFESSIONAL_LADY_FACE_ID))).toBe(DENISE_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona(personaForResolvedFaceId(DIEGO_FACE_ID))).toBe(DIEGO_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona(personaForResolvedFaceId(JAMES_FACE_ID))).toBe(JAMES_CHROMA_KEY_PROFILE);
    expect(chromaKeyProfileForPersona(personaForResolvedFaceId(ASPEN_PORTRAIT_FACE_ID))).toBe(ASPEN_CHROMA_KEY_PROFILE);
  });
  it("under Sara's profile her measured dark-hair pixels stay opaque; under the shared defaults they leaked as bright specks", () => {
    // Pixel sampled from RAW live frames in the 2026-11-22 audit (dark
    // hair core, max-channel ~5/255). Sara's profile carries the same
    // narrowed black band + dark-core fill values the audit proved.
    const S = SARA_CHROMA_KEY_PROFILE;
    expect(chromaAlpha(0.020, 0.012, 0.008)).toBeLessThan(0.3); // the defect: shared band eats it
    expect(chromaAlpha(0.020, 0.012, 0.008, S.low, S.high, S.blackLow, S.blackHigh)).toBe(1); // hers keeps it
    // And her shifted chroma band pushes halo-near-green pixels further
    // toward transparent: this green-tinted pixel sits at CbCr distance
    // ≈0.174 from the key — mid-band under the shared defaults (≈0.57
    // alpha, a pale fringe over a bright page), lower under hers (≈0.28).
    expect(chromaAlpha(0.2, 0.9, 0.25)).toBeGreaterThan(0.3);
    expect(chromaAlpha(0.2, 0.9, 0.25, S.low, S.high, S.blackLow, S.blackHigh)).toBeLessThan(chromaAlpha(0.2, 0.9, 0.25));
  });
});
