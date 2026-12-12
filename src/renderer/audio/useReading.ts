import { useCallback, useEffect, useRef, useState } from 'react';
import { Player } from './player';

export interface Reading {
  messageId: string;
  state: 'loading' | 'playing' | 'paused';
}

/** Reading aloud: at most one voice at any time. */
export function useReading(onError: (message: string) => void) {
  const [reading, setReading] = useState<Reading | null>(null);
  const player = useRef<Player | null>(null);
  const readingId = useRef(0);

  const stop = useCallback(() => {
    readingId.current += 1;
    player.current?.close();
    player.current = null;
    setReading(null);
    void window.oPi.stopReading();
  }, []);

  useEffect(
    () =>
      window.oPi.onAudio((event) => {
        if (event.readingId !== readingId.current || !player.current) return;
        if (event.type === 'audio') {
          player.current.add(event.pcm);
          setReading((current) =>
            current?.state === 'loading' ? { ...current, state: 'playing' } : current,
          );
        } else if (event.type === 'end') {
          player.current.complete();
        } else {
          stop();
          onError(event.message);
        }
      }),
    [onError, stop],
  );

  const start = async (messageId: string) => {
    stop();
    const id = readingId.current;
    player.current = new Player(() => {
      if (readingId.current === id) stop();
    });
    setReading({ messageId, state: 'loading' });
    const result = await window.oPi.readAloud(id, messageId);
    if (!result.ok && readingId.current === id) {
      stop();
      onError(result.message);
    }
  };

  /** The same button starts, pauses and continues. */
  const toggle = (messageId: string) => {
    if (reading?.messageId !== messageId) void start(messageId);
    else if (reading.state === 'playing') {
      player.current?.pause();
      setReading({ messageId, state: 'paused' });
    } else if (reading.state === 'paused') {
      player.current?.resume();
      setReading({ messageId, state: 'playing' });
    } else stop();
  };

  return { reading, toggle, stop };
}
