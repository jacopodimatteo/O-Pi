const SAMPLE_RATE = 24_000;

/** Plays one reading while its pieces are still arriving. */
export class Player {
  private context = new AudioContext({ sampleRate: SAMPLE_RATE });
  private playUntil = 0;
  private playing = 0;
  private isComplete = false;
  private oddByte: number | null = null;

  constructor(private onEnd: () => void) {}

  add(pcm: Uint8Array): void {
    // A piece can end in the middle of a sample of two bytes.
    const bytes = this.oddByte === null ? pcm : Uint8Array.of(this.oddByte, ...pcm);
    this.oddByte = bytes.length % 2 === 1 ? bytes.at(-1)! : null;
    const count = bytes.length >> 1;
    if (count === 0 || this.context.state === 'closed') return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, count * 2);
    const buffer = this.context.createBuffer(1, count, SAMPLE_RATE);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < count; i += 1) samples[i] = view.getInt16(i * 2, true) / 0x8000;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    const start = Math.max(this.playUntil, this.context.currentTime + 0.05);
    source.start(start);
    this.playUntil = start + buffer.duration;
    this.playing += 1;
    source.onended = () => {
      this.playing -= 1;
      this.endIfDone();
    };
  }

  complete(): void {
    this.isComplete = true;
    this.endIfDone();
  }

  private endIfDone(): void {
    if (this.isComplete && this.playing === 0 && this.context.state !== 'closed') this.onEnd();
  }

  pause(): void {
    void this.context.suspend();
  }

  resume(): void {
    void this.context.resume();
  }

  close(): void {
    if (this.context.state !== 'closed') void this.context.close();
  }
}
