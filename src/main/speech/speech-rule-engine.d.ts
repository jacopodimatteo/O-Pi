declare module 'speech-rule-engine' {
  export function setupEngine(options: {
    locale: string;
    domain: string;
    modality: string;
  }): Promise<unknown>;
  export function engineReady(): Promise<unknown>;
  export function toSpeech(mathml: string): string;
}
