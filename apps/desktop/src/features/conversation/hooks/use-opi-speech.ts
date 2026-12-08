import { useCallback, useEffect, useRef, useState } from "react";
import { prepareTextForSpeech } from "../../../lib/math-speech";

export function useOpiSpeech(onError?: (msg: string) => void) {
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const runIdRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef(0);
  const streamDoneRef = useRef(false);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const teardownAudio = useCallback(() => {
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    nextStartTimeRef.current = 0;
    activeSourcesRef.current = 0;
    streamDoneRef.current = false;
  }, []);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    void window.opi?.stopTts();
    teardownAudio();
    setIsSynthesizing(false);
    setIsSpeaking(false);
    setIsPaused(false);
  }, [teardownAudio]);

  useEffect(() => {
    const opi = window.opi;
    if (!opi) return;

    const unsubChunk = opi.onTtsChunk(({ runId, audioBase64, sampleRate }) => {
      if (runId !== runIdRef.current) return;

      let ctx = audioCtxRef.current;
      if (!ctx) {
        ctx = new AudioContext({ sampleRate });
        audioCtxRef.current = ctx;
        nextStartTimeRef.current = ctx.currentTime + 0.04;
      }

      const binary = atob(audioBase64);
      const byteLen = binary.length;
      const bytes = new Uint8Array(byteLen);
      for (let i = 0; i < byteLen; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const sampleCount = Math.floor(byteLen / 2);
      if (sampleCount === 0) return;

      const view = new DataView(bytes.buffer);
      const floatData = new Float32Array(sampleCount);
      for (let i = 0; i < sampleCount; i++) {
        floatData[i] = view.getInt16(i * 2, true) / 32768;
      }

      const buffer = ctx.createBuffer(1, sampleCount, sampleRate);
      buffer.copyToChannel(floatData, 0);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);

      const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
      nextStartTimeRef.current = startAt + buffer.duration;
      activeSourcesRef.current += 1;

      setIsSynthesizing(false);
      setIsSpeaking(true);

      source.onended = () => {
        activeSourcesRef.current = Math.max(0, activeSourcesRef.current - 1);
        if (
          runId === runIdRef.current &&
          streamDoneRef.current &&
          activeSourcesRef.current === 0
        ) {
          teardownAudio();
          setIsSpeaking(false);
          setIsPaused(false);
        }
      };

      source.start(startAt);
    });

    const unsubDone = opi.onTtsDone(({ runId }) => {
      if (runId !== runIdRef.current) return;
      streamDoneRef.current = true;
      setIsSynthesizing(false);
      if (activeSourcesRef.current === 0) {
        teardownAudio();
        setIsSpeaking(false);
        setIsPaused(false);
      }
    });

    const unsubErr = opi.onTtsError(({ runId, message }) => {
      if (runId !== runIdRef.current) return;
      teardownAudio();
      setIsSynthesizing(false);
      setIsSpeaking(false);
      setIsPaused(false);
      onErrorRef.current?.(message);
    });

    return () => {
      unsubChunk();
      unsubDone();
      unsubErr();
      teardownAudio();
    };
  }, [teardownAudio]);

  const speak = useCallback(
    (markdown: string) => {
      const opi = window.opi;
      if (!opi) return;
      const spoken = prepareTextForSpeech(markdown);
      if (!spoken) return;

      stop();
      const myRunId = ++runIdRef.current;
      streamDoneRef.current = false;
      setIsSynthesizing(true);
      setIsPaused(false);
      void opi.startTts(myRunId, spoken, "Kore", "de-DE");
    },
    [stop],
  );

  const togglePlayPause = useCallback(
    (latestMarkdown?: string) => {
      const ctx = audioCtxRef.current;
      if (isSpeaking && ctx) {
        if (isPaused) {
          void ctx.resume();
          setIsPaused(false);
        } else {
          void ctx.suspend();
          setIsPaused(true);
        }
      } else if (!isSynthesizing && latestMarkdown) {
        speak(latestMarkdown);
      }
    },
    [isPaused, isSpeaking, isSynthesizing, speak],
  );

  return {
    isSynthesizing,
    isSpeaking,
    isPaused,
    speak,
    stop,
    togglePlayPause,
  };
}
