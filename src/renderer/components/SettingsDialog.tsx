import { X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  KEY_ACTIONS,
  VOICES,
  type AppState,
  type KeyAction,
  type Settings,
  type TextSize,
} from '../../shared/app';
import { KeySetup } from './KeySetup';

const TEXT_SIZES: [TextSize, string][] = [
  ['normal', 'Normal'],
  ['large', 'Groß'],
  ['huge', 'Sehr groß'],
];

const VOICE_NAMES: Record<Settings['voice'], string> = {
  Kore: 'Kore, weiblich und ruhig',
  Aoede: 'Aoede, weiblich und hell',
  Charon: 'Charon, männlich und tief',
  Puck: 'Puck, männlich und lebhaft',
};

const ACTION_NAMES: Record<KeyAction, string> = {
  speak: 'Taste 1: Sprechen',
  send: 'Taste 2: Senden',
  read: 'Taste 3: Vorlesen und Pause',
  stopReading: 'Drehknopf drücken: Vorlesen beenden',
  scrollUp: 'Drehknopf nach links: nach oben blättern',
  scrollDown: 'Drehknopf nach rechts: nach unten blättern',
};

export function SettingsDialog({ state, onClose }: { state: AppState; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { settings, blockedShortcuts } = state;
  const save = (changes: Partial<Settings>) => void window.oPi.saveSettings(changes);

  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog ref={dialog} className="settings" onClose={onClose} aria-label="Einstellungen">
      <header>
        <h1>Einstellungen</h1>
        <button
          className="icon-button"
          onClick={() => dialog.current?.close()}
          aria-label="Einstellungen schließen"
        >
          <X />
        </button>
      </header>

      <section>
        <h2>Schriftgröße</h2>
        <div className="choices">
          {TEXT_SIZES.map(([size, label]) => (
            <button
              key={size}
              className="button"
              aria-pressed={settings.textSize === size}
              onClick={() => save({ textSize: size })}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>Stimme zum Vorlesen</h2>
        <select
          value={settings.voice}
          aria-label="Stimme"
          onChange={(event) => save({ voice: event.target.value as Settings['voice'] })}
        >
          {VOICES.map((voice) => (
            <option key={voice} value={voice}>
              {VOICE_NAMES[voice]}
            </option>
          ))}
        </select>
      </section>

      <section>
        <h2>Kleines Tastenfeld</h2>
        <p>Klicken Sie auf ein Feld und drücken Sie dann die Taste oder drehen Sie den Knopf.</p>
        {KEY_ACTIONS.map((action) => (
          <label key={action} className="shortcut">
            <span>{ACTION_NAMES[action]}</span>
            <ShortcutField
              value={settings.shortcuts[action]}
              isBlocked={blockedShortcuts.includes(action)}
              onChange={(shortcut) => save({ shortcuts: { ...settings.shortcuts, [action]: shortcut } })}
            />
          </label>
        ))}
      </section>

      <section>
        <KeySetup hasKey={state.hasKey} />
      </section>
    </dialog>
  );
}

interface ShortcutFieldProps {
  value: string;
  isBlocked: boolean;
  onChange: (shortcut: string) => void;
}

function ShortcutField({ value, isBlocked, onChange }: ShortcutFieldProps) {
  const [problem, setProblem] = useState<string | null>(null);
  const learn = (event: KeyboardEvent) => {
    if (event.key === 'Tab' || event.key === 'Escape') return;
    event.preventDefault();
    const shortcut = accelerator(event);
    if (shortcut) onChange(shortcut);
    setProblem(shortcut === null ? 'Diese Taste allein wird zum Schreiben gebraucht.' : null);
  };
  return (
    <span className="shortcut-field">
      <input readOnly value={value} onKeyDown={learn} />
      {(problem || isBlocked) && (
        <small>{problem ?? 'Diese Tasten benutzt schon ein anderes Programm.'}</small>
      )}
    </span>
  );
}

/** The name Electron gives to the pressed keys. '' while only Ctrl or the like is down, null if not usable. */
function accelerator(event: KeyboardEvent): string | null {
  const { code } = event;
  if (/^(Control|Alt|Shift|Meta|OS)/.test(code)) return '';
  const key =
    /^Key([A-Z])$/.exec(code)?.[1] ??
    /^Digit(\d)$/.exec(code)?.[1] ??
    (/^Numpad\d$/.test(code) ? `num${code.slice(6)}` : undefined) ??
    (/^F\d{1,2}$/.test(code) ? code : undefined) ??
    {
      Space: 'Space',
      Enter: 'Enter',
      ArrowUp: 'Up',
      ArrowDown: 'Down',
      ArrowLeft: 'Left',
      ArrowRight: 'Right',
    }[code] ??
    { PageUp: 'PageUp', PageDown: 'PageDown', Home: 'Home', End: 'End', Insert: 'Insert', Delete: 'Delete' }[
      code
    ] ??
    { AudioVolumeUp: 'VolumeUp', AudioVolumeDown: 'VolumeDown', AudioVolumeMute: 'VolumeMute' }[code] ??
    {
      MediaPlayPause: 'MediaPlayPause',
      MediaTrackNext: 'MediaNextTrack',
      MediaTrackPrevious: 'MediaPreviousTrack',
    }[code];
  if (!key) return null;
  const modifiers = [
    event.ctrlKey && 'Ctrl',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
    event.metaKey && 'Super',
  ].filter(Boolean);
  const isFreeKey = /^(F\d+|Volume|Media)/.test(key);
  if (!isFreeKey && !event.ctrlKey && !event.altKey && !event.metaKey) return null;
  return [...modifiers, key].join('+');
}
