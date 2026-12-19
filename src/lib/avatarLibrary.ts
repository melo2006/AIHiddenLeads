/**
 * The avatar library — the faces a customer (or an admin setting up on a
 * client's behalf) can pick from in the setup wizard's face step.
 *
 * Order is product order, not catalog order: Aspen first, then OUR created
 * custom faces, then Sara and Alex (our other named personas), then the
 * remaining Simli standard presets from SIMLI_FACE_CATALOG.
 *
 * Adding a face later is a one-line entry in OWN_MODELS (customs) — the
 * preset tail is derived from SIMLI_FACE_CATALOG automatically, and a face
 * already listed above is never repeated in the tail.
 *
 * `suggestedName` is the name that pre-fills the assistant-name field when
 * the tile is picked. It is only set where the name is a real name of the
 * face: our settled product names (Aspen, Frank, Tony, Monica, Denise, Andy,
 * Daniel, Sara, Alex, James, Diego). Descriptive tiles and Simli presets carry NO
 * suggested name — picking them never renames the assistant and never
 * invents a name. Editing the assistant name afterwards renames THEIR
 * assistant only; the library entry itself is never mutated.
 *
 * `matchedVoice` is the Gemini Live voice paired with our own models. It is
 * applied when the tile is picked; the customer can change it right after
 * in the full voice picker. Presets carry no matched voice — picking one
 * leaves the current voice untouched.
 */
import { SIMLI_FACE_CATALOG, type AvatarFace } from "@/lib/simliFaceCatalog";
import frankTile from "@/assets/frank-gallery-tile.webp";
import executiveTile from "@/assets/avatar-library/executive-d.png";
import aspenTile from "@/assets/aspen-gallery-tile.webp";

export interface AvatarLibraryEntry {
  /** Stable library key (not a Simli id). */
  key: string;
  /** Simli face id selected when this tile is picked. */
  faceId: string;
  /** Tile label shown under the portrait. */
  label: string;
  /** Name pre-filled into the assistant-name field on pick, when the face has one. */
  suggestedName?: string;
  /** True only for our settled product names (Aspen, Frank, Tony, Monica,
   *  Denise, Andy, Daniel, Sara, Alex, James, Diego). */
  nameSettled: boolean;
  /** Gemini Live voice applied on pick (our own models only). */
  matchedVoice?: string;
  image?: string;
  category?: string;
  /** Mirrors the catalog flag: the face is one of OUR generated faces whose
   *  readiness must be checked before a live preview. */
  generation?: boolean;
  /** True for Aspen, our created customs, Sara and Alex; false for Simli presets. */
  own: boolean;
}

const catalogById = new Map(SIMLI_FACE_CATALOG.map((f) => [f.id, f]));
const catalogImage = (faceId: string): string | undefined => catalogById.get(faceId)?.image;
const catalogGeneration = (faceId: string): boolean | undefined => catalogById.get(faceId)?.generation;

export const ASPEN_FACE_ID = "ed8fedd9-6c86-4dc5-bb3a-017c06146efc";
export const FRANK_FACE_ID = "b3f85f7f-57ea-4f24-b1f6-a57229b4fae1";
export const LATINA_FACE_ID = "e0d7b128-40a7-4d03-ac84-ef4c54b92450";
export const BLACK_PROFESSIONAL_LADY_FACE_ID = "9344d4c1-6b69-43e7-a73f-ddc15d1a3f75";
export const EXECUTIVE_D_FACE_ID = "9262002f-2b65-4335-8ebf-6092a5cfe01e";
export const MIDDLE_AGED_PRO_FACE_ID = "c0be182f-72a4-4be4-8c22-35d6db4c4a11";
export const SARA_FACE_ID = "f735e62c-dce7-4c0b-8e85-1c7e21774c45";
export const ALEX_FACE_ID = "a36d66df-a23d-4569-996b-d0e990019857";
export const JAMES_FACE_ID = "4712e83e-66a8-4c49-a8bf-6c8640207546";
export const DIEGO_FACE_ID = "1187df68-a4f2-41c8-8263-dcecd8f37669";
export const TONY_FACE_ID = "f82da033-cd72-442a-ad6f-ed57d8ec1caf";

/**
 * Our own models, in library order. To add a newly created custom face,
 * add ONE entry here (plus its row in this list's order position).
 *
 * ⚠️ EXECUTIVE voice choice (flagged for Ron's ear-check, 2026-11-13):
 * Executive D's matched voice is "Sadaltager" (Knowledgeable · Male) — a
 * mature, authoritative read for an early-40s executive. The VOICE is
 * still a proposal, not settled; his NAME is settled now — "Andy",
 * settled by Ron 2026-11-15 (Publish #67).
 */
