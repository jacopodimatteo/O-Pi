declare module 'speech-rule-engine' {
  const engine: {
    setupEngine(options: { locale: string; domain: string; modality: string }): Promise<unknown>;
    engineReady(): Promise<unknown>;
    toSpeech(mathml: string): string;
  };
  export default engine;
}
