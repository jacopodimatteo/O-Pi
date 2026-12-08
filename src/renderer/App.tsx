import { PlusCircle, Settings } from "lucide-react";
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
    rate: config?.speechRate ?? 0.9,
    voiceName: config?.speechVoice ?? "",
    lang: config?.speechLang ?? "en-US",
  });

  const dictation = useDictation({
    onTranscribed: (text) => {
      setInputText((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
    },
    onError: (err) => {
      showToast(err);
    },
  });

  // Load initial config and history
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

  // Apply theme & font size to document root
  useEffect(() => {
    if (!config) return;
    document.documentElement.setAttribute("data-theme", config.theme);
    document.documentElement.style.setProperty("--opi-font-size", `${config.fontSize}px`);
  }, [config]);

  // Auto-scroll when messages or streaming text change
  useEffect(() => {
    const el = messagesRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, streamingText, streamingActivities]);

  // Subscribe to agent stream events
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

  // Keyboard shortcut to open Family Setup: Cmd/Ctrl + Shift + ,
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

  // Handle macropad actions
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
          showToast("Stopped O-Pi");
        } else {
          showToast("Sending…");
          void sendPrompt();
        }
      } else if (action === "readAloud") {
        if (speech.isSpeaking) {
          speech.togglePlayPause(latestAssistantText);
          showToast(speech.isPaused ? "Resumed Reading" : "Paused Reading");
        } else if (latestAssistantText) {
          speech.speak(latestAssistantText);
          showToast("Reading Aloud…");
        }
      } else if (action === "knobPress") {
        speech.stop();
        showToast("Stopped Reading");
      } else if (action === "knobLeft" || action === "knobRight") {
        const cfg = configRef.current;
        if (!cfg) return;
        const dir = action === "knobRight" ? 1 : -1;

        if (cfg.knobMode === "scroll") {
          messagesRef.current?.scrollBy({ top: dir * 240, behavior: "smooth" });
        } else if (cfg.knobMode === "fontSize") {
          const nextSize = Math.min(42, Math.max(20, cfg.fontSize + dir * 2));
          void window.opi.saveConfig({ fontSize: nextSize }).then((saved) => {
            setConfig(saved);
            showToast(`Text Size: ${saved.fontSize} pt`);
          });
        } else if (cfg.knobMode === "speechRate") {
          const nextRate = Math.min(1.5, Math.max(0.6, Number((cfg.speechRate + dir * 0.1).toFixed(2))));
          void window.opi.saveConfig({ speechRate: nextRate }).then((saved) => {
            setConfig(saved);
            showToast(`Reading Speed: ${saved.speechRate.toFixed(1)}x`);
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
    showToast("Started a new topic");
  };

  const statusLabel = (() => {
    if (dictation.isRecording) return "Listening…";
    if (dictation.isTranscribing) return "Transcribing…";
    if (agentStatus === "working") return statusDetail ?? "Working on files…";
    if (agentStatus === "thinking") return "Thinking…";
    if (speech.isSpeaking) return speech.isPaused ? "Reading Paused" : "Reading Aloud…";
    return "Ready";
  })();

  const statusClass = dictation.isRecording
    ? "is-listening"
    : isBusy || dictation.isTranscribing
    ? "is-busy"
    : "";

  return (
    <main className="opi-shell">
      <header className="opi-topbar">
        <div className="opi-brand">
          <h1 className="opi-title">O-Pi</h1>
          <span className={`opi-status-pill ${statusClass}`} role="status">
            <span className="opi-status-dot" aria-hidden="true" />
            {statusLabel}
          </span>
        </div>

        <div className="opi-topbar-actions">
          <button type="button" className="opi-btn-secondary" onClick={handleNewTopic}>
            <PlusCircle size={20} aria-hidden="true" />
            New Topic
          </button>
          <button
            type="button"
            className="opi-btn-secondary"
            onClick={() => {
              setLastMacropadHit(null);
              setSetupOpen(true);
            }}
          >
            <Settings size={20} aria-hidden="true" />
            Family Setup
          </button>
        </div>
      </header>

      <MessageList
        messages={messages}
        streamingText={streamingText}
        streamingActivities={streamingActivities}
        isBusy={isBusy}
        onSpeakMessage={(text) => speech.speak(text)}
        onPickSuggestion={(prompt) => void sendPrompt(prompt)}
        containerRef={messagesRef}
      />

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
          onTestVoice={(rate, voiceName, lang) => {
            if (!("speechSynthesis" in window)) return;
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(
              "Hello! This is O-Pi. The square root of 2 is approximately 1.414."
            );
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
