import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useOpiDictation } from "./hooks/use-opi-dictation";
import { useOpiSpeech } from "./hooks/use-opi-speech";

interface OpiVoiceContextValue {
  isRecording: boolean;
  isTranscribing: boolean;
  isSynthesizing: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  hasLatestAssistant: boolean;
  notice: string | null;
  showNotice: (msg: string) => void;
  toggleDictation: () => Promise<void>;
  speakText: (markdown: string) => void;
  toggleReadAloud: () => void;
  stopSpeech: () => void;
  setLatestAssistantText: (text: string | undefined) => void;
  registerDraftAppender: (fn: ((text: string) => void) | null) => void;
  registerSendHandler: (fn: (() => void) | null) => void;
}

const OpiVoiceContext = createContext<OpiVoiceContextValue | null>(null);

export function OpiVoiceProvider({ children }: { readonly children: ReactNode }) {
  const [notice, setNotice] = useState<string | null>(null);
  const [latestAssistantText, setLatestAssistantTextState] = useState<string | undefined>();

  const noticeTimerRef = useRef<number | null>(null);
  const draftAppenderRef = useRef<((text: string) => void) | null>(null);
  const sendHandlerRef = useRef<(() => void) | null>(null);
  const latestTextRef = useRef<string | undefined>(undefined);
  latestTextRef.current = latestAssistantText;

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2000);
  }, []);

  const speech = useOpiSpeech(showNotice);
  const dictation = useOpiDictation({
    onTranscribed: (text) => {
      draftAppenderRef.current?.(text);
    },
    onError: showNotice,
  });

  const speechRef = useRef(speech);
  speechRef.current = speech;
  const dictationRef = useRef(dictation);
  dictationRef.current = dictation;

  const setLatestAssistantText = useCallback((text: string | undefined) => {
    setLatestAssistantTextState(text);
  }, []);

  const registerDraftAppender = useCallback((fn: ((text: string) => void) | null) => {
    draftAppenderRef.current = fn;
  }, []);

  const registerSendHandler = useCallback((fn: (() => void) | null) => {
    sendHandlerRef.current = fn;
  }, []);

  const toggleDictation = useCallback(async () => {
    if (!dictationRef.current.isRecording) {
      speechRef.current.stop();
      showNotice("Ich höre zu…");
    } else {
      showNotice("Aufnahme beendet…");
    }
    await dictationRef.current.toggleRecording();
  }, [showNotice]);

  const toggleReadAloud = useCallback(() => {
    speechRef.current.togglePlayPause(latestTextRef.current);
  }, []);

  useEffect(() => {
    const opi = window.opi;
    if (!opi) return;
    return opi.onMacropadAction((action) => {
      if (action === "dictate") {
        void toggleDictation();
      } else if (action === "send") {
        void (async () => {
          if (dictationRef.current.isRecording) {
            await dictationRef.current.stopRecording();
          }
          sendHandlerRef.current?.();
          showNotice("Gesendet");
        })();
      } else if (action === "readAloud") {
        if (speechRef.current.isSpeaking) {
          speechRef.current.togglePlayPause(latestTextRef.current);
          showNotice(speechRef.current.isPaused ? "Vorlesen fortgesetzt" : "Vorlesen pausiert");
        } else if (latestTextRef.current) {
          speechRef.current.speak(latestTextRef.current);
          showNotice("Wird vorgelesen…");
        }
      } else if (action === "knobPress") {
        speechRef.current.stop();
        showNotice("Vorlesen beendet");
      } else if (action === "knobLeft" || action === "knobRight") {
        const dir = action === "knobRight" ? 1 : -1;
        const pane = document.querySelector<HTMLElement>(".timeline-pane");
        if (pane) {
          pane.scrollBy({ top: dir * 220, behavior: "smooth" });
        }
      }
    });
  }, [showNotice, toggleDictation]);

  const value = useMemo<OpiVoiceContextValue>(
    () => ({
      isRecording: dictation.isRecording,
      isTranscribing: dictation.isTranscribing,
      isSynthesizing: speech.isSynthesizing,
      isSpeaking: speech.isSpeaking,
      isPaused: speech.isPaused,
      hasLatestAssistant: Boolean(latestAssistantText?.trim()),
      notice,
      showNotice,
      toggleDictation,
      speakText: speech.speak,
      toggleReadAloud,
      stopSpeech: speech.stop,
      setLatestAssistantText,
      registerDraftAppender,
      registerSendHandler,
    }),
    [
      dictation.isRecording,
      dictation.isTranscribing,
      latestAssistantText,
      notice,
      registerDraftAppender,
      registerSendHandler,
      setLatestAssistantText,
      showNotice,
      speech.isPaused,
      speech.isSpeaking,
      speech.isSynthesizing,
      speech.speak,
      speech.stop,
      toggleDictation,
      toggleReadAloud,
    ],
  );

  return <OpiVoiceContext.Provider value={value}>{children}</OpiVoiceContext.Provider>;
}

