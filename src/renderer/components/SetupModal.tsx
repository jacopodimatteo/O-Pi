import { useEffect, useState } from "react";
import {
  DEFAULT_MACROPAD_BINDINGS,
  MACROPAD_SLOTS,
  formatAcceleratorForDisplay,
} from "../../shared/macropad.js";
import {
  CURATED_GEMINI_MODELS,
  GEMINI_TTS_VOICES,
  type AppConfig,
  type KnobMode,
  type MacropadAction,
  type ThemeMode,
  type TtsProvider,
} from "../../shared/types.js";

interface SetupModalProps {
  config: AppConfig;
  voices: SpeechSynthesisVoice[];
  lastMacropadHit: MacropadAction | null;
  onSave: (next: AppConfig) => Promise<void>;
  onClose: () => void;
  onTestVoice: (
    provider: TtsProvider,
    geminiVoice: string,
    rate: number,
    voiceName: string,
    lang: string
  ) => void;
}

type SetupTab = "ai" | "display" | "macropad";

export function SetupModal({
  config,
  voices,
  lastMacropadHit,
  onSave,
  onClose,
  onTestVoice,
}: SetupModalProps) {
  const [tab, setTab] = useState<SetupTab>("ai");
  const [draft, setDraft] = useState<AppConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingKey, setTestingKey] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const isMac = window.opi.platform === "darwin";

  const handleTestKey = async () => {
    setTestingKey(true);
    setKeyStatus(null);
    try {
      const res = await window.opi.testApiKey(draft.geminiApiKey);
      setKeyStatus(res);
    } finally {
      setTestingKey(false);
    }
  };

  const handlePickWorkspace = async () => {
    const picked = await window.opi.pickWorkspace();
    if (picked) {
      setDraft((prev) => ({ ...prev, workspaceDir: picked }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const isCuratedModel = CURATED_GEMINI_MODELS.some((m) => m.id === draft.modelId);

  return (
    <div className="opi-modal-backdrop" role="dialog" aria-modal="true" aria-label="Einstellungen">
      <div className="opi-modal">
        <div className="opi-modal-header">
          <h2>Einstellungen</h2>
          <button type="button" className="opi-btn" onClick={onClose}>
            Schließen
          </button>
        </div>

        <div className="opi-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "ai"}
            className={`opi-tab ${tab === "ai" ? "is-active" : ""}`}
            onClick={() => setTab("ai")}
          >
            KI & Ordner
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "display"}
            className={`opi-tab ${tab === "display" ? "is-active" : ""}`}
            onClick={() => setTab("display")}
          >
            Anzeige & Stimme
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "macropad"}
            className={`opi-tab ${tab === "macropad" ? "is-active" : ""}`}
            onClick={() => setTab("macropad")}
          >
            Tastenfeld
          </button>
        </div>

        {tab === "ai" && (
          <div>
            <div className="opi-field">
              <label htmlFor="opi-api-key">Google Gemini API-Schlüssel</label>
              <div className="opi-row">
                <input
                  id="opi-api-key"
                  className="opi-input"
                  type={showKey ? "text" : "password"}
                  value={draft.geminiApiKey}
                  placeholder="AIza..."
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, geminiApiKey: e.target.value }))
                  }
                />
                <button
                  type="button"
                  className="opi-btn"
                  onClick={() => setShowKey((s) => !s)}
                >
                  {showKey ? "Verbergen" : "Anzeigen"}
                </button>
                <button
                  type="button"
                  className="opi-btn"
                  onClick={handleTestKey}
                  disabled={testingKey}
                >
                  {testingKey ? "Prüfe…" : "Schlüssel testen"}
                </button>
              </div>
              {keyStatus && (
                <small style={{ color: keyStatus.ok ? "var(--success)" : "var(--error)", fontWeight: 600 }}>
                  {keyStatus.message}
                </small>
              )}
              <small>
                Kostenlose API-Schlüssel gibt es unter{" "}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                  aistudio.google.com/apikey
                </a>
                .
              </small>
            </div>

            <div className="opi-field">
              <label htmlFor="opi-model-select">Gemini-Modell</label>
              <select
                id="opi-model-select"
                className="opi-select"
                value={isCuratedModel ? draft.modelId : "__custom__"}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val !== "__custom__") {
                    setDraft((prev) => ({ ...prev, modelId: val }));
                  }
                }}
              >
                {CURATED_GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
                {!isCuratedModel && <option value="__custom__">Benutzerdefiniert ({draft.modelId})</option>}
              </select>
              <small>
                {CURATED_GEMINI_MODELS.find((m) => m.id === draft.modelId)?.description ??
                  "Benutzerdefiniertes Gemini-Modell."}
              </small>
            </div>

            <div className="opi-field">
              <label htmlFor="opi-workspace">Arbeits- & Dokumentenordner</label>
              <div className="opi-row">
                <input
                  id="opi-workspace"
                  className="opi-input"
                  type="text"
                  value={draft.workspaceDir}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, workspaceDir: e.target.value }))
                  }
                />
                <button type="button" className="opi-btn" onClick={handlePickWorkspace}>
                  Auswählen…
                </button>
              </div>
              <small>
                Hier sucht O-Pi nach Excel-Tabellen, Notizen und Forschungsdateien.
              </small>
            </div>
          </div>
        )}

        {tab === "display" && (
          <div>
            <div className="opi-field">
              <label htmlFor="opi-theme">Erscheinungsbild</label>
              <select
                id="opi-theme"
                className="opi-select"
                value={draft.theme}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, theme: e.target.value as ThemeMode }))
                }
              >
                <option value="light">Hell (Standard)</option>
                <option value="dark">Dunkel</option>
              </select>
            </div>

            <div className="opi-field">
              <label htmlFor="opi-fontsize">Schriftgröße: {draft.fontSize} pt</label>
              <input
                id="opi-fontsize"
                type="range"
                min={16}
                max={36}
                step={2}
                value={draft.fontSize}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, fontSize: Number(e.target.value) }))
                }
                style={{ width: "100%" }}
              />
            </div>

            <div className="opi-field">
              <label htmlFor="opi-tts-provider">Vorlese-Stimme</label>
              <select
                id="opi-tts-provider"
                className="opi-select"
                value={draft.ttsProvider}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    ttsProvider: e.target.value as TtsProvider,
                  }))
                }
              >
                <option value="gemini">Gemini KI-Stimme (Natürlich)</option>
                <option value="system">Systemstimme (Offline)</option>
              </select>
            </div>

            {draft.ttsProvider === "gemini" ? (
              <div className="opi-field">
                <label htmlFor="opi-gemini-voice">Gemini-Stimme</label>
                <select
                  id="opi-gemini-voice"
                  className="opi-select"
                  value={draft.geminiTtsVoice}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, geminiTtsVoice: e.target.value }))
                  }
                >
                  {GEMINI_TTS_VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="opi-field">
                <label htmlFor="opi-voice">Systemstimme</label>
                <select
                  id="opi-voice"
                  className="opi-select"
                  value={draft.speechVoice}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, speechVoice: e.target.value }))
                  }
                >
                  <option value="">Standard-Systemstimme</option>
                  {voices.map((v) => (
                    <option key={`${v.name}-${v.lang}`} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="opi-field">
              <label htmlFor="opi-rate">Vorlesegeschwindigkeit: {draft.speechRate.toFixed(2)}x</label>
              <div className="opi-row">
                <input
                  id="opi-rate"
                  type="range"
                  min={0.6}
                  max={1.5}
                  step={0.05}
                  value={draft.speechRate}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, speechRate: Number(e.target.value) }))
                  }
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className="opi-btn"
                  onClick={() =>
                    onTestVoice(
                      draft.ttsProvider,
                      draft.geminiTtsVoice,
                      draft.speechRate,
                      draft.speechVoice,
                      draft.speechLang
                    )
                  }
                >
                  Stimme testen
                </button>
              </div>
            </div>

            <div className="opi-field">
              <label htmlFor="opi-lang">Sprache für Diktat & Vorlesen</label>
              <input
                id="opi-lang"
                className="opi-input"
                type="text"
                value={draft.speechLang}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, speechLang: e.target.value }))
                }
              />
              <small>Beispiele: de-DE, en-US, en-GB, fr-FR</small>
            </div>

            <div className="opi-field">
              <label className="opi-row" style={{ cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={draft.autoReadAloud}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, autoReadAloud: e.target.checked }))
                  }
                />
                <span>Antworten von O-Pi automatisch vorlesen</span>
              </label>
            </div>
          </div>
        )}

        {tab === "macropad" && (
          <div>
            <div className="opi-field">
              <label htmlFor="opi-knob-mode">Funktion des Drehknopfs</label>
              <select
                id="opi-knob-mode"
                className="opi-select"
                value={draft.knobMode}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, knobMode: e.target.value as KnobMode }))
                }
              >
                <option value="scroll">Unterhaltung hoch / runter scrollen</option>
                <option value="fontSize">Schriftgröße größer / kleiner</option>
                <option value="speechRate">Vorlesegeschwindigkeit schneller / langsamer</option>
              </select>
            </div>

            <div className="opi-field">
              <label className="opi-row" style={{ cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={draft.globalMacropadShortcuts}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      globalMacropadShortcuts: e.target.checked,
                    }))
                  }
                />
                <span>
                  Globale Kurzbefehle aktivieren (holt O-Pi beim Tastendruck in den Vordergrund)
                </span>
              </label>
            </div>

            <p style={{ margin: "8px 0 10px", fontSize: 13, color: "var(--muted)" }}>
              <strong>Live-Test:</strong> Drücken Sie eine Taste oder drehen Sie den Knopf am
              USB-Tastenfeld, um die Belegung zu prüfen.
            </p>

            <div className="opi-macropad-grid">
              {MACROPAD_SLOTS.map((slot) => {
                const isHit = lastMacropadHit === slot.action;
                return (
                  <div
                    key={slot.action}
                    className={`opi-macropad-row ${isHit ? "is-hit" : ""}`}
                  >
                    <div>
                      <strong>{slot.hardwareLabel}</strong>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{slot.title}</div>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {formatAcceleratorForDisplay(draft.macropad[slot.action], isMac)}
                    </div>
                    <input
                      className="opi-input"
                      aria-label={`${slot.hardwareLabel} Kurzbefehl`}
                      value={draft.macropad[slot.action]}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          macropad: {
                            ...prev.macropad,
                            [slot.action]: e.target.value,
                          },
                        }))
                      }
                    />
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 12 }}>
              <button
                type="button"
                className="opi-btn"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    macropad: { ...DEFAULT_MACROPAD_BINDINGS },
                  }))
                }
              >
                Standardwerte wiederherstellen
              </button>
            </div>
          </div>
        )}

        <div className="opi-modal-footer">
          <button type="button" className="opi-btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="opi-btn opi-btn--primary"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? "Speichern…" : "Speichern"}
          </button>
        </div>
      </div>
    </div>
  );
}
