import { useCallback, useEffect, useRef, useState } from "react";
import { prepareTextForSpeech } from "../../shared/math-speech.js";
import type { SynthesisResult, TtsProvider } from "../../shared/types.js";

function splitIntoSpeechChunks(
  text: string,
  firstChunkMax = 190,
  nextChunkMax = 380
): string[] {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = "";

  const currentLimit = () => (chunks.length === 0 ? firstChunkMax : nextChunkMax);

  for (const sentence of sentences) {
    if (!sentence.trim()) continue;
    const limit = currentLimit();
    if ((current + " " + sentence).trim().length <= limit) {
      current = (current + " " + sentence).trim();
    } else {
      if (current) chunks.push(current);
      const nextLimit = currentLimit();
      if (sentence.length <= nextLimit) {
        current = sentence;
      } else {
        const words = sentence.split(/\s+/);
        let part = "";
        for (const w of words) {
          if ((part + " " + w).trim().length <= currentLimit()) {
            part = (part + " " + w).trim();
          } else {
            if (part) chunks.push(part);
            part = w;
          }
        }
        current = part;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export interface UseSpeechOptions {
  provider: TtsProvider;
  rate: number;
  voiceName: string;
  lang: string;
  onNotice?: (message: string) => void;
}

export function useSpeech({ provider, rate, voiceName, lang, onNotice }: UseSpeechOptions) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);

  const runIdRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const cleanupAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
      window.speechSynthesis.cancel();
      cleanupAudio();
    };
  }, [cleanupAudio]);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    cleanupAudio();
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSynthesizing(false);
    setIsSpeaking(false);
    setIsPaused(false);
  }, [cleanupAudio]);

  const speakWithSystem = useCallback(
    (spokenText: string, myRunId: number) => {
      if (!("speechSynthesis" in window)) return;
      const chunks = splitIntoSpeechChunks(spokenText, 220, 220);
      if (chunks.length === 0) return;

      const selectedVoice =
        voices.find((v) => v.name === voiceName) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase().slice(0, 2))) ??
        voices[0];

      setIsSpeaking(true);
      setIsPaused(false);

      const speakChunk = (index: number) => {
        if (runIdRef.current !== myRunId) return;
        if (index >= chunks.length) {
          setIsSpeaking(false);
          setIsPaused(false);
          return;
        }
        const utter = new SpeechSynthesisUtterance(chunks[index]);
        utter.rate = rate;
        utter.lang = lang;
        if (selectedVoice) utter.voice = selectedVoice;
        utter.onend = () => speakChunk(index + 1);
        utter.onerror = () => {
          if (runIdRef.current === myRunId) {
            setIsSpeaking(false);
            setIsPaused(false);
          }
        };
        window.speechSynthesis.speak(utter);
      };

      speakChunk(0);
    },
    [lang, rate, voiceName, voices]
  );

  const speak = useCallback(
    (markdown: string) => {
      const spokenText = prepareTextForSpeech(markdown);
      if (!spokenText) return;

      stop();
      const myRunId = ++runIdRef.current;

      if (provider === "system") {
        speakWithSystem(spokenText, myRunId);
        return;
      }

      const chunks = splitIntoSpeechChunks(spokenText, 190, 380);
      if (chunks.length === 0) return;

      const prefetchCache = new Map<number, Promise<SynthesisResult>>();
      const getChunkAudio = (idx: number): Promise<SynthesisResult> => {
        const existing = prefetchCache.get(idx);
        if (existing) return existing;
        const p = window.opi.synthesizeSpeech(chunks[idx] ?? "");
        prefetchCache.set(idx, p);
        return p;
      };

      setIsSynthesizing(true);

      const playChunk = async (index: number): Promise<void> => {
        if (runIdRef.current !== myRunId) return;
        if (index >= chunks.length) {
          cleanupAudio();
          setIsSynthesizing(false);
          setIsSpeaking(false);
          setIsPaused(false);
          return;
        }

        try {
          if (index === 0) {
            setIsSynthesizing(true);
          }
          const res = await getChunkAudio(index);
          if (runIdRef.current !== myRunId) return;

          if (!res.ok || !res.audioBase64) {
            setIsSynthesizing(false);
            if (index === 0) {
              if (res.error) onNotice?.(res.error);
              speakWithSystem(spokenText, myRunId);
            } else {
              cleanupAudio();
              setIsSpeaking(false);
              setIsPaused(false);
            }
            return;
          }

          // Prefetch next chunk in the background while current chunk plays
          if (index + 1 < chunks.length) {
            void getChunkAudio(index + 1);
          }

          cleanupAudio();
          const binary = atob(res.audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          const blob = new Blob([bytes], { type: res.mimeType ?? "audio/wav" });
          const url = URL.createObjectURL(blob);
          audioUrlRef.current = url;

          const audio = new Audio(url);
          audio.playbackRate = rate;
          audioRef.current = audio;

          audio.onended = () => {
            if (runIdRef.current === myRunId) {
              void playChunk(index + 1);
            }
          };
          audio.onerror = () => {
            if (runIdRef.current === myRunId) {
              cleanupAudio();
              setIsSynthesizing(false);
              setIsSpeaking(false);
              setIsPaused(false);
              if (index === 0) {
                speakWithSystem(spokenText, myRunId);
              }
            }
          };

          setIsSynthesizing(false);
          setIsSpeaking(true);
          setIsPaused(false);
          await audio.play();
        } catch {
          if (runIdRef.current === myRunId) {
            setIsSynthesizing(false);
            if (index === 0) {
              speakWithSystem(spokenText, myRunId);
            } else {
              cleanupAudio();
              setIsSpeaking(false);
              setIsPaused(false);
            }
          }
        }
      };

      void playChunk(0);
    },
    [cleanupAudio, onNotice, provider, rate, speakWithSystem, stop]
  );

  const togglePlayPause = useCallback(
    (latestMarkdown?: string) => {
      if (isSpeaking) {
        if (audioRef.current) {
          if (isPaused) {
            void audioRef.current.play();
            setIsPaused(false);
          } else {
            audioRef.current.pause();
            setIsPaused(true);
          }
          return;
        }
        if ("speechSynthesis" in window) {
          if (isPaused) {
            window.speechSynthesis.resume();
            setIsPaused(false);
          } else {
            window.speechSynthesis.pause();
            setIsPaused(true);
          }
        }
      } else if (latestMarkdown) {
        speak(latestMarkdown);
      }
    },
    [isPaused, isSpeaking, speak]
  );

  return {
    voices,
    isSpeaking,
    isPaused,
    isSynthesizing,
    speak,
    stop,
    togglePlayPause,
  };
}
