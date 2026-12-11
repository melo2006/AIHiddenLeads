// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { forwardRef, useImperativeHandle } from 'react';
import { act, cleanup, render, waitFor, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applySinkIdToElement,
  buildSpeakerMenuOptions,
  classifySpeakerOutputLabel,
  pickDefaultSpeakerOutput,
  sessionStartOutputDeviceId,
  toSpeakerOutputDevices,
  type SpeakerOutputDevice,
} from '@/lib/speakerOutput';
import GeminiConversation from '@/components/GeminiConversation';

const devices: SpeakerOutputDevice[] = [
  { deviceId: 'spk1', label: 'Built-in Speaker', kind: 'speaker' },
  { deviceId: 'ear1', label: 'Earpiece', kind: 'earpiece' },
  { deviceId: 'bt1', label: 'Pixel Buds', kind: 'bluetooth' },
  { deviceId: 'usb1', label: 'USB Sound Card', kind: 'unknown' },
];

describe('speaker output helpers', () => {
  it('classifies labels conservatively — unknown stays unknown, never invented as earpiece', () => {
    expect(classifySpeakerOutputLabel('Built-in Speaker')).toBe('speaker');
    expect(classifySpeakerOutputLabel('Loudspeaker')).toBe('speaker');
    expect(classifySpeakerOutputLabel('Earpiece')).toBe('earpiece');
    expect(classifySpeakerOutputLabel('Bluetooth Headset')).toBe('bluetooth');
    expect(classifySpeakerOutputLabel('AirPods Pro')).toBe('bluetooth');
    expect(classifySpeakerOutputLabel('USB Sound Card')).toBe('unknown');
    expect(classifySpeakerOutputLabel('')).toBe('unknown');
  });

  it('keeps only audiooutput devices, deduped, with their labels', () => {
    const mapped = toSpeakerOutputDevices([
      { deviceId: 'a', kind: 'audiooutput', label: 'Built-in Speaker' },
      { deviceId: 'a', kind: 'audiooutput', label: 'Built-in Speaker' },
      { deviceId: 'mic1', kind: 'audioinput', label: 'Mic' },
      { deviceId: 'b', kind: 'audiooutput', label: '' },
    ]);
    expect(mapped.map(d => d.deviceId)).toEqual(['a', 'b']);
    expect(mapped[1].kind).toBe('unknown');
  });

  it('menu with selectable devices: Loudspeaker, Phone earpiece, Bluetooth/headset + unknown by their own labels, then Mute', () => {
    const options = buildSpeakerMenuOptions({ devices, canSelect: true, selectedDeviceId: 'spk1', muted: false });
    expect(options.map(o => o.id)).toEqual(['device:spk1', 'device:ear1', 'device:bt1', 'device:usb1', 'mute']);
    expect(options[0].synthetic).toBe('loudspeaker');
    expect(options[0].selected).toBe(true);
    expect(options[1].synthetic).toBe('earpiece');
    expect(options[2].rawLabel).toBe('Pixel Buds');
    expect(options[3].rawLabel).toBe('USB Sound Card');
    expect(options[4].kind).toBe('mute');
    // A muted session checkmarks Mute, never a device.
    const mutedOptions = buildSpeakerMenuOptions({ devices, canSelect: true, selectedDeviceId: 'spk1', muted: true });
    expect(mutedOptions.find(o => o.kind === 'mute')?.selected).toBe(true);
    expect(mutedOptions[0].selected).toBe(false);
  });

  it('every device row carries its OS name (the two-identical-speakers fix), pseudo devices do not', () => {
    const options = buildSpeakerMenuOptions({ devices, canSelect: true, selectedDeviceId: null, muted: false });
    // Speaker and earpiece rows used to DROP the OS name, so two different
    // speakers both read as the same word/icon. Now every row carries it.
    expect(options[0].rawLabel).toBe('Built-in Speaker');
    expect(options[1].rawLabel).toBe('Earpiece');
    // The "default" / "communications" pseudo devices keep their browser
    // jargon names OUT of the menu — those rows use the plain kind word.
    const pseudo = buildSpeakerMenuOptions({
      devices: [
        { deviceId: 'default', label: 'Default', kind: 'unknown' },
        { deviceId: 'communications', label: 'Communications', kind: 'unknown' },
      ],
      canSelect: true, selectedDeviceId: null, muted: false,
    });
    expect(pseudo[0].rawLabel).toBeUndefined();
    expect(pseudo[1].rawLabel).toBeUndefined();
  });

  it('same-kind duplicates are flagged for numbering so identical rows stay distinguishable', () => {
    const twoSpeakers: SpeakerOutputDevice[] = [
      { deviceId: 'spk1', label: '', kind: 'speaker' },
      { deviceId: 'spk2', label: '', kind: 'unknown' },
      { deviceId: 'spk3', label: 'Speakers', kind: 'unknown' },
      { deviceId: 'spk4', label: 'Speakers', kind: 'unknown' },
    ];
    const options = buildSpeakerMenuOptions({ devices: twoSpeakers, canSelect: true, selectedDeviceId: null, muted: false });
    // spk1 is the identified speaker (synthetic loudspeaker, no name);
    // spk2 is an unnamed unknown — different identity groups, no numbering.
    expect(options[0].duplicateCount).toBe(1);
    expect(options[1].duplicateCount).toBe(1);
    // spk3/spk4 share kind AND name → numbered 1 and 2.
    expect(options[2].duplicateCount).toBe(2);
    expect(options[2].duplicateIndex).toBe(1);
    expect(options[3].duplicateCount).toBe(2);
    expect(options[3].duplicateIndex).toBe(2);
  });

  it('menu without selectable outputs is honest: Phone default (video sound) + Mute only', () => {
    for (const input of [
      { devices: [] as SpeakerOutputDevice[], canSelect: false },
      { devices, canSelect: false },
      { devices: [] as SpeakerOutputDevice[], canSelect: true },
    ]) {
      const options = buildSpeakerMenuOptions({ ...input, selectedDeviceId: null, muted: false });
      expect(options.map(o => o.id)).toEqual(['platform', 'mute']);
      expect(options[0].synthetic).toBe('platform');
      expect(options[0].selected).toBe(true);
    }
  });

  it('default pick prefers Bluetooth, then the loudspeaker, then the platform default device', () => {
    expect(pickDefaultSpeakerOutput(devices)?.deviceId).toBe('bt1');
    expect(pickDefaultSpeakerOutput(devices.filter(d => d.kind !== 'bluetooth'))?.deviceId).toBe('spk1');
    expect(pickDefaultSpeakerOutput([{ deviceId: 'default', label: '', kind: 'unknown' }])?.deviceId).toBe('default');
    expect(pickDefaultSpeakerOutput([{ deviceId: 'usb1', label: 'USB Sound Card', kind: 'unknown' }])).toBeNull();
    expect(pickDefaultSpeakerOutput([])).toBeNull();
  });

  it('session-start sink: desktop starts on the SYSTEM DEFAULT even with a Bluetooth headset connected (Ron, 2026-12-11)', () => {
    const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
    // The regression: the phone-normal pick sent the session to the
    // connected-but-unworn headset (bt1) although the OS default was
    // the speakers. Desktop now applies "" — the system-default
    // route — no matter what else is connected.
    expect(sessionStartOutputDeviceId(devices, windows)).toBe('');
    expect(sessionStartOutputDeviceId([], windows)).toBe('');
    expect(sessionStartOutputDeviceId(devices, undefined)).toBe('');
    expect(sessionStartOutputDeviceId(devices, null)).toBe('');
    expect(sessionStartOutputDeviceId(devices, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15')).toBe('');
  });

  it('session-start sink: Android keeps the phone-normal pick, unchanged', () => {
    const android = 'Mozilla/5.0 (Linux; Android 14; SM-F946B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
    expect(sessionStartOutputDeviceId(devices, android)).toBe('bt1');
    expect(sessionStartOutputDeviceId(devices.filter(d => d.kind !== 'bluetooth'), android)).toBe('spk1');
    // No identifiable device → apply nothing (the platform route stands).
    expect(sessionStartOutputDeviceId([{ deviceId: 'usb1', label: 'USB Sound Card', kind: 'unknown' }], android)).toBeNull();
    expect(sessionStartOutputDeviceId([], android)).toBeNull();
  });

  it("Ron's Windows laptop (2026-12-11 screenshot): the communications pseudo device is the trap — and it is not an \"Earpiece\"", () => {
    // The exact enumeration from Ron's homepage-Aspen screenshot, in
    // order, classified the way toSpeakerOutputDevices classifies the
    // real labels. The old session-start pick chose 'communications'
    // (its label classifies headset, and the phone-normal pick prefers
    // headset) — Windows' communications endpoint for his unworn
    // Flex 800 — and the menu dressed that row as "Earpiece".
    const ronLaptop: SpeakerOutputDevice[] = [
      { deviceId: 'default', label: 'Default - Speakers (Realtek(R) Audio)', kind: 'speaker' },
      { deviceId: 'communications', label: 'Communications - Headphones (Flex 800)', kind: 'headset' },
      { deviceId: 'bt-flex', label: 'Headphones (Flex 800)', kind: 'headset' },
      { deviceId: 'spk-realtek', label: 'Speakers (Realtek(R) Audio)', kind: 'speaker' },
    ];
    // What the old code picked — the conviction, kept as a pin.
    expect(pickDefaultSpeakerOutput(ronLaptop)?.deviceId).toBe('communications');
    // What a fresh desktop session now starts on: the system default.
    const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
    expect(sessionStartOutputDeviceId(ronLaptop, windows)).toBe('');
    // The menu: the checkmark sits on the system-default ("default")
    // row, and NO row wears the mobile "Earpiece" category — the
    // communications endpoint keeps its own headset kind.
    const options = buildSpeakerMenuOptions({ devices: ronLaptop, canSelect: true, selectedDeviceId: null, muted: false });
    expect(options.find(o => o.deviceId === 'default')?.selected).toBe(true);
    expect(options.some(o => o.synthetic === 'earpiece')).toBe(false);
    expect(options.find(o => o.deviceId === 'communications')?.kind).toBe('headset');
    expect(options.find(o => o.deviceId === 'communications')?.selected).toBe(false);
    // The physical speakers keep their own name (the row Ron picked by hand).
    expect(options.find(o => o.deviceId === 'spk-realtek')?.rawLabel).toBe('Speakers (Realtek(R) Audio)');
  });

  it('menu with no explicit selection checkmarks the "default" device row — the system-default route made visible', () => {
    const withDefault: SpeakerOutputDevice[] = [
      { deviceId: 'default', label: 'Default - Speakers (Realtek)', kind: 'speaker' },
      { deviceId: 'bt1', label: 'Pixel Buds', kind: 'bluetooth' },
    ];
    const options = buildSpeakerMenuOptions({ devices: withDefault, canSelect: true, selectedDeviceId: null, muted: false });
    expect(options.find(o => o.deviceId === 'default')?.selected).toBe(true);
    expect(options.find(o => o.deviceId === 'bt1')?.selected).toBe(false);
    // An explicit selection names its own row instead.
    const picked = buildSpeakerMenuOptions({ devices: withDefault, canSelect: true, selectedDeviceId: 'bt1', muted: false });
    expect(picked.find(o => o.deviceId === 'default')?.selected).toBe(false);
    expect(picked.find(o => o.deviceId === 'bt1')?.selected).toBe(true);
  });

  it('applySinkIdToElement calls setSinkId with the device and reports failure honestly', async () => {
    const ok = { setSinkId: vi.fn(async () => {}) };
    await expect(applySinkIdToElement(ok, 'spk1')).resolves.toBe(true);
    expect(ok.setSinkId).toHaveBeenCalledWith('spk1');
    const throwing = { setSinkId: vi.fn(async () => { throw new Error('gone'); }) };
    await expect(applySinkIdToElement(throwing, 'spk1')).resolves.toBe(false);
    await expect(applySinkIdToElement({}, 'spk1')).resolves.toBe(false);
    await expect(applySinkIdToElement(null, 'spk1')).resolves.toBe(false);
  });
});

// --- Component integration (harness mirrors conversation-interruption) ---

const mocks = vi.hoisted(() => ({
  clear: vi.fn(),
  pcm: vi.fn(() => true),
  invoke: vi.fn(async () => ({ data: { token: 'test', maxSeconds: 900 } })),
  playbackMuted: vi.fn(),
  setOutputDevice: vi.fn(async () => true),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
vi.mock('@/lib/voiceSessionAuth', () => ({ voiceSessionHeaders: async () => undefined }));
vi.mock('@/lib/campaignTracking', () => ({ campaignVisit: () => null, trackCampaignEvent: async () => {} }));
vi.mock('@/components/ai-elements/message', () => ({ Message: ({ children }: React.PropsWithChildren) => <div>{children}</div>, MessageContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>, MessageResponse: ({ children }: React.PropsWithChildren) => <div>{children}</div> }));
vi.mock('@/components/SimliAvatar', () => ({ SOUND_BLOCKED: 'blocked', isVideoStartFailure: () => false, default: forwardRef(function Avatar(_, ref) {
  useImperativeHandle(ref, () => ({ start: async () => true, activate: async () => {}, stop: vi.fn(), clear: mocks.clear, sendPcm24k: mocks.pcm, setPlaybackMuted: mocks.playbackMuted, setOutputDevice: mocks.setOutputDevice }));
  return null;
}) }));

class Socket {
  static OPEN = 1;
  static current: Socket | undefined;
  readyState = 1;
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose = null;
  onerror = null;
  send = vi.fn(); close = vi.fn();
  constructor() { Socket.current = this; }
  emit(message: object) { this.onmessage?.({ data: JSON.stringify(message) }); }
}
class Context {
  state = 'running'; currentTime = 0; sampleRate = 16000;
  destination = {};
  resume = async () => {}; suspend = async () => {}; close = async () => {};
  createMediaStreamSource = () => ({ connect: vi.fn() });
  createScriptProcessor = () => ({ connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: undefined });
  createBuffer = (_channels: number, count: number, rate: number) => ({ duration: count / rate, getChannelData: () => new Float32Array(count) });
  createBufferSource = () => ({ connect: vi.fn(), start: vi.fn(), stop: vi.fn(), buffer: null, onended: null });
  createGain = () => ({ gain: { value: 1 }, connect: vi.fn() });
}

const outputDevices = () => [
  { deviceId: 'spk1', kind: 'audiooutput', label: 'Built-in Speaker' },
  { deviceId: 'ear1', kind: 'audiooutput', label: 'Earpiece' },
  { deviceId: 'bt1', kind: 'audiooutput', label: 'Pixel Buds' },
  { deviceId: 'usb1', kind: 'audiooutput', label: 'USB Sound Card' },
];

async function startLiveConversation() {
  const view = render(<GeminiConversation compact autoStart consentOnOpen videoAvatar={{ enabled: true, provider: 'simli', faceId: 'test', position: 'bottom-right', size: 200, shape: 'square' }} />);
  await waitFor(() => expect(Socket.current?.onmessage).toBeTypeOf('function'));
  const socket = Socket.current;
  if (!socket) throw new Error('Call socket was not created');
  act(() => socket.emit({ type: 'ready' }));
  await waitFor(() => expect(view.getByRole('button', { name: 'Speaker output' })).toBeTruthy());
  return view;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  Socket.current = undefined;
  vi.clearAllMocks();
  delete (HTMLMediaElement.prototype as unknown as { setSinkId?: unknown }).setSinkId;
});

describe('speaker output menu (component)', () => {
  it('with selectable outputs: menu lists devices by NAME, Loudspeaker applies setSinkId via the avatar element, nothing is persisted', async () => {
    (HTMLMediaElement.prototype as unknown as { setSinkId: unknown }).setSinkId = vi.fn(async () => {});
    vi.stubGlobal('WebSocket', Socket); vi.stubGlobal('AudioContext', Context);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { addEventListener: vi.fn(), removeEventListener: vi.fn(), getUserMedia: async () => ({ getTracks: () => [{ stop: vi.fn() }], getAudioTracks: () => [] }), enumerateDevices: async () => outputDevices() } });
    const view = await startLiveConversation();
    // Session-start default (desktop UA in jsdom): the SYSTEM DEFAULT
    // route — "" is applied, NOT the connected Bluetooth headset
    // (the 2026-12-11 laptop defect: the phone-normal pick sent Sara
    // to Ron's unworn headset over his OS-default speakers).
    await waitFor(() => expect(mocks.setOutputDevice).toHaveBeenCalledWith(''));
    expect(mocks.setOutputDevice).not.toHaveBeenCalledWith('bt1');

    fireEvent.click(view.getByRole('button', { name: 'Speaker output' }));
    // Plain-words menu (2026-12-11): every row leads with the device's own
    // OS name as VISIBLE text — not an icon, not just an aria-label — with
    // the plain kind word under it. Two same-kind devices stay distinct.
    const speakerRow = view.getByRole('menuitemradio', { name: 'Built-in Speaker (Speakerphone)' });
    expect(speakerRow.textContent).toContain('Built-in Speaker');
    expect(speakerRow.textContent).toContain('Speakerphone');
    expect(view.getByRole('menuitemradio', { name: 'Earpiece' }).textContent).toContain('Earpiece');
    const budsRow = view.getByRole('menuitemradio', { name: 'Pixel Buds (Bluetooth)' });
    expect(budsRow.textContent).toContain('Pixel Buds');
    expect(budsRow.textContent).toContain('Bluetooth');
    expect(view.getByRole('menuitemradio', { name: 'USB Sound Card' })).toBeTruthy();
    // The route in force is the system default; this fixture enumerates
    // no "default" pseudo device, so no device row is checkmarked.
    expect(budsRow.getAttribute('aria-checked')).toBe('false');
    expect(speakerRow.getAttribute('aria-checked')).toBe('false');
    expect(view.getByRole('menuitemradio', { name: 'Mute' }).textContent).toContain('Mute');

    mocks.setOutputDevice.mockClear();
    const storedBefore = Object.keys(localStorage);
    fireEvent.click(speakerRow);
    await waitFor(() => expect(mocks.setOutputDevice).toHaveBeenCalledWith('spk1'));
    // Session-scoped only: selecting an output writes NOTHING to storage.
    expect(Object.keys(localStorage)).toEqual(storedBefore);
    for (const key of Object.keys(localStorage)) expect(key.toLowerCase()).not.toMatch(/speaker|output/);

    // Mute still mutes through the existing playback-mute path.
    fireEvent.click(view.getByRole('button', { name: 'Speaker output' }));
    expect(view.getByRole('menuitemradio', { name: 'Built-in Speaker (Speakerphone)' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(view.getByRole('menuitemradio', { name: 'Mute' }));
    expect(mocks.playbackMuted).toHaveBeenCalledWith(true);
    fireEvent.click(view.getByRole('button', { name: 'Speaker output' }));
    expect(view.getByRole('menuitemradio', { name: 'Mute' }).getAttribute('aria-checked')).toBe('true');
  });

  it('on Android the session-start default is unchanged: Bluetooth wins when connected (phone-normal rule)', async () => {
    (HTMLMediaElement.prototype as unknown as { setSinkId: unknown }).setSinkId = vi.fn(async () => {});
    vi.stubGlobal('WebSocket', Socket); vi.stubGlobal('AudioContext', Context);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-F946B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', mediaDevices: { addEventListener: vi.fn(), removeEventListener: vi.fn(), getUserMedia: async () => ({ getTracks: () => [{ stop: vi.fn() }], getAudioTracks: () => [] }), enumerateDevices: async () => outputDevices() } });
    const view = await startLiveConversation();
    await waitFor(() => expect(mocks.setOutputDevice).toHaveBeenCalledWith('bt1'));
    fireEvent.click(view.getByRole('button', { name: 'Speaker output' }));
    expect(view.getByRole('menuitemradio', { name: 'Pixel Buds (Bluetooth)' }).getAttribute('aria-checked')).toBe('true');
  });

  it('unnamed same-kind outputs are numbered in the menu so the rows are not identical', async () => {
    (HTMLMediaElement.prototype as unknown as { setSinkId: unknown }).setSinkId = vi.fn(async () => {});
    vi.stubGlobal('WebSocket', Socket); vi.stubGlobal('AudioContext', Context);
    Element.prototype.scrollIntoView = vi.fn();
    const unnamed = () => [
      { deviceId: 'spk1', kind: 'audiooutput', label: '' },
      { deviceId: 'spk2', kind: 'audiooutput', label: '' },
    ];
    vi.stubGlobal('navigator', { mediaDevices: { addEventListener: vi.fn(), removeEventListener: vi.fn(), getUserMedia: async () => ({ getTracks: () => [{ stop: vi.fn() }], getAudioTracks: () => [] }), enumerateDevices: async () => unnamed() } });
    const view = await startLiveConversation();
    fireEvent.click(view.getByRole('button', { name: 'Speaker output' }));
    // With empty labels both devices classify "unknown" and would present
    // identically — the duplicate numbering keeps them apart
    // ("Speaker output 1" / "Speaker output 2"), and neither row is a
    // bare icon: every row carries visible words.
    const rows = view.getAllByRole('menuitemradio');
    const deviceRows = rows.filter(r => r.getAttribute('aria-label') !== 'Mute');
    expect(deviceRows.length).toBe(2);
    for (const row of deviceRows) expect((row.textContent ?? '').trim().length).toBeGreaterThan(0);
    expect(deviceRows[0].textContent).not.toBe(deviceRows[1].textContent);
  });

  it('without selectable outputs: menu offers Phone default (video sound) + Mute and says why, with no dead Loudspeaker row', async () => {
    vi.stubGlobal('WebSocket', Socket); vi.stubGlobal('AudioContext', Context);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { addEventListener: vi.fn(), removeEventListener: vi.fn(), getUserMedia: async () => ({ getTracks: () => [{ stop: vi.fn() }], getAudioTracks: () => [] }), enumerateDevices: async () => [] } });
    const view = await startLiveConversation();
    fireEvent.click(view.getByRole('button', { name: 'Speaker output' }));
    expect(view.getByRole('menuitemradio', { name: 'Phone default (video sound)' })).toBeTruthy();
    expect(view.queryByRole('menuitemradio', { name: 'Loudspeaker' })).toBeNull();
    expect(view.getByText(/doesn't expose speaker selection/)).toBeTruthy();
    fireEvent.click(view.getByRole('menuitemradio', { name: 'Mute' }));
    expect(mocks.playbackMuted).toHaveBeenCalledWith(true);
  });
});

// Menu rendering regression (2026-12-11, Ron's Chrome-vs-Edge
// screenshots): the chooser menu renders INSIDE the .voice-controls
// transport row, and two pieces of row styling leaked into it —
// (1) the row's blanket Tailwind descendant variants ([&_button] /
// [&_span]) forced the menu's rows into centred flex columns with
// 10px truncated labels (the staggered Edge screenshot), and
// (2) index.css's small-viewport rule `.voice-controls span
// { display:none }` erased the labels entirely in any window
// ≤1024px wide or ≤700px tall (the bare-icons Chrome screenshot,
// same window size also hid the demo's sales-action buttons).
// These pins hold the scoping that fixed both: row styling targets
// ONLY .aspen-transport-btn, and the sales actions hide only at
// phone width.
describe('speaker menu — transport-row styling stays out of the menu (source pins)', () => {
  const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
  const conversation = read('../components/GeminiConversation.tsx');
  const css = read('../index.css');
  const rowStart = conversation.indexOf('className="voice-controls flex w-full min-w-0 flex-nowrap');
  const row = conversation.slice(rowStart, conversation.indexOf('const landscapeControlRow', rowStart));

  it('the transport row scopes its descendant variants to .aspen-transport-btn only', () => {
    expect(rowStart).toBeGreaterThan(-1);
    expect(row).toContain('[&_.aspen-transport-btn]:flex-col');
    expect(row).toContain('[&_.aspen-transport-btn_span]:truncate');
    expect(row).not.toContain('[&_button]:');
    expect(row).not.toContain('[&_span]:');
  });

  it('every transport <Button> carries the marker; the menu row buttons never do', () => {
    // Marker occurrences: 12 row variants + the buttons' classNames.
    expect((row.match(/aspen-transport-btn/g) ?? []).length).toBeGreaterThanOrEqual(20);
    const menuStart = row.indexOf('speakerMenuOpen &&');
    // The menu's own rows are raw <button>s; the next <Button after
    // the menu (Replay) ends the slice.
    const menu = row.slice(menuStart, row.indexOf('<Button', menuStart));
    expect(menu).toContain('role="menu"');
    // Menu rows keep their own left-justified layout: full-width flex
    // rows, icon + label side by side (never the transport column).
    expect(menu).toContain('flex min-h-[52px] w-full items-center gap-3');
    expect(menu).not.toContain('aspen-transport-btn');
  });

  it('index.css hides labels only on transport buttons, never blanket .voice-controls spans', () => {
    expect(css).toContain('.aspen-person-shell .voice-controls .aspen-transport-btn span { display: none; }');
    expect(css).not.toContain('.aspen-person-shell .voice-controls span { display: none; }');
    expect(css).not.toContain('.aspen-person-shell .voice-controls button {');
  });

  it('the sales actions hide only under the phone-width (639px) media block', () => {
    const ruleAt = css.indexOf('.aspen-person-shell .aspen-sales-actions { display: none; }');
    expect(ruleAt).toBeGreaterThan(-1);
    const mediaAt = css.lastIndexOf('@media (max-width: 639px)', ruleAt);
    expect(mediaAt).toBeGreaterThan(-1);
    // No other @media block opens between the 639 block and the rule.
    expect(css.slice(mediaAt, ruleAt)).not.toContain('@media (max-width: 1024px)');
  });

  it('the Tap-for-sound pill hides itself once the terminal clock demonstrably advances', () => {
    // Dec 11: the pill only cleared via the tap path (primeSound), so a
    // start the stall ladder healed on its own kept the pill on screen
    // for the whole audible call. The self-heal watcher must poll the
    // startup probe while the pill is up in a live session and clear
    // it — with the same 'healed' stamp — only when the clock is past
    // the baseline AND still moving between samples.
    const watcherAt = conversation.indexOf('Self-heal watcher for the pill');
    expect(watcherAt).toBeGreaterThan(-1);
    const watcher = conversation.slice(watcherAt, conversation.indexOf('Acquisition-time track check', watcherAt));
    expect(watcher).toContain('if (!soundBlocked || phase !== "live") return;');
    expect(watcher).toContain('startupWatchRef.current.advanced(probe)');
    expect(watcher).toContain('clock > lastClock');
    expect(watcher).toContain('setSoundBlocked(false)');
    expect(watcher).toContain("stampStartupDiag('healed', 'advancing', true)");
  });
});
