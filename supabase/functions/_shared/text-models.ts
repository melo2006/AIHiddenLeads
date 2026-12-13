// Central Gemini model configuration for non-Live calls (cost discipline,
// 2026-12-12): every text/reasoning default routes through TEXT_MODEL and
// every TTS default through TTS_MODEL. Flagship ids are banned from
// default/config positions by src/test/model-guard.test.ts. Live voice
// models live in _shared/live-models.ts — every Live model bills audio at
// the same published rates, so the Live default is a quality choice, not
// a price lever.
export const TEXT_MODEL = 'gemini-3.1-flash-lite';
export const TEXT_MODEL_CEILING = 'gemini-3.5-flash-lite';
export const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
