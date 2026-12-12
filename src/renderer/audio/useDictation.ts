import { useEffect, useRef, useState } from 'react';
import { record, type Recording } from './recorder';

/** Google accepts about ten minutes in one piece. */
const LONGEST_RECORDING = 8 * 60_000;

export type DictationState = 'idle' | 'starting' | 'recording' | 'writing';

/** Dictation: records, has Google write it down, and hands over the text. */
export function useDictation(
  onText: (text: string, sendNow: boolean) => void,
  onError: (message: string) => void,
) {
  const [state, setState] = useState<DictationState>('idle');
  const [level, setLevel] = useState(0);
  const recording = useRef<Recording | null>(null);
  const finishRef = useRef<(sendNow: boolean) => void>(() => {});

  const start = async () => {
    if (state !== 'idle') return;
    setState('starting');
    try {
      recording.current = await record(setLevel);
      setState('recording');
    } catch (error) {
      setState('idle');
      const isMissing = error instanceof DOMException && error.name === 'NotFoundError';
      onError(
        isMissing
          ? 'Es wurde kein Mikrofon gefunden. Bitte schließen Sie eines an.'
          : 'O-Pi darf das Mikrofon nicht benutzen. Bitte erlauben Sie es in den Datenschutz-Einstellungen des Computers.',
      );
    }
  };

  const finish = async (sendNow: boolean) => {
    const current = recording.current;
    if (!current) return;
    recording.current = null;
    setState('writing');
    setLevel(0);
    const wav = await current.stop();
    const result = wav ? await window.oPi.transcribe(wav) : { ok: true as const, value: '' };
    setState('idle');
    if (!result.ok) onError(result.message);
    else if (result.value) onText(result.value, sendNow);
    else onError('Ich habe nichts gehört. Bitte sprechen Sie noch einmal.');
  };
  finishRef.current = (sendNow) => void finish(sendNow);

  useEffect(() => {
    if (state !== 'recording') return;
    const timer = setTimeout(() => finishRef.current(false), LONGEST_RECORDING);
    return () => clearTimeout(timer);
  }, [state]);

  useEffect(() => () => recording.current?.cancel(), []);

  return { state, level, start: () => void start(), finish: (sendNow: boolean) => void finish(sendNow) };
}
