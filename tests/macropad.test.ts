import { describe, expect, it } from "vitest";
import {
  DEFAULT_MACROPAD_BINDINGS,
  formatAcceleratorForDisplay,
  isValidAccelerator,
  normalizeMacropadBindings,
} from "../src/shared/macropad.js";

describe("Macropad helpers", () => {
  it("formats accelerators cleanly for macOS and Windows", () => {
    expect(formatAcceleratorForDisplay("CommandOrControl+Shift+1", true)).toBe("⌘ + ⇧ + 1");
    expect(formatAcceleratorForDisplay("CommandOrControl+Shift+1", false)).toBe("Strg + Umschalt + 1");
  });

  it("validates and normalizes partial bindings with defaults", () => {
    expect(isValidAccelerator("CommandOrControl+Shift+1")).toBe(true);
    expect(isValidAccelerator("   ")).toBe(false);

    const normalized = normalizeMacropadBindings({
      dictate: "F13",
      send: "",
    });
    expect(normalized.dictate).toBe("F13");
    expect(normalized.send).toBe(DEFAULT_MACROPAD_BINDINGS.send);
    expect(normalized.knobPress).toBe(DEFAULT_MACROPAD_BINDINGS.knobPress);
  });
});