const OWN_MODELS: AvatarLibraryEntry[] = [
  {
    key: "aspen",
    faceId: ASPEN_FACE_ID,
    label: "Aspen",
    suggestedName: "Aspen",
    nameSettled: true,
    matchedVoice: "Kore",
    // Tile uses the studio-background composite of her approved portrait
    // (fix6 re-cut, 2026-11-17) — the same light studio background as every
    // other library tile — imported directly like Frank's, so the library
    // tile never falls back to a transparent/floating still. Display only:
    // the live face is selected by faceId, not by this image.
    image: aspenTile,
    category: "Your face",
    generation: catalogGeneration(ASPEN_FACE_ID),
    own: true,
  },
  {
    key: "frank",
    faceId: FRANK_FACE_ID,
    label: "Frank",
    suggestedName: "Frank",
    nameSettled: true,
    // Frank's demo voice (personas.ts FRANK_VOICE): Schedar since
    // 2026-11-14 — Ron ruled Charon too hoarse for Frank's face, and
    // Gacrux (picked first) turned out to be a female voice on
    // Google's list, so Ron re-picked Schedar, an even mature male.
    // The wizard pick applies the same voice his demos use by default.
    matchedVoice: "Schedar",
    // Tile uses Ron's approved edited portrait (2026-11-17 — same face
    // and shirt, gray chest hair up to the neck line), the same
    // dedicated tile asset as Frank's catalog entry, not the
    // Simli-generated still. Stills only: no Simli resubmission, and
    // the live demo keeps his existing face and cutout.
    image: frankTile,
    category: "Your face",
    generation: catalogGeneration(FRANK_FACE_ID),
    own: true,
  },
  {
    // Tony (2026-12-19): Ron's OWN face — his Simli Trinity-2 face
    // generated from his approved portrait v7 (renamed "Ron Melo" in
    // Simli Studio). Ron directed the website display name to be just
    // "Tony". His voice is his own ElevenLabs clone "Ron Melo -V3",
    // attached to his voice_agents row (cloned_voice_id, status ready)
    // with the ElevenLabs live-voice toggle on, so his avatar speaks
    // with his real voice; the matchedVoice below is only the Gemini
    // pick-time default every own-model tile carries (Frank's Schedar).
    key: "tony",
    faceId: TONY_FACE_ID,
    label: "Tony",
    suggestedName: "Tony",
    nameSettled: true,
    matchedVoice: "Schedar",
    image: catalogImage(TONY_FACE_ID),
    category: "Your face",
    generation: catalogGeneration(TONY_FACE_ID),
    own: true,
  },
  {
    key: "latina",
    faceId: LATINA_FACE_ID,
    // Settled name: "Monica", settled by Ron 2026-11-14 (she shipped
    // under the working label "Latina"), so the tile presents her name
    // and picking it pre-fills it, like Aspen's and Frank's tiles. The
    // matched voice is the pairing her demo presenter shipped with
    // (personas.ts LATINA_VOICE) — a proposal, flagged for Ron's
    // ear-check 2026-11-13. (The entry key stays "latina" — an
    // internal identifier keyed to her persona id, never shown.)
    label: "Monica",
    suggestedName: "Monica",
    nameSettled: true,
    matchedVoice: "Sulafat",
    image: catalogImage(LATINA_FACE_ID),
    category: "Your face",
    generation: catalogGeneration(LATINA_FACE_ID),
    own: true,
  },
  {
    key: "black-professional-lady",
    faceId: BLACK_PROFESSIONAL_LADY_FACE_ID,
    // Settled name: "Denise", settled by Ron 2026-11-15 (Publish #67;
    // she shipped under the working label "Black Professional Lady"),
    // so the tile presents her name and picking it pre-fills it, like
    // Monica's tile above. Matched voice is her demo presenter pairing
    // (personas.ts BLACK_PROFESSIONAL_LADY_VOICE), flagged for Ron's
    // ear-check 2026-11-13. (The entry key stays
    // "black-professional-lady" — an internal identifier keyed to her
    // persona id, never shown.)
    label: "Denise",
    suggestedName: "Denise",
    nameSettled: true,
    matchedVoice: "Despina",
    image: catalogImage(BLACK_PROFESSIONAL_LADY_FACE_ID),
    category: "Your face",
    generation: catalogGeneration(BLACK_PROFESSIONAL_LADY_FACE_ID),
    own: true,
  },
  {
    key: "executive",
    faceId: EXECUTIVE_D_FACE_ID,
    // Settled name: "Andy", settled by Ron 2026-11-15 (Publish #67;
    // the tile shipped under the descriptive label "Executive"), so
    // the tile presents his name and picking it pre-fills it. The
    // matched voice stays a proposal (see the ⚠️ note above
    // OWN_MODELS).
    label: "Andy",
    suggestedName: "Andy",
    nameSettled: true,
    matchedVoice: "Sadaltager",
    image: executiveTile,
    category: "Your face",
    generation: true,
    own: true,
  },
  {
    key: "middle-aged-pro",
    faceId: MIDDLE_AGED_PRO_FACE_ID,
    // Settled name: "Daniel", settled by Ron 2026-11-15 (Publish #67;
    // the tile shipped under the working label "Middle-Aged Pro"), so
    // the tile presents his name and picking it pre-fills it. Matched
    // voice "Rasalgethi" (mature, gravelly male — distinct from
    // Frank's Schedar and Andy's Sadaltager) is Muse's pick, flagged
    // for Ron's ear-check 2026-11-14.
    label: "Daniel",
    suggestedName: "Daniel",
    nameSettled: true,
    matchedVoice: "Rasalgethi",
    image: catalogImage(MIDDLE_AGED_PRO_FACE_ID),
    category: "Your face",
    generation: catalogGeneration(MIDDLE_AGED_PRO_FACE_ID),
    own: true,
  },
  {
    key: "sara",
    faceId: SARA_FACE_ID,
    label: "Sara",
    suggestedName: "Sara",
    nameSettled: true,
    matchedVoice: "Leda",
    image: catalogImage(SARA_FACE_ID),
    category: "Your face",
    own: true,
  },
  {
    key: "alex",
    faceId: ALEX_FACE_ID,
    // The Simli preset is named "Lukas"; our persona on this face is Alex.
    label: "Alex",
    suggestedName: "Alex",
    nameSettled: true,
    matchedVoice: "Puck",
    image: catalogImage(ALEX_FACE_ID),
    category: "Your face",
    own: true,
  },
  {
    // James + Diego (Ron's ruling 2026-11-16): our two newest Simli
    // faces (generated Nov 15 from Muse's fictional portraits; names
    // settled by Ron — James stays James, Diego stands). ⚠️ Their
    // matched voices are PROPOSALS awaiting Ron's ear-check, like
    // Andy's was: James → "Iapetus", Diego → "Alnilam" (the warm
    // mature male already used as Frank's Portuguese remap).
    key: "james",
    faceId: JAMES_FACE_ID,
    label: "James",
    suggestedName: "James",
    nameSettled: true,
    matchedVoice: "Iapetus",
    image: catalogImage(JAMES_FACE_ID),
    category: "Your face",
    generation: catalogGeneration(JAMES_FACE_ID),
    own: true,
  },
  {
    key: "diego",
    faceId: DIEGO_FACE_ID,
    label: "Diego",
    suggestedName: "Diego",
    nameSettled: true,
    matchedVoice: "Alnilam",
    image: catalogImage(DIEGO_FACE_ID),
    category: "Your face",
    generation: catalogGeneration(DIEGO_FACE_ID),
    own: true,
  },
];

