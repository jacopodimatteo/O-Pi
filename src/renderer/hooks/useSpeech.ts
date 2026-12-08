import { useCallback, useEffect, useRef, useState } from "react";
import { prepareTextForSpeech } from "../../shared/math-speech.js";

function splitIntoSpeechChunks(text: string, maxLen = 220): string[] {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (!sentence.trim()) continue;
    if ((current + " " + sentence).trim().length <= maxLen) {
      current = (current + " " + sentence).trim();
    } else {
      if (current) chunks.push(current);
      if (sentence.length <= maxLen) {
        current = sentence;
      } else {
        // Hard-split very long sentences on commas or spaces
        const words = sentence.split(/\s+/);
        let part = "";
        for (const w of words) {
          if ((part + " " + w).trim().length <= maxLen) {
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
  rate: number;
  voiceName: string;
  lang: string;
}

export function useSpeech({ rate, voiceName, lang }: UseSpeechOptions) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const runIdRef = useRef(0);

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
    };
  }, []);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsPaused(false);
  }, []);

  const speak = useCallback(
    (markdown: string) => {
      if (!("speechSynthesis" in window)) return;
      const spokenText = prepareTextForSpeech(markdown);
      if (!spokenText) return;

      stop();
      const myRunId = ++runIdRef.current;
      const chunks = splitIntoSpeechChunks(spokenText);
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
    [lang, rate, stop, voiceName, voices]
  );

  const togglePlayPause = useCallback(
    (latestMarkdown?: string) => {
      if (!("speechSynthesis" in window)) return;
      if (isSpeaking) {
        if (isPaused) {
          window.speechSynthesis.resume();
          setIsPaused(false);
        } else {
          window.speechSynthesis.pause();
          setIsPaused(true);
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
    speak,
    stop,
    togglePlayPause,
  };
}
