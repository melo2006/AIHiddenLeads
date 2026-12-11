// Speaker-output selection for Aspen's audible voice (2026-11-09).
//
// Why this exists: in a moving-avatar (Simli) call the ONLY audible output
// is the Simli <audio> element, fed by a WebRTC/LiveKit stream. Android
// Chrome classifies that stream as voice-communication (call) audio while
// the microphone is live, so her voice can come out of the EARPIECE even
// though the same phone plays ordinary media through the loudspeaker.
// The voice-only path already plays through an HTMLAudioElement media
// sink (see mediaSink.ts), which the media channel governs.
//
// What the platform actually offers a web page:
//  - HTMLMediaElement.setSinkId(deviceId) — retargets ONE media element
//    to an enumerated "audiooutput" device. This is the only lever that
//    reaches both audible elements here (the Simli element and the local
//    media-sink element). Support is runtime-detected, never assumed:
//    legacy in-repo widgets (VoiceAgentWidget) excluded Android outright
//    because setSinkId cannot override Android's call-audio routing while
//    a mic capture is live — the call may succeed and Android may still
//    keep the call route. We therefore do NOT blanket-exclude Android
//    (desktop Chrome and newer Android builds do honour it for media
//    elements), but a selection is only reported applied when setSinkId
//    actually resolves, and the phone test remains the ground truth.
//  - AudioContext.setSinkId — newer Chrome only; it would govern the
//    ctx.destination fallback for local playback (and the paired path's
//    silent caption clock, gain 0). GeminiConversation applies the chosen
//    device there too when the method exists, as a best-effort extra.
//  - enumerateDevices() kind "audiooutput" — device labels are empty
//    strings until microphone permission has been granted, so callers
//    enumerate after the call's getUserMedia, never before.
//
// Classification is deliberately conservative (the legacy Retell widget
// defaulted every unknown label to "earpiece", inventing routes that may
// not exist): a label we cannot classify stays "unknown" and the menu
// shows the device's own label as-is. The two well-known pseudo devices
// are the only exceptions: "default" is the platform default output
// (offered as Loudspeaker when no explicit speaker is listed, matching
// the legacy widgets' fallback) and "communications" is the active call
// route on Windows/ChromeOS (offered as Phone earpiece ONLY when its
// label does not identify a concrete device — when it names one, e.g.
// "Communications - Headphones (Flex 800)", the row keeps that device's
// own kind; dressing a desktop headset endpoint as a phone "Earpiece"
// mislabels it, Ron's screenshot, 2026-12-11).
//
// NOTHING in this module persists a choice. The output route is
// session-scoped state in GeminiConversation: a persisted audio setting
// is exactly what caused the 2026-11-09 hold-to-talk incident, and this
// feature must not create the speaker-side equivalent.

export type SpeakerOutputKind = "speaker" | "earpiece" | "bluetooth" | "headset" | "unknown";

export interface SpeakerOutputDevice {
  deviceId: string;
  /** The device's own label (may be "" before mic permission). */
  label: string;
  kind: SpeakerOutputKind;
}

/** Minimal structural shape so tests can pass plain objects. */
export interface AudioOutputLike {
  deviceId: string;
  kind: string;
  label?: string;
}

export function classifySpeakerOutputLabel(label: string): SpeakerOutputKind {
  const l = (label || "").toLowerCase();
  if (/bluetooth|airpod|beats|pixel buds|galaxy buds|\bbuds\b|wireless/.test(l)) return "bluetooth";
  if (/headset|headphone|earbud|in-ear|over-ear/.test(l)) return "headset";
  if (/earpiece|handset|receiver/.test(l)) return "earpiece";
  if (/speaker|loudspeaker|speakerphone|built.?in speaker|external speaker/.test(l)) return "speaker";
  return "unknown";
}

export function toSpeakerOutputDevices(devices: readonly AudioOutputLike[]): SpeakerOutputDevice[] {
  const seen = new Set<string>();
  const out: SpeakerOutputDevice[] = [];
  for (const device of devices) {
    if (device.kind !== "audiooutput" || !device.deviceId || seen.has(device.deviceId)) continue;
    seen.add(device.deviceId);
    out.push({ deviceId: device.deviceId, label: (device.label || "").trim(), kind: classifySpeakerOutputLabel(device.label || "") });
  }
  return out;
}

/** Runtime feature detection: can a media element be retargeted at all? */
export function mediaSetSinkIdSupported(): boolean {
  return (
    typeof HTMLMediaElement !== "undefined" &&
    typeof (HTMLMediaElement.prototype as unknown as { setSinkId?: unknown }).setSinkId === "function"
  );
}

