import { BrowserWindow, globalShortcut } from "electron";

export type OpiMacropadAction =
  | "dictate"
  | "send"
  | "readAloud"
  | "knobLeft"
  | "knobRight"
  | "knobPress";

const DEFAULT_BINDINGS: Record<OpiMacropadAction, string> = {
  dictate: "CommandOrControl+Shift+1",
  send: "CommandOrControl+Shift+2",
  readAloud: "CommandOrControl+Shift+3",
  knobLeft: "CommandOrControl+Shift+-",
  knobRight: "CommandOrControl+Shift+=",
  knobPress: "CommandOrControl+Shift+0",
};

const FOCUS_ACTIONS = new Set<OpiMacropadAction>(["dictate", "send", "readAloud"]);

export function registerOpiMacropad(getMainWindow: () => BrowserWindow | null): void {
  for (const [action, accelerator] of Object.entries(DEFAULT_BINDINGS) as Array<
    [OpiMacropadAction, string]
  >) {
    try {
      globalShortcut.register(accelerator, () => {
        const win = getMainWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
        if (!win || win.isDestroyed()) return;
        if (FOCUS_ACTIONS.has(action)) {
          if (win.isMinimized()) win.restore();
          if (!win.isVisible()) win.show();
          win.focus();
        }
        win.webContents.send("opi:macropad:action", action);
      });
    } catch (err) {
      console.warn(`[O-Pi] Failed to register macropad shortcut ${accelerator}:`, err);
    }
  }
}

export function unregisterOpiMacropad(): void {
  for (const accelerator of Object.values(DEFAULT_BINDINGS)) {
    try {
      globalShortcut.unregister(accelerator);
    } catch {
      // Ignore cleanup errors
    }
  }
}
