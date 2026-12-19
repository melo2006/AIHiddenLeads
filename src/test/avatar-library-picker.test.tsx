import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AvatarLibraryGrid from "@/components/AvatarLibraryGrid";
import AvatarSettings from "@/components/AvatarSettings";
import {
  ASPEN_FACE_ID,
  EXECUTIVE_D_FACE_ID,
  FRANK_FACE_ID,
  LATINA_FACE_ID,
  MIDDLE_AGED_PRO_FACE_ID,
  TONY_FACE_ID,
} from "@/lib/avatarLibrary";
import { DEFAULT_VIDEO_AVATAR, type VideoAvatar } from "../../supabase/functions/_shared/video-avatar";

// Isolate the picker wiring: the live Simli/Gemini surfaces and the clone
// panel are not what is under test here.
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: vi.fn(async () => ({ data: { unlocked: false }, error: null })) } },
}));
vi.mock("@/components/SimliAvatar", () => ({ default: () => null }));
vi.mock("@/components/GeminiConversation", () => ({ default: () => null }));
vi.mock("@/components/VoiceClonePanel", () => ({ default: () => null }));

// jsdom has no ResizeObserver; AvatarDevicePreview requires one.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

afterEach(() => cleanup());

const tileButtons = () => screen.getAllByRole("button", { name: /^Choose face / });

