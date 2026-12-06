// "We can't hear you" detection for live hands-free voice sessions.
//
// Forensics (2026-11-09, Durgin demo): two consecutive sessions logged
// ZERO user turns while the visitor believed he was speaking — his audio
// never crossed the browser noise gate (wrong mic, muted mic, or a level
// too low for the gate), and the only symptom was Aspen's idle check-in.
// This helper decides when the panel should calmly surface that: Aspen
// has finished a turn, a few seconds pass, capture is running, and not a
// single frame has passed the noise gate and no input transcription has
// arrived since her turn ended.
//
// Heard-earlier stand-down (2026-12-06, Ron's John the Plumber run):
// the hint exists for the NEVER-heard visitor (the Durgin case above —
// a mic that has never carried his voice in this session). Ron had
// spoken three clearly-transcribed turns when the card fired ~7s after
// Aspen asked "Can I transfer you to Sara now?" — he was reading and
// deciding, not muted, and the card (which also freezes the silence
// ladder via the mic_notice mirror) told a man with a proven mic that
// we could not hear him. So: once the visitor has been heard AT ANY
// POINT in this session (one gate pass or one transcription — the
// caller resets both stamps at each session start), the passive hint
// stands down for the rest of the session. A mic that genuinely dies
// mid-session is still covered — by the zero-input watchdog's stall
// branch (lib/micWatchdog.ts: true zero FLOW for 25s after having
// flowed), which detects a dead path rather than a quiet visitor and
// carries the recovery action this hint lacks.

export interface MicAudibilitySnapshot {
  now: number;
  /** A voice session is live. */
  live: boolean;
  /** Hands-free only: in hold mode silence is expected until the press. */
  handsFree: boolean;
  muted: boolean;
  paused: boolean;
  replaying: boolean;
  /** She is currently speaking/generating (not waiting on the visitor). */
  assistantSpeaking: boolean;
  /** When her last turn completed and she started waiting (ms epoch),
   *  or null when she has not finished a turn / is not waiting. */
  awaitingSince: number | null;
  /** Last time a mic frame passed the noise gate (ms epoch, 0 = never). */
  lastGateOpenAt: number;
  /** Last time an input transcription arrived (ms epoch, 0 = never). */
  lastUserTranscriptAt: number;
  /** When the hint was last shown (ms epoch, 0 = never). */
  lastHintAt: number;
  /** A drop-recovery / resumption / reconnect flow is active — the hint
   *  must never compete with recovery. */
  recoveryActive: boolean;
}

/** Silence window after her turn before the hint may show. */
export const MIC_HINT_SILENCE_MS = 7000;
/** Minimum gap between two showings of the hint. */
export const MIC_HINT_COOLDOWN_MS = 20000;

export function shouldShowMicHint(s: MicAudibilitySnapshot): boolean {
  if (!s.live || !s.handsFree || s.muted || s.paused || s.replaying) return false;
  if (s.assistantSpeaking || s.recoveryActive) return false;
  if (s.awaitingSince === null) return false;
  if (s.now - s.awaitingSince < MIC_HINT_SILENCE_MS) return false;
  // Heard at ANY point this session — an earlier gate pass or an
  // earlier transcription — means the mic path demonstrably works:
  // this silence is a person thinking, not a dead mic, and the hint
  // stands down for the rest of the session (see the header note;
  // the stamps are 0 only when the visitor has never been heard,
  // because the caller resets them at every session start).
  if (s.lastGateOpenAt > 0 || s.lastUserTranscriptAt > 0) return false;
  // Any gate-passing sound or any transcription since she stopped
  // talking means the mic path works — stay silent.
  if (s.lastGateOpenAt > s.awaitingSince) return false;
  if (s.lastUserTranscriptAt > s.awaitingSince) return false;
  if (s.now - s.lastHintAt < MIC_HINT_COOLDOWN_MS) return false;
  return true;
}
