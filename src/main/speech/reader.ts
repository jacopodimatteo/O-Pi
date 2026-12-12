import type { AudioEvent, Voice } from '../../shared/app';
import { germanError } from '../errors';
import { speak } from './gemini';
import { speechChunks, spokenText } from './spoken';

const CACHED_READINGS = 5;

/** Reads one answer at a time. A new reading always ends the previous one. */
export class Reader {
  private current: AbortController | null = null;
  private cache = new Map<string, Uint8Array[]>();

  constructor(private emit: (event: AudioEvent) => void) {}

  stop(): void {
    this.current?.abort();
    this.current = null;
  }

  async read(readingId: number, key: string, markdown: string, voice: Voice): Promise<void> {
    this.stop();
    const abort = new AbortController();
    this.current = abort;
    const cacheKey = `${voice}\n${markdown}`;
    const audio: Uint8Array[] = [];
    const send = (pcm: Uint8Array) => {
      if (abort.signal.aborted) return;
      audio.push(pcm);
      this.emit({ readingId, type: 'audio', pcm });
    };
    try {
      const cached = this.cache.get(cacheKey);
      if (cached) {
        cached.forEach(send);
      } else {
        const chunks = speechChunks(await spokenText(markdown));
        // While one piece plays, the next one is already on its way.
        let next = chunks[0] === undefined ? null : buffered(speak(key, chunks[0], voice, abort.signal));
        for (let i = 0; next; i += 1) {
          const playing = next;
          const following = chunks[i + 1];
          next =
            following === undefined
              ? null
              : buffered(speak(key, following, voice, abort.signal), playing.firstItem);
          for await (const pcm of playing.items()) send(pcm);
        }
        if (abort.signal.aborted) return;
        this.cache.set(cacheKey, audio);
        if (this.cache.size > CACHED_READINGS) this.cache.delete(this.cache.keys().next().value!);
      }
      if (!abort.signal.aborted) this.emit({ readingId, type: 'end' });
    } catch (error) {
      if (!abort.signal.aborted) this.emit({ readingId, type: 'error', message: germanError(error) });
      abort.abort();
    } finally {
      if (this.current === abort) this.current = null;
    }
  }
}

/** Pulls from the source right away and keeps what nobody has asked for yet. */
function buffered<T>(source: AsyncIterable<T>, after: Promise<unknown> = Promise.resolve()) {
  const kept: T[] = [];
  let finished = false;
  let failure: unknown;
  let wake = () => {};
  let first = () => {};
  const firstItem = new Promise<void>((resolve) => (first = resolve));
  void (async () => {
    await after;
    try {
      for await (const item of source) {
        kept.push(item);
        first();
        wake();
      }
    } catch (error) {
      failure = error;
    }
    finished = true;
    first();
    wake();
  })();
  return {
    firstItem,
    async *items(): AsyncGenerator<T> {
      for (;;) {
        if (kept.length > 0) yield kept.shift()!;
        else if (finished) break;
        else await new Promise<void>((resolve) => (wake = resolve));
      }
      if (failure) throw failure;
    },
  };
}
