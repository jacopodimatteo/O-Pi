import { useCallback, useEffect, useRef, useState } from "react";
import { prepareTextForSpeech } from "../../shared/math-speech.js";

function splitLongText(text: string, maxLen = 3200): string[] {
  if (text.length <= maxLen) return [text];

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
  onError?: (message: string) => void;
}

export function useSpeech({ rate, onError }: UseSpeechOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);

  const runIdRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const rateRef = useRef(rate);
  rateRef.current = rate;

  const cleanupAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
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
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, [rate]);

  useEffect(() => cleanupAudio, [cleanupAudio]);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    cleanupAudio();
    setIsSynthesizing(false);
    setIsSpeaking(false);
    setIsPaused(false);
  }, [cleanupAudio]);

  const speak = useCallback(
    (markdown: string) => {
      const spokenText = prepareTextForSpeech(markdown);
      if (!spokenText) return;

      stop();
      const myRunId = ++runIdRef.current;
      const chunks = splitLongText(spokenText, 3200);
      if (chunks.length === 0) return;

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
          const res = await window.opi.synthesizeSpeech(chunks[index] ?? "");
          if (runIdRef.current !== myRunId) return;

          if (!res.ok || !res.audioBase64) {
            cleanupAudio();
            setIsSynthesizing(false);
            setIsSpeaking(false);
            setIsPaused(false);
            onError?.(res.error ?? "Vorlesen fehlgeschlagen.");
            return;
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
          audio.playbackRate = rateRef.current;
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
              onError?.("Audiowiedergabe fehlgeschlagen.");
            }
          };

          setIsSynthesizing(false);
          setIsSpeaking(true);
          setIsPaused(false);
          await audio.play();
        } catch (err) {
          if (runIdRef.current === myRunId) {
            cleanupAudio();
            setIsSynthesizing(false);
            setIsSpeaking(false);
            setIsPaused(false);
            onError?.(
              `Vorlesen fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }
      };

      void playChunk(0);
    },
    [cleanupAudio, onError, stop]
  );

  const togglePlayPause = useCallback(
    (latestMarkdown?: string) => {
      if (isSpeaking && audioRef.current) {
        if (isPaused) {
          void audioRef.current.play();
          setIsPaused(false);
        } else {
          audioRef.current.pause();
          setIsPaused(true);
        }
      } else if (!isSynthesizing && latestMarkdown) {
        speak(latestMarkdown);
      }
    },
    [isPaused, isSpeaking, isSynthesizing, speak]
  );

  return {
    isSpeaking,
    isPaused,
    isSynthesizing,
    speak,
    stop,
    togglePlayPause,
  };
}
