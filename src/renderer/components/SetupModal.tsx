import { useEffect, useState } from "react";
import {
  DEFAULT_MACROPAD_BINDINGS,
  MACROPAD_SLOTS,
  formatAcceleratorForDisplay,
} from "../../shared/macropad.js";
import {
  CURATED_GEMINI_MODELS,
  type AppConfig,
  type KnobMode,
  type MacropadAction,
  type ThemeMode,
} from "../../shared/types.js";

interface SetupModalProps {
  config: AppConfig;
  voices: SpeechSynthesisVoice[];
  lastMacropadHit: MacropadAction | null;
  onSave: (next: AppConfig) => Promise<void>;
  onClose: () => void;
  onTestVoice: (rate: number, voiceName: string, lang: string) => void;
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
    <div className="opi-modal-backdrop" role="dialog" aria-modal="true" aria-label="Family Setup">
      <div className="opi-modal">
        <div className="opi-modal-header">
          <h2>Family Setup</h2>
          <button type="button" className="opi-btn-secondary" onClick={onClose}>
            Close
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
            1. AI & Files
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "display"}
            className={`opi-tab ${tab === "display" ? "is-active" : ""}`}
            onClick={() => setTab("display")}
          >
            2. Display & Voice
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "macropad"}
            className={`opi-tab ${tab === "macropad" ? "is-active" : ""}`}
            onClick={() => setTab("macropad")}
          >
            3. Macropad (3 Keys + Knob)
          </button>
        </div>

        {tab === "ai" && (
          <div>
            <div className="opi-field">
              <label htmlFor="opi-api-key">Google Gemini API Key</label>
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
                  className="opi-btn-secondary"
                  onClick={() => setShowKey((s) => !s)}
                >
                  {showKey ? "Hide" : "Show"}
                </button>
                <button
                  type="button"
                  className="opi-btn-secondary"
                  onClick={handleTestKey}
                  disabled={testingKey}
                >
                  {testingKey ? "Testing…" : "Test Key"}
                </button>
              </div>
              {keyStatus && (
                <small style={{ color: keyStatus.ok ? "var(--opi-read)" : "var(--opi-speak)", fontWeight: 700 }}>
                  {keyStatus.message}
                </small>
              )}
              <small>
                Free-tier API keys are available at{" "}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                  aistudio.google.com/apikey
                </a>
                . You can attach a credit card in Google Cloud later if he needs higher limits.
              </small>
            </div>

            <div className="opi-field">
              <label htmlFor="opi-model-select">Gemini Model</label>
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
                    {m.label} — {m.tierHint}
                  </option>
                ))}
                {!isCuratedModel && <option value="__custom__">Custom ({draft.modelId})</option>}
              </select>
              <small>
                {CURATED_GEMINI_MODELS.find((m) => m.id === draft.modelId)?.description ??
                  "Custom Gemini model ID."}
              </small>
            </div>

            <div className="opi-field">
              <label htmlFor="opi-workspace">Research & Documents Folder</label>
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
                <button type="button" className="opi-btn-secondary" onClick={handlePickWorkspace}>
                  Browse…
                </button>
              </div>
              <small>
                O-Pi starts here when looking for Excel spreadsheets, notes, and research files.
              </small>
            </div>
          </div>
        )}

        {tab === "display" && (
          <div>
            <div className="opi-field">
              <label htmlFor="opi-theme">High-Contrast Theme</label>
              <select
                id="opi-theme"
                className="opi-select"
                value={draft.theme}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, theme: e.target.value as ThemeMode }))
                }
              >
                <option value="light-hc">Warm Ivory (High Contrast Light)</option>
                <option value="dark-hc">Deep Charcoal (High Contrast Dark)</option>
                <option value="pure-hc">Pure Black & White (Maximum Contrast)</option>
              </select>
            </div>

            <div className="opi-field">
              <label htmlFor="opi-fontsize">Text Size: {draft.fontSize} pt</label>
              <input
                id="opi-fontsize"
                type="range"
                min={20}
                max={42}
                step={2}
                value={draft.fontSize}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, fontSize: Number(e.target.value) }))
                }
                style={{ width: "100%" }}
              />
            </div>

            <div className="opi-field">
              <label htmlFor="opi-voice">Speaking Voice</label>
              <select
                id="opi-voice"
                className="opi-select"
                value={draft.speechVoice}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, speechVoice: e.target.value }))
                }
              >
                <option value="">System Default Voice</option>
                {voices.map((v) => (
                  <option key={`${v.name}-${v.lang}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            <div className="opi-field">
              <label htmlFor="opi-rate">Reading Speed: {draft.speechRate.toFixed(2)}x</label>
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
                  className="opi-btn-secondary"
                  onClick={() => onTestVoice(draft.speechRate, draft.speechVoice, draft.speechLang)}
                >
                  Test Voice
                </button>
              </div>
            </div>

            <div className="opi-field">
              <label htmlFor="opi-lang">Dictation & Speech Language</label>
              <input
                id="opi-lang"
                className="opi-input"
                type="text"
                value={draft.speechLang}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, speechLang: e.target.value }))
                }
              />
              <small>Examples: en-US, en-GB, it-IT, de-DE, fr-FR</small>
            </div>

            <div className="opi-field">
              <label className="opi-row" style={{ cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={draft.autoReadAloud}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, autoReadAloud: e.target.checked }))
                  }
                  style={{ width: 22, height: 22 }}
                />
                <span>Automatically read O-Pi&apos;s answers aloud when finished</span>
              </label>
            </div>
          </div>
        )}

        {tab === "macropad" && (
          <div>
            <div className="opi-field">
              <label htmlFor="opi-knob-mode">Rotary Knob Mode</label>
              <select
                id="opi-knob-mode"
                className="opi-select"
                value={draft.knobMode}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, knobMode: e.target.value as KnobMode }))
                }
              >
                <option value="scroll">Scroll Conversation Up / Down</option>
                <option value="fontSize">Adjust Text Size Larger / Smaller</option>
                <option value="speechRate">Adjust Reading Speed Faster / Slower</option>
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
                  style={{ width: 22, height: 22 }}
                />
                <span>
                  Enable global shortcuts (pressing Key 1–3 brings O-Pi to the front from any app)
                </span>
              </label>
            </div>

            <p style={{ margin: "8px 0 12px" }}>
              <strong>Live Macropad Tester:</strong> Press a button or turn the knob on your USB
              macropad to see it light up below.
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
                      <div style={{ fontSize: 13 }}>{slot.title}</div>
                    </div>
                    <div style={{ fontSize: 14 }}>
                      {formatAcceleratorForDisplay(draft.macropad[slot.action], isMac)}
                    </div>
                    <input
                      className="opi-input"
                      aria-label={`${slot.hardwareLabel} shortcut`}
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
                className="opi-btn-secondary"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    macropad: { ...DEFAULT_MACROPAD_BINDINGS },
                  }))
                }
              >
                Reset Shortcuts to Defaults
              </button>
            </div>
          </div>
        )}

        <div className="opi-modal-footer">
          <button type="button" className="opi-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="opi-btn-secondary"
            style={{
              background: "var(--opi-accent)",
              color: "var(--opi-accent-ink)",
            }}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save & Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