export function audioContextSetSinkIdSupported(ctx: unknown): boolean {
  return !!ctx && typeof (ctx as { setSinkId?: unknown }).setSinkId === "function";
}

type SinkElement = { setSinkId?: (deviceId: string) => Promise<void> };

/**
 * Apply a sink selection to one media element. Returns true only when the
 * element exposes setSinkId AND the call resolves — a rejection (device
 * unplugged, unsupported sink) is a honest false, never a silent success.
 * deviceId "" resets the element to the platform default output.
 */
export async function applySinkIdToElement(element: SinkElement | null | undefined, deviceId: string): Promise<boolean> {
  if (!element || typeof element.setSinkId !== "function") return false;
  try {
    await element.setSinkId(deviceId);
    return true;
  } catch {
    return false;
  }
}

export async function listSpeakerOutputs(): Promise<{ devices: SpeakerOutputDevice[]; canSelect: boolean }> {
  const canSelect = mediaSetSinkIdSupported();
  try {
    const all = (await navigator.mediaDevices?.enumerateDevices?.()) ?? [];
    return { devices: toSpeakerOutputDevices(all), canSelect };
  } catch {
    return { devices: [], canSelect };
  }
}

/**
 * Phone-normal pick (owner's rule, 2026-11-09): Bluetooth when a
 * Bluetooth/headset output is present, otherwise the loudspeaker.
 * Returns null when no selectable device can be identified, in which
 * case the session keeps the platform route. This is the ANDROID
 * session-start rule (see sessionStartOutputDeviceId) — a phone with
 * a headset connected is expected to use it. It must NOT be applied
 * on desktop: there the same preference silently overrode the OS
 * default output (Ron's laptop, 2026-12-11 — Sara spoke into his
 * unworn Bluetooth headset while Windows' default was the speakers,
 * and he heard nothing until he picked the speakers by hand).
 */
export function pickDefaultSpeakerOutput(devices: readonly SpeakerOutputDevice[]): SpeakerOutputDevice | null {
  return (
    devices.find((d) => d.kind === "bluetooth" || d.kind === "headset") ??
    devices.find((d) => d.kind === "speaker") ??
    devices.find((d) => d.deviceId === "default") ??
    null
  );
}

/** Android test on a user-agent string — the same basis the paired
 * playout platform split uses (lib/pairedAudible.ts). */
export function isAndroidUserAgent(userAgent: string | null | undefined): boolean {
  return !!userAgent && /Android/i.test(userAgent);
}

/**
 * The sink a session starts on when the visitor has not chosen an
 * output in this session. Returns the deviceId to apply — where ""
 * is the platform/system-default route — or null to apply nothing.
 *
 * Non-Android (desktop, iOS, unknown UA): the SYSTEM DEFAULT, "".
 * The visitor hears whatever the OS/browser reports as the default
 * output (the laptop speakers, or Bluetooth when the SYSTEM is
 * connected to it), and because no element is pinned to a concrete
 * device, the route follows the OS default if it changes mid-session.
 * "" is applied explicitly rather than left alone so a sink an
 * earlier in-page session left on the shared elements (the avatar
 * handle remembers its last-applied sink and re-applies it at start)
 * is cleared back to the system default instead of silently routing
 * the new session to a stale device.
 *
 * Android: unchanged phone-normal behaviour — the
 * pickDefaultSpeakerOutput device when one is identified, else null
 * (apply nothing; the session keeps the platform route, exactly as
 * before this split existed).
 */
export function sessionStartOutputDeviceId(
  devices: readonly SpeakerOutputDevice[],
  userAgent: string | null | undefined,
): string | null {
  if (isAndroidUserAgent(userAgent)) return pickDefaultSpeakerOutput(devices)?.deviceId ?? null;
  return "";
}

export type SpeakerMenuSynthetic = "loudspeaker" | "earpiece" | "platform" | "mute" | "bluetoothFallback";

export interface SpeakerMenuOption {
  id: string;
  /** Set for real device options; undefined for the platform/mute rows. */
  deviceId?: string;
  kind: SpeakerOutputKind | "platform" | "mute";
  /** Synthetic rows are translated by the component; raw device labels are shown as-is. */
  synthetic?: SpeakerMenuSynthetic;
  /**
   * The device's own OS-exposed name (e.g. "Speakers (Realtek)"), for EVERY
   * device row — the component shows it as the row's primary label so two
   * outputs of the same kind are distinguishable by name, not just by an
   * identical icon. Suppressed for the "default" / "communications" pseudo
   * devices, whose browser-given names ("Default", "Communications") would
   * confuse a visitor; those rows fall back to the plain kind word.
   */
  rawLabel?: string;
  /**
   * Duplicate disambiguation: when 2+ device rows would otherwise present
   * the SAME primary label (same kind and same/no OS name), duplicateCount
   * is the size of that group and duplicateIndex this row's 1-based place
   * in it, so the component can number them ("Speakerphone 1", "… 2").
   * duplicateCount is 1 (and index 1) when the row is unique.
   */
  duplicateIndex: number;
  duplicateCount: number;
  selected: boolean;
}

