import type { MacropadAction, MacropadBindings } from "./types.js";

/**
 * Default shortcuts designed for a 3-key + 1-rotary-knob USB macropad
 * (such as Amazon ASIN B0GL7YG52T).
 *
 * Uses CommandOrControl+Shift+<key> so it works identically on macOS and Windows
 * without colliding with normal typing.
 */
export const DEFAULT_MACROPAD_BINDINGS: MacropadBindings = {
  dictate: "CommandOrControl+Shift+1",
  send: "CommandOrControl+Shift+2",
  readAloud: "CommandOrControl+Shift+3",
  knobLeft: "CommandOrControl+Shift+-",
  knobRight: "CommandOrControl+Shift+=",
  knobPress: "CommandOrControl+Shift+0",
};

export interface MacropadSlotMeta {
  action: MacropadAction;
  hardwareLabel: string;
  title: string;
  description: string;
}

export const MACROPAD_SLOTS: MacropadSlotMeta[] = [
  {
    action: "dictate",
    hardwareLabel: "Key 1",
    title: "Speak / Dictate",
    description: "Start or stop voice dictation into the text box.",
  },
  {
    action: "send",
    hardwareLabel: "Key 2",
    title: "Send Message",
    description: "Send your question (or stop dictating and send immediately).",
  },
  {
    action: "readAloud",
    hardwareLabel: "Key 3",
    title: "Read Aloud / Pause",
    description: "Read the latest answer aloud, or pause/resume playback.",
  },
  {
    action: "knobLeft",
    hardwareLabel: "Knob Turn Left",
    title: "Decrease / Scroll Up",
    description: "Scrolls up, shrinks text, or slows speech (depending on Knob Mode).",
  },
  {
    action: "knobRight",
    hardwareLabel: "Knob Turn Right",
    title: "Increase / Scroll Down",
    description: "Scrolls down, enlarges text, or speeds up speech (depending on Knob Mode).",
  },
  {
    action: "knobPress",
    hardwareLabel: "Knob Click",
    title: "Stop Reading",
    description: "Immediately stops Read Aloud playback.",
  },
];

export function formatAcceleratorForDisplay(accelerator: string, isMac = false): string {
  if (!accelerator.trim()) return "Unassigned";
  return accelerator
    .replace(/CommandOrControl/gi, isMac ? "⌘" : "Ctrl")
    .replace(/CmdOrCtrl/gi, isMac ? "⌘" : "Ctrl")
    .replace(/Command/gi, "⌘")
    .replace(/Control/gi, "Ctrl")
    .replace(/Shift/gi, isMac ? "⇧" : "Shift")
    .replace(/Alt/gi, isMac ? "⌥" : "Alt")
    .replace(/\+/g, " + ");
}

export function isValidAccelerator(accelerator: string): boolean {
  const trimmed = accelerator.trim();
  if (!trimmed) return false;
  const parts = trimmed.split("+").map((p) => p.trim()).filter(Boolean);
  return parts.length >= 1;
}

export function normalizeMacropadBindings(
  partial?: Partial<MacropadBindings> | null
): MacropadBindings {
  return {
    dictate: partial?.dictate && isValidAccelerator(partial.dictate)
      ? partial.dictate
      : DEFAULT_MACROPAD_BINDINGS.dictate,
    send: partial?.send && isValidAccelerator(partial.send)
      ? partial.send
      : DEFAULT_MACROPAD_BINDINGS.send,
    readAloud: partial?.readAloud && isValidAccelerator(partial.readAloud)
      ? partial.readAloud
      : DEFAULT_MACROPAD_BINDINGS.readAloud,
    knobLeft: partial?.knobLeft && isValidAccelerator(partial.knobLeft)
      ? partial.knobLeft
      : DEFAULT_MACROPAD_BINDINGS.knobLeft,
    knobRight: partial?.knobRight && isValidAccelerator(partial.knobRight)
      ? partial.knobRight
      : DEFAULT_MACROPAD_BINDINGS.knobRight,
    knobPress: partial?.knobPress && isValidAccelerator(partial.knobPress)
      ? partial.knobPress
      : DEFAULT_MACROPAD_BINDINGS.knobPress,
  };
}