const ownFaceIds = new Set(OWN_MODELS.map((e) => e.faceId));

const displayName = (face: AvatarFace): string => face.name.split(" · ")[0];

const PRESETS: AvatarLibraryEntry[] = SIMLI_FACE_CATALOG.filter((f) => !ownFaceIds.has(f.id)).map(
  (f) => ({
    key: `preset-${f.id}`,
    faceId: f.id,
    label: displayName(f),
    nameSettled: false,
    image: f.image,
    category: f.category,
    generation: f.generation,
    own: false,
  }),
);

export const AVATAR_LIBRARY: AvatarLibraryEntry[] = [...OWN_MODELS, ...PRESETS];

export const avatarLibraryEntryByFaceId = (faceId: string): AvatarLibraryEntry | undefined =>
  AVATAR_LIBRARY.find((e) => e.faceId === faceId);

/** What picking a library tile applies, beyond the face itself. Pure, so the
 *  wizard and the admin setup share exactly the same pick behavior. */
export interface AvatarLibraryPick {
  faceId: string;
  /** Voice to apply, when the tile carries a matched voice. */
  voice?: string;
  /** Name to pre-fill, when the tile carries a suggested name. */
  suggestedName?: string;
}

export const avatarLibraryPick = (entry: AvatarLibraryEntry): AvatarLibraryPick => ({
  faceId: entry.faceId,
  ...(entry.matchedVoice ? { voice: entry.matchedVoice } : {}),
  ...(entry.suggestedName ? { suggestedName: entry.suggestedName } : {}),
});