/**
 * Build the speaker menu rows. With selectable devices, every enumerated
 * output appears exactly once: the identified speaker is "Loudspeaker",
 * the identified earpiece (or the "communications" pseudo device) is
 * "Phone earpiece", Bluetooth/headset devices keep their own labels, and
 * unknown devices are listed by their own label — never renamed into a
 * route they may not be. Without selectable outputs the menu is honest:
 * the current platform route ("Phone default (video sound)") plus Mute.
 * Mute is always the last row; the component renders the separator.
 */
export function buildSpeakerMenuOptions(input: {
  devices: readonly SpeakerOutputDevice[];
  canSelect: boolean;
  selectedDeviceId: string | null;
  muted: boolean;
}): SpeakerMenuOption[] {
  const { devices, canSelect, selectedDeviceId, muted } = input;
  const options: SpeakerMenuOption[] = [];
  if (canSelect && devices.length > 0) {
    const speakerId = devices.find((d) => d.kind === "speaker")?.deviceId ?? devices.find((d) => d.deviceId === "default")?.deviceId;
    // The communications pseudo device takes the earpiece slot only
    // when its label identifies nothing concrete (kind "unknown"): a
    // communications endpoint that names a headset/speaker keeps its
    // own kind below instead of wearing the phone's "Earpiece" label.
    const earpieceId = devices.find((d) => d.kind === "earpiece")?.deviceId ?? devices.find((d) => d.deviceId === "communications" && d.kind === "unknown")?.deviceId;
    for (const device of devices) {
      // No explicit selection (selectedDeviceId null) means the
      // system-default route is in force — the route the "default"
      // pseudo device represents — so that row carries the checkmark
      // when it is enumerated. An explicit device selection (or the
      // Android phone-normal pick) names its own row instead.
      const selected = !muted && (selectedDeviceId === device.deviceId || (selectedDeviceId === null && device.deviceId === "default"));
      // The OS name is the row's primary label whenever the platform
      // exposes one — except on the pseudo devices, whose browser names
      // ("Default" / "Communications") are jargon, not device names.
      const rawLabel = device.deviceId === "default" || device.deviceId === "communications" ? undefined : device.label || undefined;
      if (device.deviceId === speakerId) {
        options.push({ id: `device:${device.deviceId}`, deviceId: device.deviceId, kind: "speaker", synthetic: "loudspeaker", rawLabel, duplicateIndex: 1, duplicateCount: 1, selected });
      } else if (device.deviceId === earpieceId) {
        options.push({ id: `device:${device.deviceId}`, deviceId: device.deviceId, kind: "earpiece", synthetic: "earpiece", rawLabel, duplicateIndex: 1, duplicateCount: 1, selected });
      } else if (device.kind === "bluetooth" || device.kind === "headset") {
        options.push({
          id: `device:${device.deviceId}`,
          deviceId: device.deviceId,
          kind: device.kind,
          rawLabel,
          synthetic: device.label ? undefined : "bluetoothFallback",
          duplicateIndex: 1,
          duplicateCount: 1,
          selected,
        });
      } else {
        options.push({ id: `device:${device.deviceId}`, deviceId: device.deviceId, kind: device.kind, rawLabel, duplicateIndex: 1, duplicateCount: 1, selected });
      }
    }
    // Number rows whose presented identity (kind + OS name) collides, so
    // two same-kind outputs with no distinguishing name still read as two
    // different choices ("Speakerphone 1" / "Speakerphone 2").
    const groups = new Map<string, SpeakerMenuOption[]>();
    for (const option of options) {
      const key = `${option.synthetic ?? option.kind}|${option.rawLabel ?? ""}`;
      const group = groups.get(key) ?? [];
      group.push(option);
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      group.forEach((option, index) => {
        option.duplicateIndex = index + 1;
        option.duplicateCount = group.length;
      });
    }
  } else {
    options.push({ id: "platform", kind: "platform", synthetic: "platform", duplicateIndex: 1, duplicateCount: 1, selected: !muted && selectedDeviceId === null });
  }
  options.push({ id: "mute", kind: "mute", synthetic: "mute", duplicateIndex: 1, duplicateCount: 1, selected: muted });
  return options;
}
