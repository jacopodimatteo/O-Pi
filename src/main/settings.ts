import { safeStorage } from 'electron';
import { KEY_ACTIONS, VOICES, type KeyAction, type Settings } from '../shared/app';
import { JsonFile } from './store';

export const DEFAULT_SHORTCUTS = Object.fromEntries(
  KEY_ACTIONS.map((action, index) => [action, `Ctrl+Alt+Shift+F${index + 1}`]),
) as Record<KeyAction, string>;

type StoredSettings = Settings & { encryptedKey: string };

export class SettingsStore {
  private file: JsonFile<StoredSettings>;

  constructor(path: string) {
    this.file = new JsonFile<StoredSettings>(path, {
      textSize: 'large',
      voice: 'Kore',
      shortcuts: DEFAULT_SHORTCUTS,
      encryptedKey: '',
    });
    const { value } = this.file;
    if (!['normal', 'large', 'huge'].includes(value.textSize)) value.textSize = 'large';
    if (!VOICES.includes(value.voice)) value.voice = 'Kore';
    value.shortcuts = { ...DEFAULT_SHORTCUTS, ...value.shortcuts };
  }

  get settings(): Settings {
    const { textSize, voice, shortcuts } = this.file.value;
    return { textSize, voice, shortcuts };
  }

  update({ textSize, voice, shortcuts }: Partial<Settings>): void {
    if (textSize) this.file.value.textSize = textSize;
    if (voice) this.file.value.voice = voice;
    if (shortcuts) this.file.value.shortcuts = shortcuts;
    this.file.save();
  }

  /** The key is encrypted with the Windows account, so a copied settings file is useless elsewhere. */
  get apiKey(): string | null {
    if (process.env.O_PI_API_KEY !== undefined) return process.env.O_PI_API_KEY || null;
    if (!this.file.value.encryptedKey) return null;
    try {
      return safeStorage.decryptString(Buffer.from(this.file.value.encryptedKey, 'base64'));
    } catch {
      return null;
    }
  }

  set apiKey(key: string) {
    this.file.value.encryptedKey = safeStorage.encryptString(key).toString('base64');
    this.file.save();
    delete process.env.O_PI_API_KEY;
  }
}