export function useOpiVoice(): OpiVoiceContextValue | null {
  return useContext(OpiVoiceContext);
}

export function OpiComposerVoiceButtons() {
  const voice = useOpiVoice();
  if (!voice) return null;

  return (
    <>
      <button
        type="button"
        className={`opi-voice-btn ${voice.isRecording ? "opi-voice-btn--recording" : ""}`}
        disabled={voice.isTranscribing}
        onClick={() => void voice.toggleDictation()}
        title="Sprechen / Diktieren (Taste 1)"
        aria-label={voice.isRecording ? "Aufnahme stoppen" : "Sprechen"}
      >
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="7.5" y="2.8" width="5" height="8.8" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M4.8 9.8a5.2 5.2 0 0 0 10.4 0M10 15v2.4M7.4 17.4h5.2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <span>
          {voice.isRecording ? "Stoppen" : voice.isTranscribing ? "Erkennt…" : "Sprechen"}
        </span>
      </button>

      {voice.isSpeaking || voice.isSynthesizing ? (
        <>
          <button
            type="button"
            className="opi-voice-btn opi-voice-btn--active"
            disabled={voice.isSynthesizing}
            onClick={voice.toggleReadAloud}
            title="Vorlesen pausieren oder fortsetzen (Taste 3)"
          >
            <span>
              {voice.isSynthesizing
                ? "Lädt…"
                : voice.isPaused
                  ? "Fortsetzen"
                  : "Pause"}
            </span>
          </button>
          <button
            type="button"
            className="opi-voice-btn"
            onClick={voice.stopSpeech}
            title="Vorlesen stoppen"
          >
            <span>Stopp</span>
          </button>
        </>
      ) : (
        <button
          type="button"
          className="opi-voice-btn"
          disabled={!voice.hasLatestAssistant}
          onClick={voice.toggleReadAloud}
          title="Letzte Antwort vorlesen (Taste 3)"
        >
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M3.5 8v4h3.2l4.1 3.4V4.6L6.7 8H3.5ZM13.8 7.2a4.2 4.2 0 0 1 0 5.6M15.8 5.2a7 7 0 0 1 0 9.6"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Vorlesen</span>
        </button>
      )}
    </>
  );
}

export function OpiTimelineSpeakButton({ text }: { readonly text: string }) {
  const voice = useOpiVoice();
  if (!voice || !text.trim()) return null;

  return (
    <button
      type="button"
      className="timeline-item__action"
      title="Diese Antwort vorlesen"
      aria-label="Diese Antwort vorlesen"
      onClick={() => voice.speakText(text)}
    >
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M3.5 8v4h3.2l4.1 3.4V4.6L6.7 8H3.5ZM13.8 7.2a4.2 4.2 0 0 1 0 5.6"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="timeline-item__action-label">Vorlesen</span>
    </button>
  );
}

export function OpiTranscriptSync({
  transcript,
}: {
  readonly transcript: ReadonlyArray<{ readonly kind?: string; readonly role?: string; readonly text?: string }>;
}) {
  const voice = useOpiVoice();
  useEffect(() => {
    if (!voice) return;
    let latest: string | undefined;
    for (let i = transcript.length - 1; i >= 0; i--) {
      const item = transcript[i];
      if (item?.role === "assistant" && typeof item.text === "string" && item.text.trim()) {
        latest = item.text;
        break;
      }
    }
    voice.setLatestAssistantText(latest);
  }, [transcript, voice]);
  return null;
}

export function OpiNoticeBanner() {
  const voice = useOpiVoice();
  if (!voice?.notice) return null;
  return (
    <div className="opi-notice-toast" role="status" aria-live="polite">
      {voice.notice}
    </div>
  );
}
