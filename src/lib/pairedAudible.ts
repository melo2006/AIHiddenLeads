/**
 * Which path carries the presenter's AUDIBLE voice in a paired
 * (moving-avatar) session — the volume-stream fix (2026-11-14).
 *
 * Ron's fourth report of dead hardware volume keys on presenter
 * demos (2026-11-09 / 11-13 / 11-14 ×2) landed AFTER Publish #47's
 * media tap shipped. The tap re-originated Simli's returned WebRTC
 * stream through a WebAudio MediaStreamSource — but it left the
 * session's WebRTC audio footprint fully live (the LiveKit receiver
 * still renders into an element, and the tap's own AudioContext
 * still contains a live MediaStreamSource fed by an RTC track, the
 * exact graph shape the platform classifies with the
 * voice-communication channel). The one playout shape PROVEN
 * media-classified on Ron's phone is the voice-only one: locally
 * synthesized chunks (buffer sources) → WebAudio gain →
 * MediaStreamDestination → plain media element (the 2026-11-09
 * media-sink cure, never re-reported since).
 *
 * 'local' (the Android default — see the platform split below):
 * the Gemini chunk is played through the local path — scheduled
 * PAIRED_CAPTION_DELAY_SEC late so it lands on Simli's lips —
 * while Simli still receives every chunk for lip-sync and its
 * returned audio is never made audible (the element stays muted
 * and the LiveKit audio publication is unsubscribed where the SDK
 * internals allow, so no RTC audio receiver stays live in the
 * page at all). The paired session's audio footprint becomes
 * identical to a voice-only session's.
 *
 * UPDATE (volume-speaker fix, later 2026-11-14 — Ron's FIFTH
 * report, on the phone SPEAKER against Publish #50): the local
 * graph's terminal was a WebAudio MediaStreamDestination rendered
 * by an element, and the keys still missed her on the speaker.
 * The local path now offers each chunk FIRST to the media-element
 * engine (see resolveHeardEngine below + mediaElementPlayout.ts):
 * a plain media element playing an MSE media resource, with no
 * WebAudio in the heard chain. The graph above remains the
 * fallback for chunks the engine refuses and for platforms
 * without WebCodecs/MSE opus. On the engine route the paired
 * shift lives in the engine's trail target, not the schedule.
 *
 * 'stream': Publish #47 behavior (media tap, direct element as
 * fallback) — the visitor hears the voice ON Simli's returned
 * stream, the same stream that carries the video: one clock, the
 * architecture Simli's own reference integration and demos use
 * (docs.simli.com: the SDK "plays the avatar's lip-synced video
 * and voice" from that stream). Reachable instantly as a kill
 * switch in both directions: add ?pairedAudible=stream or
 * ?pairedAudible=local to the demo URL (or set the 'paired-audible'
 * storage key) to A/B the two structures on the same device in the
 * same sitting.
 *
 * PLATFORM SPLIT (2026-12-11 — Ron's Simli-demo comparison): the
 * local-first default above was bought for ONE platform property —
 * Android's voice-communication classification of WebRTC playout
 * while the mic is live, proven repeatedly on Ron's Fold. Desktop
 * browsers have no such classification, and on desktop the local
 * path's costs showed up instead: session records from Ron's
 * laptop tests carry the blob engine's catch-up signature (rate
 * witness 1.02–1.11×, buffer draining to trail=0.00 at phrase
 * ends — the clipping he hears) and its frozen-element wedge,
 * while Simli's own demos (same stream architecture, one clock)
 * play clean. So the DEFAULT is now platform-split via
 * pairedAudiblePlatformFallback: Android keeps 'local' exactly as
 * before; every other platform defaults to 'stream'. The URL
 * parameter and the stored preference still win over the platform
 * default in both directions — the kill switches are untouched.
 */
export type PairedAudibleMode = "local" | "stream";

export const PAIRED_AUDIBLE_STORAGE_KEY = "paired-audible";
export const PAIRED_AUDIBLE_PARAM = "pairedAudible";

const asMode = (value: string | null | undefined): PairedAudibleMode | null =>
  value === "local" || value === "stream" ? value : null;

/**
 * The platform default when neither the URL nor storage speaks:
 * 'local' on Android (the only platform where the stream path's
 * audio classification is a proven defect — see the header), and
 * 'stream' everywhere else (Simli's reference single-stream
 * architecture; no second clock, no local engine in the heard
 * chain). An absent/unknown UA takes the stream default: the
 * classification risk is Android-specific and named in the UA.
 */
export function pairedAudiblePlatformFallback(
  userAgent: string | null | undefined,
): PairedAudibleMode {
  return userAgent && /Android/i.test(userAgent) ? "local" : "stream";
}

/**
 * Resolve the mode for a session: the URL parameter wins (a support
 * link can pin the structure), then the stored preference, then the
 * platform fallback (the two-argument form keeps the conservative
 * local-first library default). Anything unrecognized falls through.
 */
export function resolvePairedAudibleMode(
  search: string | null | undefined,
  stored: string | null | undefined,
  fallback: PairedAudibleMode = "local",
): PairedAudibleMode {
  let fromParam: string | null = null;
  if (search) {
    try {
      fromParam = new URLSearchParams(search).get(PAIRED_AUDIBLE_PARAM);
    } catch {
      fromParam = null;
    }
  }
  return asMode(fromParam) ?? asMode(stored) ?? fallback;
}

/**
 * Which engine carries the LOCAL path's audible voice (voice-only
 * sessions, replay, and local-mode paired chunks) — the
 * volume-speaker fix (2026-11-14, Ron's fifth report), re-pointed
 * by Publish #54.
 *
 * 'blob' (the default since #54): the blob/file media-element
 * engine (lib/blobElementPlayout.ts) — a plain media element
 * playing whole WebM files (one object URL per sealed segment),
 * no WebAudio graph and no MediaSource in the heard chain. The
 * MSE engine's stall-recovery ladder went 0-for-7 in the #53
 * phone retest (7 stalls, 0 recoveries, every stalled session
 * flipping to the sink and taking the hardware volume keys with
 * it); the #53 report's own named trigger — stalls ≫ recoveries
 * — retired MediaSource from the default path. Still
 * feature-detected per session: a platform without WebCodecs
 * opus falls back to 'sink' behaviour automatically.
 *
 * 'element': the MediaSource media-element engine
 * (lib/mediaElementPlayout.ts) — kept reachable ONLY as the
 * explicit A/B opt-in ?heardEngine=element (or the stored
 * 'heard-engine' preference), never as a default or a fallback.
 *
 * 'sink': Publish #48 behaviour — the WebAudio graph into the
 * MediaStreamDestination media sink. Kept as the A/B switch for
 * the phone retest: ?heardEngine=sink restores the exact #48
 * structure without touching the paired-mode switch above.
 */
export type HeardEngine = "blob" | "element" | "sink";

export const HEARD_ENGINE_STORAGE_KEY = "heard-engine";
export const HEARD_ENGINE_PARAM = "heardEngine";

const asEngine = (value: string | null | undefined): HeardEngine | null =>
  value === "blob" || value === "element" || value === "sink" ? value : null;

export function resolveHeardEngine(
  search: string | null | undefined,
  stored: string | null | undefined,
): HeardEngine {
  let fromParam: string | null = null;
  if (search) {
    try {
      fromParam = new URLSearchParams(search).get(HEARD_ENGINE_PARAM);
    } catch {
      fromParam = null;
    }
  }
  return asEngine(fromParam) ?? asEngine(stored) ?? "blob";
}
