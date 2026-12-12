import { globalShortcut } from 'electron';
import { KEY_ACTIONS, type KeyAction } from '../shared/app';

/** Registers the keys of the small keypad. They also work while Excel is in front. */
export function registerKeys(
  shortcuts: Record<KeyAction, string>,
  onKey: (action: KeyAction) => void,
): KeyAction[] {
  globalShortcut.unregisterAll();
  return KEY_ACTIONS.filter((action) => {
    if (!shortcuts[action]) return false;
    try {
      return !globalShortcut.register(shortcuts[action], () => onKey(action));
    } catch {
      return true; // Not a key combination that Electron knows.
    }
  });
}