describe("AvatarLibraryGrid", () => {
  it("renders our models first, in library order, with the selected tile pressed", () => {
    render(<AvatarLibraryGrid selectedFaceId={ASPEN_FACE_ID} onPickLibrary={vi.fn()} />);
    const labels = tileButtons().slice(0, 8).map((b) => b.getAttribute("aria-label"));
    expect(labels).toEqual([
      "Choose face Aspen",
      "Choose face Frank",
      "Choose face Tony",
      "Choose face Monica",
      "Choose face Denise",
      "Choose face Andy",
      "Choose face Daniel",
      "Choose face Sara",
    ]);
    expect(screen.getByRole("button", { name: "Choose face Aspen" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Choose face Frank" })).toHaveAttribute("aria-pressed", "false");
  });

  it("hands the picked library entry to the caller", () => {
    const onPick = vi.fn();
    render(<AvatarLibraryGrid selectedFaceId={ASPEN_FACE_ID} onPickLibrary={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose face Frank" }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick.mock.calls[0][0]).toMatchObject({ faceId: FRANK_FACE_ID, label: "Frank", suggestedName: "Frank", matchedVoice: "Schedar" });
  });
});

describe("AvatarSettings — library pick wiring", () => {
  function renderSettings() {
    const onChange = vi.fn();
    const onVoiceChange = vi.fn();
    const onNameChange = vi.fn();
    const value: VideoAvatar = { ...DEFAULT_VIDEO_AVATAR, enabled: true };
    render(
      <AvatarSettings
        value={value}
        onChange={onChange}
        voice="Kore"
        onVoiceChange={onVoiceChange}
        name="Aspen"
        onNameChange={onNameChange}
      />,
    );
    return { onChange, onVoiceChange, onNameChange };
  }

  it("picking Frank sets the face, applies Schedar and pre-fills the name Frank", () => {
    const { onChange, onVoiceChange, onNameChange } = renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Choose face Frank" }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ faceId: FRANK_FACE_ID }));
    expect(onVoiceChange).toHaveBeenCalledWith("Schedar");
    expect(onNameChange).toHaveBeenCalledWith("Frank");
  });

  it("picking Monica sets face + matched voice and pre-fills the name Monica", () => {
    const { onChange, onVoiceChange, onNameChange } = renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Choose face Monica" }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ faceId: LATINA_FACE_ID }));
    expect(onVoiceChange).toHaveBeenCalledWith("Sulafat");
    expect(onNameChange).toHaveBeenCalledWith("Monica");
  });

  it("picking Andy sets face + matched voice AND his settled name", () => {
    const { onChange, onVoiceChange, onNameChange } = renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Choose face Andy" }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ faceId: EXECUTIVE_D_FACE_ID }));
    expect(onVoiceChange).toHaveBeenCalledTimes(1);
    expect(onNameChange).toHaveBeenCalledWith("Andy");
  });

  it("picking Daniel sets face + matched voice AND his settled name", () => {
    const { onChange, onVoiceChange, onNameChange } = renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Choose face Daniel" }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ faceId: MIDDLE_AGED_PRO_FACE_ID }));
    expect(onVoiceChange).toHaveBeenCalledWith("Rasalgethi");
    expect(onNameChange).toHaveBeenCalledWith("Daniel");
  });

  it("picking Tony sets the face, applies Schedar + his name, and selects his cloned voice with the live-voice toggle", () => {
    const onChange = vi.fn();
    const onVoiceChange = vi.fn();
    const onNameChange = vi.fn();
    const onClonedVoiceSelectedChange = vi.fn();
    const onElevenLabsLiveVoiceChange = vi.fn();
    const value: VideoAvatar = { ...DEFAULT_VIDEO_AVATAR, enabled: true };
    render(
      <AvatarSettings
        value={value}
        onChange={onChange}
        voice="Kore"
        onVoiceChange={onVoiceChange}
        name="Aspen"
        onNameChange={onNameChange}
        clonedVoiceSelected={false}
        onClonedVoiceSelectedChange={onClonedVoiceSelectedChange}
        elevenLabsLiveVoice={false}
        onElevenLabsLiveVoiceChange={onElevenLabsLiveVoiceChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Choose face Tony" }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ faceId: TONY_FACE_ID }));
    expect(onVoiceChange).toHaveBeenCalledWith("Schedar");
    expect(onNameChange).toHaveBeenCalledWith("Tony");
    expect(onClonedVoiceSelectedChange).toHaveBeenCalledTimes(1);
    expect(onClonedVoiceSelectedChange).toHaveBeenCalledWith(true);
    expect(onElevenLabsLiveVoiceChange).toHaveBeenCalledTimes(1);
    expect(onElevenLabsLiveVoiceChange).toHaveBeenCalledWith(true);
  });

  it("picking Frank never touches the clone selection or the live-voice toggle", () => {
    const onClonedVoiceSelectedChange = vi.fn();
    const onElevenLabsLiveVoiceChange = vi.fn();
    const value: VideoAvatar = { ...DEFAULT_VIDEO_AVATAR, enabled: true };
    render(
      <AvatarSettings
        value={value}
        onChange={vi.fn()}
        voice="Kore"
        onVoiceChange={vi.fn()}
        name="Aspen"
        onNameChange={vi.fn()}
        clonedVoiceSelected={false}
        onClonedVoiceSelectedChange={onClonedVoiceSelectedChange}
        elevenLabsLiveVoice={false}
        onElevenLabsLiveVoiceChange={onElevenLabsLiveVoiceChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Choose face Frank" }));
    expect(onClonedVoiceSelectedChange).not.toHaveBeenCalled();
    expect(onElevenLabsLiveVoiceChange).not.toHaveBeenCalled();
  });

  it("picking a Simli preset sets only the face", () => {
    const { onChange, onVoiceChange, onNameChange } = renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Choose face Anna" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].faceId).not.toBe(FRANK_FACE_ID);
    expect(onVoiceChange).not.toHaveBeenCalled();
    expect(onNameChange).not.toHaveBeenCalled();
  });

  it("renaming the assistant afterwards leaves the library tile untouched", () => {
    const { onNameChange } = renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Choose face Frank" }));
    expect(onNameChange).toHaveBeenCalledWith("Frank");
    // The parent now renames their assistant; the tile keeps the library label.
    cleanup();
    const value: VideoAvatar = { ...DEFAULT_VIDEO_AVATAR, enabled: true, faceId: FRANK_FACE_ID };
    render(<AvatarSettings value={value} onChange={vi.fn()} voice="Charon" name="Francesco" />);
    expect(screen.getByRole("button", { name: "Choose face Frank" })).toHaveAttribute("aria-pressed", "true");
  });

  it("labels the live preview as hearing the assistant with the chosen voice", () => {
    const value: VideoAvatar = { ...DEFAULT_VIDEO_AVATAR, enabled: true, faceId: FRANK_FACE_ID };
    render(<AvatarSettings value={value} onChange={vi.fn()} agentId="agent-1" voice="Charon" name="Frank" />);
    expect(screen.getByRole("button", { name: "Preview: hear Frank with this voice" })).toBeInTheDocument();
  });
});
