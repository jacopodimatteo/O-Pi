import { ArrowUp, Mic, MicOff, Pause, Play, Square } from "lucide-react";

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
          <span>Listening…</span>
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
          <span>Transcribing speech…</span>
        </div>
      )}

      <textarea
        className="composer__textarea"
        value={inputText}
        onChange={(e) => onInputChange(e.target.value)}
        placeholder="Ask O-Pi anything, or press Key 1 to speak…"
        aria-label="Message O-Pi"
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
            className={`composer__pill-btn ${isRecording ? "is-recording" : ""}`}
            onClick={onToggleSpeak}
            disabled={isTranscribing}
          >
            <span className="composer__key-hint">1</span>
            {isRecording ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
            <span>{isRecording ? "Stop" : "Speak"}</span>
          </button>

          {isSpeaking ? (
            <>
              <button
                type="button"
                className="composer__pill-btn is-active"
                onClick={onToggleReadAloud}
              >
                <span className="composer__key-hint">3</span>
                {isPaused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
                <span>{isPaused ? "Resume" : "Pause"}</span>
              </button>
              <button
                type="button"
                className="composer__pill-btn"
                onClick={onStopReading}
                aria-label="Stop reading aloud"
              >
                <Square size={14} aria-hidden="true" />
                <span>Stop</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              className="composer__pill-btn"
              onClick={onToggleReadAloud}
              disabled={!hasLatestAssistant}
            >
              <span className="composer__key-hint">3</span>
              <Play size={16} aria-hidden="true" />
              <span>Read aloud</span>
            </button>
          )}
        </div>

        {isBusy ? (
          <button type="button" className="composer__send-btn" onClick={onAbort}>
            <span className="composer__key-hint">2</span>
            <Square size={14} aria-hidden="true" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="button"
            className="composer__send-btn"
            onClick={onSend}
            disabled={isTranscribing || (!inputText.trim() && !isRecording)}
          >
            <span className="composer__key-hint">2</span>
            <ArrowUp size={16} aria-hidden="true" />
            <span>{isRecording ? "Stop & send" : "Send"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
