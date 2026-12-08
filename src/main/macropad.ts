import { BrowserWindow, globalShortcut } from "electron";
import type { MacropadAction, MacropadBindings } from "../shared/types.js";
import { IPC } from "../shared/types.js";

const FOCUS_ACTIONS = new Set<MacropadAction>(["dictate", "send", "readAloud"]);

export class MacropadManager {
  private window: BrowserWindow | null = null;
  private bindings: MacropadBindings;
  private globalEnabled = true;
  private capturePaused = false;

  constructor(bindings: MacropadBindings, globalEnabled: boolean) {
    this.bindings = bindings;
    this.globalEnabled = globalEnabled;
  }

  attachWindow(win: BrowserWindow): void {
    this.window = win;
    this.syncGlobalShortcuts();
  }

  updateConfig(bindings: MacropadBindings, globalEnabled: boolean): void {
    this.bindings = bindings;
    this.globalEnabled = globalEnabled;
    this.syncGlobalShortcuts();
  }

  setCapturePaused(paused: boolean): void {
    this.capturePaused = paused;
    this.syncGlobalShortcuts();
  }

  dispose(): void {
    globalShortcut.unregisterAll();
  }

  triggerAction(action: MacropadAction): void {
    if (!this.window || this.window.isDestroyed()) return;

    if (FOCUS_ACTIONS.has(action)) {
      if (this.window.isMinimized()) {
        this.window.restore();
      }
      if (!this.window.isVisible()) {
        this.window.show();
      }
      this.window.focus();
    }

    this.window.webContents.send(IPC.MACROPAD_ACTION, action);
  }

  private syncGlobalShortcuts(): void {
    globalShortcut.unregisterAll();

    if (!this.globalEnabled || this.capturePaused || !this.window) {
      return;
    }

    const entries = Object.entries(this.bindings) as Array<[MacropadAction, string]>;
    for (const [action, accelerator] of entries) {
      const trimmed = accelerator.trim();
      if (!trimmed) continue;
      try {
        globalShortcut.register(trimmed, () => {
          this.triggerAction(action);
        });
      } catch (err) {
        console.warn(`[O-Pi] Could not register macropad shortcut "${trimmed}" for ${action}:`, err);
      }
    }
  }
}
