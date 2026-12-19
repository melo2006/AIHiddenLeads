import { describe, expect, it } from "vitest";
import {
  AVATAR_LIBRARY,
  avatarLibraryEntryByFaceId,
  avatarLibraryPick,
  ASPEN_FACE_ID,
  FRANK_FACE_ID,
  TONY_FACE_ID,
  LATINA_FACE_ID,
  BLACK_PROFESSIONAL_LADY_FACE_ID,
  EXECUTIVE_D_FACE_ID,
  MIDDLE_AGED_PRO_FACE_ID,
  SARA_FACE_ID,
  ALEX_FACE_ID,
  JAMES_FACE_ID,
  DIEGO_FACE_ID,
} from "./avatarLibrary";
import { LIBRARY_FACE_CLONED_VOICES } from "../../supabase/functions/_shared/library-cloned-voices";
import { SIMLI_FACE_CATALOG } from "./simliFaceCatalog";
import { liveVoiceById } from "./voiceCatalog";

// Library order (OWN_MODELS): Aspen, Frank, Tony, Monica, Denise, Andy,
// Daniel, Sara, Alex, James, Diego. (The Tony/James/Diego pins were
// missing here until 2026-12-19 — the tests lagged the library.)
const OWN_IDS = [
  ASPEN_FACE_ID,
  FRANK_FACE_ID,
  TONY_FACE_ID,
  LATINA_FACE_ID,
  BLACK_PROFESSIONAL_LADY_FACE_ID,
  EXECUTIVE_D_FACE_ID,
  MIDDLE_AGED_PRO_FACE_ID,
  SARA_FACE_ID,
  ALEX_FACE_ID,
  JAMES_FACE_ID,
  DIEGO_FACE_ID,
];

describe("avatar library — data integrity", () => {
  it("orders our own models first, in library order", () => {
    expect(AVATAR_LIBRARY.slice(0, OWN_IDS.length).map((e) => e.faceId)).toEqual(OWN_IDS);
    expect(AVATAR_LIBRARY.slice(0, OWN_IDS.length).every((e) => e.own)).toBe(true);
    expect(AVATAR_LIBRARY.slice(OWN_IDS.length).every((e) => !e.own)).toBe(true);
  });

  it("has unique face ids and unique keys", () => {
    expect(new Set(AVATAR_LIBRARY.map((e) => e.faceId)).size).toBe(AVATAR_LIBRARY.length);
    expect(new Set(AVATAR_LIBRARY.map((e) => e.key)).size).toBe(AVATAR_LIBRARY.length);
  });

  it("covers every Simli catalog face exactly once, plus Executive D", () => {
    for (const face of SIMLI_FACE_CATALOG) {
      expect(AVATAR_LIBRARY.filter((e) => e.faceId === face.id)).toHaveLength(1);
    }
    expect(AVATAR_LIBRARY).toHaveLength(SIMLI_FACE_CATALOG.length + 1);
  });

  it("carries settled names only for our named models (Denise, Andy and Daniel settled by Ron 2026-11-15)", () => {
    const settled = AVATAR_LIBRARY.filter((e) => e.nameSettled);
    expect(settled.map((e) => e.suggestedName).sort()).toEqual(["Alex", "Andy", "Aspen", "Daniel", "Denise", "Diego", "Frank", "James", "Monica", "Sara", "Tony"]);
    for (const e of settled) expect(e.suggestedName).toBe(e.label);
  });

  it("labels Executive D with his settled name Andy — picking his tile pre-fills it", () => {
    const exec = avatarLibraryEntryByFaceId(EXECUTIVE_D_FACE_ID);
    expect(exec?.label).toBe("Andy");
    expect(exec?.nameSettled).toBe(true);
    expect(exec?.suggestedName).toBe("Andy");
  });

  it("labels Monica with her settled name — picking her tile pre-fills it", () => {
    const monica = avatarLibraryEntryByFaceId(LATINA_FACE_ID);
    expect(monica?.label).toBe("Monica");
    expect(monica?.nameSettled).toBe(true);
    expect(monica?.suggestedName).toBe("Monica");
  });

  it("labels Denise and Daniel with their settled names — picking their tiles pre-fills them", () => {
    const lady = avatarLibraryEntryByFaceId(BLACK_PROFESSIONAL_LADY_FACE_ID);
    expect(lady?.label).toBe("Denise");
    expect(lady?.nameSettled).toBe(true);
    expect(lady?.suggestedName).toBe("Denise");
    const pro = avatarLibraryEntryByFaceId(MIDDLE_AGED_PRO_FACE_ID);
    expect(pro?.label).toBe("Daniel");
    expect(pro?.nameSettled).toBe(true);
    expect(pro?.suggestedName).toBe("Daniel");
  });

  it("pairs our models with real Gemini Live voices", () => {
    expect(avatarLibraryEntryByFaceId(ASPEN_FACE_ID)?.matchedVoice).toBe("Kore");
    expect(avatarLibraryEntryByFaceId(FRANK_FACE_ID)?.matchedVoice).toBe("Schedar");
    expect(avatarLibraryEntryByFaceId(LATINA_FACE_ID)?.matchedVoice).toBe("Sulafat");
    expect(avatarLibraryEntryByFaceId(BLACK_PROFESSIONAL_LADY_FACE_ID)?.matchedVoice).toBe("Despina");
    expect(avatarLibraryEntryByFaceId(MIDDLE_AGED_PRO_FACE_ID)?.matchedVoice).toBe("Rasalgethi");
    expect(avatarLibraryEntryByFaceId(SARA_FACE_ID)?.matchedVoice).toBe("Leda");
    expect(avatarLibraryEntryByFaceId(ALEX_FACE_ID)?.matchedVoice).toBe("Puck");
    for (const e of AVATAR_LIBRARY) {
      if (e.matchedVoice) expect(liveVoiceById(e.matchedVoice), `${e.label} → ${e.matchedVoice}`).toBeDefined();
    }
  });

  it("gives every one of our models a tile image", () => {
    for (const e of AVATAR_LIBRARY.filter((x) => x.own)) expect(e.image, e.label).toBeTruthy();
  });

  it("presets carry no suggested name and no matched voice", () => {
    for (const e of AVATAR_LIBRARY.filter((x) => !x.own)) {
      expect(e.suggestedName).toBeUndefined();
      expect(e.matchedVoice).toBeUndefined();
    }
  });

  it("binds a cloned voice to Tony's face only, sourced from the shared binding table", () => {
    // Tony speaks with Ron's own ElevenLabs clone; the binding lives in
    // _shared/library-cloned-voices.ts (one source for this library and
    // gemini-session's stamp), and no other face carries one.
    for (const e of AVATAR_LIBRARY) {
      if (e.faceId === TONY_FACE_ID) continue;
      expect(e.clonedVoiceId, e.label).toBeUndefined();
      expect(e.clonedVoiceName, e.label).toBeUndefined();
    }
    const tony = avatarLibraryEntryByFaceId(TONY_FACE_ID)!;
    const bound = LIBRARY_FACE_CLONED_VOICES[TONY_FACE_ID];
    expect(bound).toBeDefined();
    expect(tony.clonedVoiceId).toBe(bound.voiceId);
    expect(tony.clonedVoiceName).toBe(bound.voiceName);
    expect(tony.clonedVoiceId).toBe("rcwOqU9jJWlzJm2XBBg2");
    expect(tony.clonedVoiceName).toBe("Ron Melo -V3");
  });

  it("does not include faces whose Simli generation has not completed", () => {
    // Monica's face, Denise's and Daniel's faces
    // landed once their face ids existed (they are catalog faces,
    // listed as own models above). Latino Techie stays absent until
    // its face id exists; nothing beyond the catalog + Executive D
    // may sneak in.
    const known = new Set([...SIMLI_FACE_CATALOG.map((f) => f.id), EXECUTIVE_D_FACE_ID]);
    for (const e of AVATAR_LIBRARY) expect(known.has(e.faceId)).toBe(true);
  });
});

