import { PanelLeft, Plus, Settings, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AgentStatus,
  AppConfig,
  ChatMessage,
  ConversationSummary,
  ExcelPreview,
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
  "Welche Excel-Tabellen liegen in meinem Ordner?",
  "Prüfe, ob die Reihe ∑ 1/n² konvergiert",
  "Erstelle eine Excel-Tabelle der Primzahlen bis 100",
];

function formatDateLabel(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [agentStatus, setAgentStatus] = useState<AgentStatus>("ready");
  const [statusDetail, setStatusDetail] = useState<string | undefined>();
  const [streamingText, setStreamingText] = useState("");
  const [streamingActivities, setStreamingActivities] = useState<ToolActivity[]>([]);
  const [streamingPreviews, setStreamingPreviews] = useState<ExcelPreview[]>([]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string>("");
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
    lang: config?.speechLang ?? "de-DE",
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
      const [loadedCfg, loadedHistory, convList] = await Promise.all([
        window.opi.getConfig(),
        window.opi.getHistory(),
        window.opi.listConversations(),
      ]);
      setConfig(loadedCfg);
      setMessages(loadedHistory);
      setConversations(convList);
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
  }, [messages, streamingText, streamingActivities, streamingPreviews]);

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
        if (event.excelPreview) {
          const preview = event.excelPreview;
          setStreamingPreviews((prev) => [
            ...prev.filter((p) => p.filePath !== preview.filePath),
            preview,
          ]);
        }
      } else if (event.type === "conversations_changed") {
        setActiveConversationId(event.activeId);
        void window.opi.listConversations().then(setConversations);
      } else if (event.type === "message_done") {
        setStreamingActivities((currentActs) => {
          setStreamingPreviews((currentPreviews) => {
            const doneMsg: ChatMessage = {
              id: event.messageId,
              role: "assistant",
              text: event.fullText,
              timestamp: Date.now(),
              activities: currentActs.length > 0 ? currentActs : undefined,
              excelPreviews: currentPreviews.length > 0 ? currentPreviews : undefined,
            };
            setMessages((prev) => [...prev, doneMsg]);
            return [];
          });
          return [];
        });
        setStreamingText("");
        if (configRef.current?.autoReadAloud) {
          speech.speak(event.fullText);
        }
      } else if (event.type === "error") {
        setStreamingText("");
        setStreamingActivities([]);
        setStreamingPreviews([]);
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
  const hasConversation =
    messages.length > 0 ||
    isBusy ||
    streamingText.length > 0 ||
    streamingPreviews.length > 0;

  const latestAssistantText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m?.role === "assistant" && m.text.trim()) return m.text;
    }
    return undefined;
  }, [messages]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const activeTitle = useMemo(() => {
    const found = conversations.find((c) => c.id === activeConversationId);
    return found?.title ?? "O-Pi";
  }, [activeConversationId, conversations]);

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
      setStreamingPreviews([]);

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
          showToast("Ich höre zu…");
        } else {
          showToast("Aufnahme beendet…");
        }
        void dictation.toggleRecording();
      } else if (action === "send") {
        if (isBusy) {
          void window.opi.abortAgent();
          showToast("Gestoppt");
        } else {
          showToast("Wird gesendet…");
          void sendPrompt();
        }
      } else if (action === "readAloud") {
        if (speech.isSpeaking) {
          speech.togglePlayPause(latestAssistantText);
          showToast(speech.isPaused ? "Vorlesen fortgesetzt" : "Vorlesen pausiert");
        } else if (latestAssistantText) {
          speech.speak(latestAssistantText);
          showToast("Wird vorgelesen…");
        }
      } else if (action === "knobPress") {
        speech.stop();
        showToast("Vorlesen beendet");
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
            showToast(`Schriftgröße: ${saved.fontSize} pt`);
          });
        } else if (cfg.knobMode === "speechRate") {
          const nextRate = Math.min(1.5, Math.max(0.6, Number((cfg.speechRate + dir * 0.1).toFixed(2))));
          void window.opi.saveConfig({ speechRate: nextRate }).then((saved) => {
            setConfig(saved);
            showToast(`Tempo: ${saved.speechRate.toFixed(1)}x`);
          });
        }
      }
    });
  }, [dictation, isBusy, latestAssistantText, sendPrompt, setupOpen, showToast, speech]);

  const handleNewTopic = async () => {
    speech.stop();
    setStreamingText("");
    setStreamingActivities([]);
    setStreamingPreviews([]);
    setMessages([]);
    await window.opi.newSession();
  };

  const handleLoadConversation = async (id: string) => {
    speech.stop();
    setStreamingText("");
    setStreamingActivities([]);
    setStreamingPreviews([]);
    const loaded = await window.opi.loadConversation(id);
    setMessages(loaded);
  };

  const handleDeleteConversation = async (id: string) => {
    const updated = await window.opi.deleteConversation(id);
    setConversations(updated);
    if (id === activeConversationId) {
      setMessages([]);
    }
  };

  const statusLabel = (() => {
    if (dictation.isRecording) return "Hört zu…";
    if (dictation.isTranscribing) return "Erkennt Sprache…";
    if (agentStatus === "working") return statusDetail ?? "Arbeitet…";
    if (agentStatus === "thinking") return "Denkt nach…";
    if (speech.isSynthesizing) return "Bereitet Stimme vor…";
    if (speech.isSpeaking) return speech.isPaused ? "Vorlesen pausiert" : "Liest vor…";
    return "Bereit";
  })();

  const statusClass = dictation.isRecording
    ? "is-listening"
    : isBusy || dictation.isTranscribing || speech.isSynthesizing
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
    <div className={`opi-shell ${sidebarOpen ? "" : "is-sidebar-collapsed"}`}>
      {sidebarOpen && (
        <aside className="sidebar" data-platform={window.opi.platform} aria-label="Gespräche">
          <div className="sidebar__top">
            <button type="button" className="sidebar__new" onClick={() => void handleNewTopic()}>
              <Plus size={15} aria-hidden="true" />
              <span>Neues Gespräch</span>
            </button>
            <input
              type="search"
              className="sidebar__search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Gespräche suchen…"
              aria-label="Gespräche suchen"
            />
          </div>

          <div className="sidebar__section">
            <div className="sidebar__section-label">Gespräche</div>
            <div className="sidebar__list">
              {filteredConversations.length === 0 ? (
                <div className="sidebar__empty">
                  {conversations.length === 0
                    ? "Noch keine Gespräche."
                    : "Keine Treffer."}
                </div>
              ) : (
                filteredConversations.map((c) => (
                  <div
                    key={c.id}
                    className={`sidebar__item ${c.id === activeConversationId ? "is-active" : ""}`}
                  >
                    <button
                      type="button"
                      className="sidebar__item-btn"
                      onClick={() => void handleLoadConversation(c.id)}
                    >
                      <div className="sidebar__item-title">{c.title}</div>
                      <div className="sidebar__item-meta">{formatDateLabel(c.updatedAt)}</div>
                    </button>
                    <button
                      type="button"
                      className="sidebar__item-del"
                      title="Gespräch löschen"
                      aria-label="Gespräch löschen"
                      onClick={() => void handleDeleteConversation(c.id)}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="sidebar__footer">
            <button
              type="button"
              className="sidebar__footer-btn"
              onClick={() => {
                setLastMacropadHit(null);
                setSetupOpen(true);
              }}
            >
              <Settings size={15} aria-hidden="true" />
              <span>Einstellungen</span>
            </button>
          </div>
        </aside>
      )}

      <main className={`opi-main ${!hasConversation ? "is-empty" : ""}`}>
        <header className="topbar" data-platform={window.opi.platform}>
          <div className="topbar__title">
            <button
              type="button"
              className="topbar__toggle"
              onClick={() => setSidebarOpen((o) => !o)}
              title={sidebarOpen ? "Seitenleiste ausblenden" : "Seitenleiste einblenden"}
              aria-label="Seitenleiste umschalten"
            >
              <PanelLeft size={16} aria-hidden="true" />
            </button>
            <span className="topbar__session">{hasConversation ? activeTitle : "O-Pi"}</span>
            <span className="topbar__separator">/</span>
            <span className={`topbar__status ${statusClass}`} role="status">
              <span className="topbar__status-dot" aria-hidden="true" />
              {statusLabel}
            </span>
          </div>

          {!sidebarOpen && (
            <div className="topbar__actions">
              <button type="button" className="topbar__btn" onClick={() => void handleNewTopic()}>
                <Plus size={15} aria-hidden="true" />
                <span>Neu</span>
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
                <span>Einstellungen</span>
              </button>
            </div>
          )}
        </header>

        {!hasConversation ? (
          <section className="new-thread">
            <div className="new-thread__hero">
              <div className="new-thread__logo" aria-hidden="true">
                π
              </div>
              <div className="new-thread__eyebrow">O-Pi Assistent</div>
              <h1>Wie kann ich heute helfen?</h1>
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
                streamingPreviews={streamingPreviews}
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
      </main>

      <ActionToast message={toastMsg} />

      {setupOpen && config && (
        <SetupModal
          config={config}
          voices={speech.voices}
          lastMacropadHit={lastMacropadHit}
          onSave={async (next) => {
            const saved = await window.opi.saveConfig(next);
            setConfig(saved);
            showToast("Einstellungen gespeichert");
          }}
          onClose={() => setSetupOpen(false)}
          onTestVoice={(provider, geminiVoice, rate, voiceName, lang) => {
            const sample =
              "Guten Tag! Hier ist O-Pi. Die Quadratwurzel aus zwei ist ungefähr 1,414.";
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
    </div>
  );
}
