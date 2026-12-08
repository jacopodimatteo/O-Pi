import { Plus, Settings } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AgentStatus,
  AppConfig,
  ChatMessage,
  MacropadAction,
  StreamEvent,
  ToolActivity,
} from "../shared/types.js";
import { ActionToast } from "./components/ActionToast.js";
import { Composer } from "./components/Composer.js";
import { MessageList } from "./components/MessageList.js";
import { SetupModal } from "./components/SetupModal.js";
import { useDictation } from "./hooks/useDictation.js";
import { useSpeech } from "./hooks/useSpeech.js";

const EXAMPLE_PROMPTS = [
  "List the Excel spreadsheets in my folder",
  "Check whether ∑ 1/n² converges",
  "Create an Excel table of primes up to 100",
];

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [agentStatus, setAgentStatus] = useState<AgentStatus>("ready");
  const [statusDetail, setStatusDetail] = useState<string | undefined>();
  const [streamingText, setStreamingText] = useState("");
  const [streamingActivities, setStreamingActivities] = useState<ToolActivity[]>([]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [lastMacropadHit, setLastMacropadHit] = useState<MacropadAction | null>(null);

  const messagesRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const configRef = useRef<AppConfig | null>(null);
  configRef.current = config;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 1800);
  }, []);

  const speech = useSpeech({
    provider: config?.ttsProvider ?? "gemini",
    rate: config?.speechRate ?? 0.9,
    voiceName: config?.speechVoice ?? "",
    lang: config?.speechLang ?? "en-US",
    onNotice: showToast,
  });

  const dictation = useDictation({
    onTranscribed: (text) => {
      setInputText((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
    },
    onError: (err) => {
      showToast(err);
    },
  });

  useEffect(() => {
    void (async () => {
      const [loadedCfg, loadedHistory] = await Promise.all([
        window.opi.getConfig(),
        window.opi.getHistory(),
      ]);
      setConfig(loadedCfg);
      setMessages(loadedHistory);
      if (!loadedCfg.geminiApiKey.trim()) {
        setSetupOpen(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!config) return;
    document.documentElement.setAttribute("data-theme", config.theme);
    document.documentElement.style.setProperty("--opi-font-size", `${config.fontSize}px`);
  }, [config]);

  useEffect(() => {
    const el = messagesRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, streamingText, streamingActivities]);

  useEffect(() => {
    return window.opi.onStreamEvent((event: StreamEvent) => {
      if (event.type === "status") {
        setAgentStatus(event.status);
        setStatusDetail(event.detail);
      } else if (event.type === "text_delta") {
        setStreamingText((prev) => prev + event.delta);
      } else if (event.type === "tool_start") {
        setStreamingActivities((prev) => [...prev, event.activity]);
      } else if (event.type === "tool_end") {
        setStreamingActivities((prev) =>
          prev.map((a) =>
            a.id === event.activityId
              ? { ...a, status: event.status, summary: event.summary ?? a.summary }
              : a
          )
        );
      } else if (event.type === "message_done") {
        setStreamingActivities((currentActs) => {
          const doneMsg: ChatMessage = {
            id: event.messageId,
            role: "assistant",
            text: event.fullText,
            timestamp: Date.now(),
            activities: currentActs.length > 0 ? currentActs : undefined,
          };
          setMessages((prev) => [...prev, doneMsg]);
          return [];
        });
        setStreamingText("");
        if (configRef.current?.autoReadAloud) {
          speech.speak(event.fullText);
        }
      } else if (event.type === "error") {
        setStreamingText("");
        setStreamingActivities([]);
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            text: event.message,
            timestamp: Date.now(),
            isError: true,
          },
        ]);
      }
    });
  }, [speech]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === ",") {
        e.preventDefault();
        setSetupOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isBusy = agentStatus === "thinking" || agentStatus === "working";
  const hasConversation = messages.length > 0 || isBusy || streamingText.length > 0;

  const latestAssistantText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m?.role === "assistant" && m.text.trim()) return m.text;
    }
    return undefined;
  }, [messages]);

  const sendPrompt = useCallback(
    async (explicitText?: string) => {
      if (isBusy) return;
      let textToSend = (explicitText ?? inputText).trim();

      if (!explicitText && dictation.isRecording) {
        const dictated = await dictation.stopRecording();
        textToSend = [inputText.trim(), dictated.trim()].filter(Boolean).join(" ").trim();
      }

      if (!textToSend) return;

      speech.stop();
      if (!explicitText) {
        setInputText("");
      }
      setStreamingText("");
      setStreamingActivities([]);

      setMessages((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: "user",
          text: textToSend,
          timestamp: Date.now(),
        },
      ]);

      await window.opi.sendMessage(textToSend);
    },
    [dictation, inputText, isBusy, speech]
  );

  useEffect(() => {
    return window.opi.onMacropadAction((action: MacropadAction) => {
      setLastMacropadHit(action);

      if (setupOpen) {
        return;
      }

      if (action === "dictate") {
        if (!dictation.isRecording) {
          speech.stop();
          showToast("Listening…");
        } else {
          showToast("Stopping dictation…");
        }
        void dictation.toggleRecording();
      } else if (action === "send") {
        if (isBusy) {
          void window.opi.abortAgent();
          showToast("Stopped");
        } else {
          showToast("Sending…");
          void sendPrompt();
        }
      } else if (action === "readAloud") {
        if (speech.isSpeaking) {
          speech.togglePlayPause(latestAssistantText);
          showToast(speech.isPaused ? "Resumed reading" : "Paused reading");
        } else if (latestAssistantText) {
          speech.speak(latestAssistantText);
          showToast("Reading aloud…");
        }
      } else if (action === "knobPress") {
        speech.stop();
        showToast("Stopped reading");
      } else if (action === "knobLeft" || action === "knobRight") {
        const cfg = configRef.current;
        if (!cfg) return;
        const dir = action === "knobRight" ? 1 : -1;

        if (cfg.knobMode === "scroll") {
          messagesRef.current?.scrollBy({ top: dir * 220, behavior: "smooth" });
        } else if (cfg.knobMode === "fontSize") {
          const nextSize = Math.min(36, Math.max(16, cfg.fontSize + dir * 2));
          void window.opi.saveConfig({ fontSize: nextSize }).then((saved) => {
            setConfig(saved);
            showToast(`Text size: ${saved.fontSize} pt`);
          });
        } else if (cfg.knobMode === "speechRate") {
          const nextRate = Math.min(1.5, Math.max(0.6, Number((cfg.speechRate + dir * 0.1).toFixed(2))));
          void window.opi.saveConfig({ speechRate: nextRate }).then((saved) => {
            setConfig(saved);
            showToast(`Reading speed: ${saved.speechRate.toFixed(1)}x`);
          });
        }
      }
    });
  }, [dictation, isBusy, latestAssistantText, sendPrompt, setupOpen, showToast, speech]);

  const handleNewTopic = async () => {
    speech.stop();
    setStreamingText("");
    setStreamingActivities([]);
    setMessages([]);
    await window.opi.newSession();
  };

  const statusLabel = (() => {
    if (dictation.isRecording) return "Listening…";
    if (dictation.isTranscribing) return "Transcribing…";
    if (agentStatus === "working") return statusDetail ?? "Working…";
    if (agentStatus === "thinking") return "Thinking…";
    if (speech.isSynthesizing) return "Preparing voice…";
    if (speech.isSpeaking) return speech.isPaused ? "Reading paused" : "Reading aloud…";
    return "Ready";
  })();

  const statusClass = dictation.isRecording
    ? "is-listening"
    : isBusy || dictation.isTranscribing
    ? "is-busy"
    : "";

  const composerElement = (
    <Composer
      inputText={inputText}
      onInputChange={setInputText}
      isRecording={dictation.isRecording}
      isTranscribing={dictation.isTranscribing}
      audioLevel={dictation.audioLevel}
      isBusy={isBusy}
      isSpeaking={speech.isSpeaking}
      isPaused={speech.isPaused}
      hasLatestAssistant={Boolean(latestAssistantText)}
      onToggleSpeak={() => {
        if (!dictation.isRecording) speech.stop();
        void dictation.toggleRecording();
      }}
      onSend={() => void sendPrompt()}
      onAbort={() => void window.opi.abortAgent()}
      onToggleReadAloud={() => speech.togglePlayPause(latestAssistantText)}
      onStopReading={() => speech.stop()}
    />
  );

  return (
    <main className={`opi-main ${!hasConversation ? "is-empty" : ""}`}>
      <header className="topbar" data-platform={window.opi.platform}>
        <div className="topbar__title">
          <span className="topbar__session">O-Pi</span>
          <span className="topbar__separator">/</span>
          <span className={`topbar__status ${statusClass}`} role="status">
            <span className="topbar__status-dot" aria-hidden="true" />
            {statusLabel}
          </span>
        </div>

        <div className="topbar__actions">
          <button type="button" className="topbar__btn" onClick={handleNewTopic}>
            <Plus size={15} aria-hidden="true" />
            <span>New</span>
          </button>
          <button
            type="button"
            className="topbar__btn"
            onClick={() => {
              setLastMacropadHit(null);
              setSetupOpen(true);
            }}
          >
            <Settings size={15} aria-hidden="true" />
            <span>Setup</span>
          </button>
        </div>
      </header>

      {!hasConversation ? (
        <section className="new-thread">
          <div className="new-thread__hero">
            <div className="new-thread__logo" aria-hidden="true">
              π
            </div>
            <div className="new-thread__eyebrow">O-Pi Assistant</div>
            <h1>How can I help today?</h1>
          </div>

          <div className="new-thread__composer">{composerElement}</div>

          <div className="new-thread__suggestions">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="new-thread__chip"
                onClick={() => void sendPrompt(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <>
          <div className="opi-canvas">
            <MessageList
              messages={messages}
              streamingText={streamingText}
              streamingActivities={streamingActivities}
              isBusy={isBusy}
              onSpeakMessage={(text) => speech.speak(text)}
              containerRef={messagesRef}
            />
          </div>
          <footer className="composer">
            <div className="composer__inner">{composerElement}</div>
          </footer>
        </>
      )}

      <ActionToast message={toastMsg} />

      {setupOpen && config && (
        <SetupModal
          config={config}
          voices={speech.voices}
          lastMacropadHit={lastMacropadHit}
          onSave={async (next) => {
            const saved = await window.opi.saveConfig(next);
            setConfig(saved);
            showToast("Settings saved");
          }}
          onClose={() => setSetupOpen(false)}
          onTestVoice={(provider, geminiVoice, rate, voiceName, lang) => {
            const sample =
              "Hello! This is O-Pi. The square root of 2 is approximately 1.414.";
            if (provider === "gemini") {
              void window.opi.saveConfig({ geminiTtsVoice: geminiVoice, speechRate: rate }).then(() => {
                speech.speak(sample);
              });
              return;
            }
            if (!("speechSynthesis" in window)) return;
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(sample);
            utter.rate = rate;
            utter.lang = lang;
            const v = speech.voices.find((item) => item.name === voiceName);
            if (v) utter.voice = v;
            window.speechSynthesis.speak(utter);
          }}
        />
      )}
    </main>
  );
}
