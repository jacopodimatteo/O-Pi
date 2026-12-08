import { Mic, MicOff, Pause, Play, Send, Square } from "lucide-react";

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
    <section className="opi-composer" aria-label="Message controls">
      {isRecording && (
        <div className="opi-meter-wrap" role="status">
          <span>Listening… speak clearly</span>
          <div className="opi-meter-bar" aria-hidden="true">
            <div className="opi-meter-fill" style={{ width: `${Math.max(6, audioLevel)}%` }} />
          </div>
        </div>
      )}

      {isTranscribing && (
        <div className="opi-meter-wrap" role="status">
          <span>Turning your speech into text…</span>
        </div>
      )}

      <textarea
        className="opi-textarea"
        value={inputText}
        onChange={(e) => onInputChange(e.target.value)}
        placeholder="Press Key 1 (Speak) to dictate, or type your question here…"
        aria-label="Your question"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (!isBusy) onSend();
          }
        }}
      />

      <div className="opi-dock">
        <button
          type="button"
          className={`opi-key-btn opi-key-speak ${isRecording ? "is-recording" : ""}`}
          onClick={onToggleSpeak}
          disabled={isTranscribing}
        >
          <span className="opi-key-badge">1</span>
          {isRecording ? <MicOff size={24} aria-hidden="true" /> : <Mic size={24} aria-hidden="true" />}
          <span>{isRecording ? "Stop Speaking" : "Speak"}</span>
        </button>

        {isBusy ? (
          <button type="button" className="opi-key-btn opi-key-send" onClick={onAbort}>
            <span className="opi-key-badge">2</span>
            <Square size={22} aria-hidden="true" />
            <span>Stop O-Pi</span>
          </button>
        ) : (
          <button
            type="button"
            className="opi-key-btn opi-key-send"
            onClick={onSend}
            disabled={isTranscribing || (!inputText.trim() && !isRecording)}
          >
            <span className="opi-key-badge">2</span>
            <Send size={22} aria-hidden="true" />
            <span>{isRecording ? "Stop & Send" : "Send"}</span>
          </button>
        )}

        {isSpeaking ? (
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              className="opi-key-btn opi-key-read"
              style={{ flex: 1 }}
              onClick={onToggleReadAloud}
            >
              <span className="opi-key-badge">3</span>
              {isPaused ? <Play size={22} aria-hidden="true" /> : <Pause size={22} aria-hidden="true" />}
              <span>{isPaused ? "Resume" : "Pause"}</span>
            </button>
            <button
              type="button"
              className="opi-key-btn opi-key-speak"
              style={{ padding: "12px 16px" }}
              onClick={onStopReading}
              aria-label="Stop reading aloud"
            >
              <Square size={22} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="opi-key-btn opi-key-read"
            onClick={onToggleReadAloud}
            disabled={!hasLatestAssistant}
          >
            <span className="opi-key-badge">3</span>
            <Play size={22} aria-hidden="true" />
            <span>Read Aloud</span>
          </button>
        )}
      </div>
    </section>
  );
}
