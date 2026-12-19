import { describe, expect, it } from "vitest";
import {
  LIBRARY_FACE_CLONED_VOICES,
  libraryClonedVoiceForFace,
} from "../../supabase/functions/_shared/library-cloned-voices";
import { ASPEN_FACE_ID, FRANK_FACE_ID, TONY_FACE_ID } from "@/lib/avatarLibrary";

// The server-known binding gemini-session's ElevenLabs stamp resolves:
// a library face whose voice IS one specific ElevenLabs clone. Tony's
// face (Ron's own) is bound to Ron's own clone; every other face — and
// every malformed input — resolves to no binding, so their sessions
// stay byte-identical to before.
describe("library cloned voices — face binding", () => {
  it("binds Tony's face to Ron's own clone, verified in the ElevenLabs library", () => {
    expect(libraryClonedVoiceForFace(TONY_FACE_ID)).toEqual({
      voiceId: "rcwOqU9jJWlzJm2XBBg2",
      voiceName: "Ron Melo -V3",
    });
    expect(LIBRARY_FACE_CLONED_VOICES[TONY_FACE_ID]?.voiceId).toBe("rcwOqU9jJWlzJm2XBBg2");
  });

  it("binds no other face", () => {
    expect(Object.keys(LIBRARY_FACE_CLONED_VOICES)).toEqual([TONY_FACE_ID]);
    expect(libraryClonedVoiceForFace(ASPEN_FACE_ID)).toBeNull();
    expect(libraryClonedVoiceForFace(FRANK_FACE_ID)).toBeNull();
    expect(libraryClonedVoiceForFace("bf13113a-355a-4d97-8b90-4edccd1da7b2")).toBeNull(); // Anna (preset)
  });

  it("rejects malformed face ids", () => {
    expect(libraryClonedVoiceForFace("")).toBeNull();
    expect(libraryClonedVoiceForFace(undefined)).toBeNull();
    expect(libraryClonedVoiceForFace(null)).toBeNull();
    expect(libraryClonedVoiceForFace(42)).toBeNull();
    expect(libraryClonedVoiceForFace({})).toBeNull();
  });
});
