// @vitest-environment jsdom
// ADMIN LIVE-TRANSFER PANEL UX (2026-12-03 rework — Ron's live
// phone test): the panel no longer pushes every keystroke into the
// session. Edits are local until "Apply & restart" commits them
// (DemoSite then restarts Aspen so the fresh mint reads the new
// value); "Cancel" discards them. These tests drive the real panel
// component: seeding from the applied override, Apply committing
// through buildTransferOverride, Cancel never committing.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdminTransferOverridePanel from "@/components/landing/demo-results/AdminTransferOverridePanel";

afterEach(() => cleanup());

describe("AdminTransferOverridePanel — Apply / Cancel", () => {
  it("seeds the fields with Ron's number before the first Apply", () => {
    render(<AdminTransferOverridePanel onApply={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText("Transfer rings this number")).toHaveValue("+19547706622");
    expect(screen.getByLabelText("Name (optional)")).toHaveValue("");
  });

  it("seeds the fields from the currently applied override", () => {
    render(
      <AdminTransferOverridePanel
        appliedOverride={{ phone: "+15618090887", name: "Tiago" }}
        onApply={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Transfer rings this number")).toHaveValue("+15618090887");
    expect(screen.getByLabelText("Name (optional)")).toHaveValue("Tiago");
  });

  it("typing alone commits nothing — the value leaves only on Apply & restart", () => {
    const onApply = vi.fn();
    render(<AdminTransferOverridePanel onApply={onApply} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Transfer rings this number"), {
      target: { value: "(561) 809-0887" },
    });
    fireEvent.change(screen.getByLabelText("Name (optional)"), { target: { value: "Tiago" } });
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apply & restart" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith({ phone: "+15618090887", name: "Tiago" });
  });

  it("Apply with the name left blank commits the generic (unnamed) override", () => {
    const onApply = vi.fn();
    render(<AdminTransferOverridePanel onApply={onApply} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Apply & restart" }));
    expect(onApply).toHaveBeenCalledWith({ phone: "+19547706622" });
  });

  it("Cancel discards the edits: it closes without ever committing", () => {
    const onApply = vi.fn();
    const onCancel = vi.fn();
    render(<AdminTransferOverridePanel onApply={onApply} onCancel={onCancel} />);
    fireEvent.change(screen.getByLabelText("Transfer rings this number"), {
      target: { value: "9547706622" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onApply).not.toHaveBeenCalled();
  });

  it("carries the reworded note", () => {
    render(<AdminTransferOverridePanel onApply={vi.fn()} onCancel={vi.fn()} />);
    expect(
      screen.getByText("Applies on the next conversation start — Apply restarts Aspen now."),
    ).toBeTruthy();
  });
});
