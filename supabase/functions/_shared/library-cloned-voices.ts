// Library face → bound ElevenLabs cloned voice (2026-12-19).
//
// Most library faces pair with a Gemini Live voice (the library entry's
// matchedVoice in src/lib/avatarLibrary.ts). A face whose voice IS one
// specific ElevenLabs clone — Tony, Ron Melo's own face, which speaks
// with Ron's own clone "Ron Melo -V3" — carries the binding here
// instead: server-known, keyed by the Simli face id, so the session
// layer resolves it from the authorized config's face alone. Same trust
// pattern as the persona registry and the per-lead transfer targets:
// face and voice are one package, decided server-side, never taken
// from anything the client sends beyond the face it picked.
//
// How the binding is consumed:
// - gemini-session's ElevenLabs stamp (the only writer of the session
//   config's elevenLabsVoiceId): when the config being authorized
//   carries the live-voice toggle (elevenLabsLiveVoice === true) and
//   its face is bound here, the bound clone is stamped — unless the
//   agent's own row already supplied a ready clone, which always wins
//   (a tenant's own clone is theirs; the binding is the library face's
//   packaged voice). No toggle → no stamp, exactly as before.
// - The client avatar library reads this same table for Tony's entry,
//   so the pick (which selects the cloned voice + the toggle) and the
//   session can never disagree about which voice the face speaks with.

export interface LibraryClonedVoice {
  voiceId: string;
  voiceName: string;
}

/** Simli face id → the ElevenLabs clone that face speaks with. */
export const LIBRARY_FACE_CLONED_VOICES: Readonly<Record<string, LibraryClonedVoice>> = {
  // Tony — Ron Melo's own Simli face (generated 2026-12-19 from his
  // approved portrait v7; renamed "Ron Melo" in Simli Studio) speaks
  // with Ron's own ElevenLabs clone, verified in the account library:
  // name "Ron Melo -V3", category "cloned", status ready. The same
  // clone is attached to Ron's own Tony agent row (cloned_voice_id),
  // so his agent stamps it through the row path; this binding is what
  // makes a library PICK of the face — on any agent — resolve to the
  // same voice.
  'f82da033-cd72-442a-ad6f-ed57d8ec1caf': { voiceId: 'rcwOqU9jJWlzJm2XBBg2', voiceName: 'Ron Melo -V3' },
};

/** The cloned voice bound to a library face, or null when the face
 *  carries no binding (every face except Tony's today). */
export function libraryClonedVoiceForFace(faceId: unknown): LibraryClonedVoice | null {
  if (typeof faceId !== 'string' || !faceId) return null;
  return LIBRARY_FACE_CLONED_VOICES[faceId] ?? null;
}
