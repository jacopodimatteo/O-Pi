import { ArrowUp, Mic, MicOff, Pause, Play, Square, Volume2 } from "lucide-react";

interface ComposerProps {
  inputText: string;
  onInputChange: (val: string) => void;
  isRecording: boolean;
  isTranscribing: boolean;
  audioLevel: number;
  isBusy: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  hasLatestAssistant: boolean;
  onToggleSpeak: () => void;
  onSend: () => void;
  onAbort: () => void;
  onToggleReadAloud: () => void;
  onStopReading: () => void;
}

export function Composer({
  inputText,
  onInputChange,
  isRecording,
  isTranscribing,
  audioLevel,
  isBusy,
  isSpeaking,
  isPaused,
  hasLatestAssistant,
  onToggleSpeak,
  onSend,
  onAbort,
  onToggleReadAloud,
  onStopReading,
}: ComposerProps) {
  return (
    <div className="composer__surface">
      {isRecording && (
        <div className="composer__listening" role="status">
          <span>Ich höre zu…</span>
          <div className="composer__meter" aria-hidden="true">
            <div
              className="composer__meter-fill"
              style={{ width: `${Math.max(6, audioLevel)}%` }}
            />
          </div>
        </div>
      )}

      {isTranscribing && (
        <div className="composer__listening" role="status">
          <span>Sprache wird erkannt…</span>
        </div>
      )}

      <textarea
        className="composer__textarea"
        value={inputText}
        onChange={(e) => onInputChange(e.target.value)}
        placeholder="Fragen Sie O-Pi etwas oder drücken Sie Taste 1 zum Sprechen…"
        aria-label="Nachricht an O-Pi"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (!isBusy) onSend();
          }
        }}
      />

      <div className="composer__footer">
        <div className="composer__controls">
          <button
            type="button"
            className={`composer__tool-btn ${isRecording ? "is-recording" : ""}`}
            onClick={onToggleSpeak}
            disabled={isTranscribing}
            title="Sprechen / Diktieren (Taste 1)"
          >
            {isRecording ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
            <span>{isRecording ? "Stoppen" : "Sprechen"}</span>
          </button>

          {isSpeaking ? (
            <>
              <button
                type="button"
                className="composer__tool-btn is-active"
                onClick={onToggleReadAloud}
                title="Vorlesen pausieren oder fortsetzen (Taste 3)"
              >
                {isPaused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
                <span>{isPaused ? "Fortsetzen" : "Pause"}</span>
              </button>
              <button
                type="button"
                className="composer__tool-btn"
                onClick={onStopReading}
                title="Vorlesen beenden (Drehknopf drücken)"
                aria-label="Vorlesen beenden"
              >
                <Square size={14} aria-hidden="true" />
                <span>Stopp</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              className="composer__tool-btn"
              onClick={onToggleReadAloud}
              disabled={!hasLatestAssistant}
              title="Letzte Antwort vorlesen (Taste 3)"
            >
              <Volume2 size={16} aria-hidden="true" />
              <span>Vorlesen</span>
            </button>
          )}
        </div>

        {isBusy ? (
          <button
            type="button"
            className="composer__send-icon"
            onClick={onAbort}
            title="O-Pi stoppen (Taste 2)"
            aria-label="O-Pi stoppen"
          >
            <Square size={14} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="composer__send-icon"
            onClick={onSend}
            disabled={isTranscribing || (!inputText.trim() && !isRecording)}
            title="Nachricht senden (Taste 2)"
            aria-label="Nachricht senden"
          >
            <ArrowUp size={17} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
