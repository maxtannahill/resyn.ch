import { describe, expect, it } from "vitest";
import { dialogFocusTarget, nextRadioIndex } from "../src/a11y";
import { deviceRadioTabIndex, dialogPanelAttrs, renderStatusRegion } from "../src/chrome";

describe("dialog and device accessibility helpers", () => {
  it("marks dialogs as modal and keeps a polite status region", () => {
    expect(dialogPanelAttrs("Signal details")).toContain('role="dialog"');
    expect(dialogPanelAttrs("Signal details")).toContain('aria-modal="true"');
    expect(dialogPanelAttrs("Choose watch")).toContain('aria-label="Choose watch"');
    expect(renderStatusRegion()).toContain('id="status-live"');
    expect(renderStatusRegion()).toContain('aria-live="polite"');
    expect(renderStatusRegion()).not.toContain("clock");
  });

  it("uses roving tabindex and arrow-key movement for the device radio group", () => {
    expect(deviceRadioTabIndex(true)).toBe(0);
    expect(deviceRadioTabIndex(false)).toBe(-1);
    expect(nextRadioIndex(0, "ArrowRight", 3)).toBe(1);
    expect(nextRadioIndex(2, "ArrowRight", 3)).toBe(0);
    expect(nextRadioIndex(0, "ArrowLeft", 3)).toBe(2);
    expect(nextRadioIndex(1, "Home", 3)).toBe(0);
    expect(nextRadioIndex(1, "End", 3)).toBe(2);
    expect(nextRadioIndex(1, "Enter", 3)).toBeNull();
  });

  it("keeps focus on station or harmonic when Signal details rerenders", () => {
    expect(dialogFocusTarget(false, "station")).toEqual({ kind: "initial" });
    expect(dialogFocusTarget(true, "station")).toEqual({ kind: "restore", id: "station" });
    expect(dialogFocusTarget(true, "harmonic")).toEqual({ kind: "restore", id: "harmonic" });
    expect(dialogFocusTarget(true, "station")).not.toEqual({ kind: "initial" });
    expect(dialogFocusTarget(true, null)).toEqual({ kind: "restore", id: null });
  });
});
