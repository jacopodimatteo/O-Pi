import type { MacropadAction, MacropadBindings } from "./types.js";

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
    hardwareLabel: "Taste 1",
    title: "Sprechen / Diktieren",
    description: "Spracheingabe in das Textfeld starten oder beenden.",
  },
  {
    action: "send",
    hardwareLabel: "Taste 2",
    title: "Nachricht senden",
    description: "Frage absenden (oder Diktat beenden und sofort senden).",
  },
  {
    action: "readAloud",
    hardwareLabel: "Taste 3",
    title: "Vorlesen / Pause",
    description: "Letzte Antwort vorlesen, pausieren oder fortsetzen.",
  },
  {
    action: "knobLeft",
    hardwareLabel: "Drehknopf links",
    title: "Verkleinern / Hochscrollen",
    description: "Scrollt nach oben, verkleinert Text oder verlangsamt die Stimme.",
  },
  {
    action: "knobRight",
    hardwareLabel: "Drehknopf rechts",
    title: "Vergrößern / Runterscrollen",
    description: "Scrollt nach unten, vergrößert Text oder beschleunigt die Stimme.",
  },
  {
    action: "knobPress",
    hardwareLabel: "Drehknopf drücken",
    title: "Vorlesen stoppen",
    description: "Beendet das Vorlesen sofort.",
  },
];

export function formatAcceleratorForDisplay(accelerator: string, isMac = false): string {
  if (!accelerator.trim()) return "Nicht belegt";
  return accelerator
    .replace(/CommandOrControl/gi, isMac ? "⌘" : "Strg")
    .replace(/CmdOrCtrl/gi, isMac ? "⌘" : "Strg")
    .replace(/Command/gi, "⌘")
    .replace(/Control/gi, "Strg")
    .replace(/\bShift\b/gi, isMac ? "⇧" : "Umschalt")
    .replace(/\bAlt\b/gi, isMac ? "⌥" : "Alt")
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