describe("avatar library — pick behavior (pure)", () => {
  it("picking Frank applies his face, the Schedar voice and the Frank name", () => {
    const frank = avatarLibraryEntryByFaceId(FRANK_FACE_ID)!;
    expect(avatarLibraryPick(frank)).toEqual({ faceId: FRANK_FACE_ID, voice: "Schedar", suggestedName: "Frank" });
  });

  it("picking Tony applies his face, the Schedar base voice, his name AND his cloned voice", () => {
    const tony = avatarLibraryEntryByFaceId(TONY_FACE_ID)!;
    expect(avatarLibraryPick(tony)).toEqual({
      faceId: TONY_FACE_ID,
      voice: "Schedar",
      suggestedName: "Tony",
      clonedVoiceId: "rcwOqU9jJWlzJm2XBBg2",
    });
  });

  it("picking Andy (Executive D) applies face + matched voice AND his settled name", () => {
    const exec = avatarLibraryEntryByFaceId(EXECUTIVE_D_FACE_ID)!;
    expect(avatarLibraryPick(exec)).toEqual({ faceId: EXECUTIVE_D_FACE_ID, voice: "Sadaltager", suggestedName: "Andy" });
  });

  it("picking Monica applies her face, the Sulafat voice AND her settled name", () => {
    const monica = avatarLibraryEntryByFaceId(LATINA_FACE_ID)!;
    expect(avatarLibraryPick(monica)).toEqual({ faceId: LATINA_FACE_ID, voice: "Sulafat", suggestedName: "Monica" });
  });

  it("picking Denise or Daniel applies face + matched voice AND their settled names", () => {
    const lady = avatarLibraryEntryByFaceId(BLACK_PROFESSIONAL_LADY_FACE_ID)!;
    expect(avatarLibraryPick(lady)).toEqual({ faceId: BLACK_PROFESSIONAL_LADY_FACE_ID, voice: "Despina", suggestedName: "Denise" });
    const pro = avatarLibraryEntryByFaceId(MIDDLE_AGED_PRO_FACE_ID)!;
    expect(avatarLibraryPick(pro)).toEqual({ faceId: MIDDLE_AGED_PRO_FACE_ID, voice: "Rasalgethi", suggestedName: "Daniel" });
  });

  it("picking a preset applies only the face — voice and name untouched", () => {
    const preset = AVATAR_LIBRARY.find((e) => !e.own)!;
    expect(avatarLibraryPick(preset)).toEqual({ faceId: preset.faceId });
  });

  it("picking never mutates the library", () => {
    const before = JSON.stringify(AVATAR_LIBRARY);
    for (const e of AVATAR_LIBRARY) avatarLibraryPick(e);
    expect(JSON.stringify(AVATAR_LIBRARY)).toBe(before);
  });
});
