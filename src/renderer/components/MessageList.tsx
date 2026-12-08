import { CheckCircle2, Loader2, Volume2, AlertCircle } from "lucide-react";
import type { RefObject } from "react";
import type { ChatMessage, ToolActivity } from "../../shared/types.js";
import { MathMarkdown } from "./MathMarkdown.js";

interface MessageListProps {
  messages: ChatMessage[];
  streamingText: string;
  streamingActivities: ToolActivity[];
  isBusy: boolean;
  onSpeakMessage: (text: string) => void;
  onPickSuggestion: (prompt: string) => void;
  containerRef: RefObject<HTMLDivElement | null>;
}

const EXAMPLE_PROMPTS = [
  "Please look at the Excel spreadsheets in my Documents folder and list what is there.",
  "Check whether the series $\\sum_{n=1}^{\\infty} \\frac{1}{n^2}$ converges and explain why.",
  "Create a clean Excel spreadsheet with a table of primes up to 100 and open it for me.",
];

export function MessageList({
  messages,
  streamingText,
  streamingActivities,
  isBusy,
  onSpeakMessage,
  onPickSuggestion,
  containerRef,
}: MessageListProps) {
  const hasContent = messages.length > 0 || isBusy || streamingText.length > 0;

  return (
    <div className="opi-messages" ref={containerRef} role="log" aria-live="polite">
      {!hasContent ? (
        <div className="opi-welcome">
          <h2>Welcome to O-Pi</h2>
          <p>
            Press <strong>Speak</strong> (Key 1) to talk, or type below. Press{" "}
            <strong>Send</strong> (Key 2) when you are ready, and O-Pi will answer and read it
            aloud.
          </p>
          <div className="opi-suggestions">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="opi-suggestion-btn"
                onClick={() => onPickSuggestion(prompt)}
              >
                {prompt.replace(/\$[^$]+\$/g, "∑ 1/n²")}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {messages.map((msg) => (
            <article
              key={msg.id}
              className={`opi-msg ${msg.role === "user" ? "is-user" : ""} ${
                msg.isError ? "is-error" : ""
              }`}
            >
              <div className="opi-msg-header">
                <span className="opi-msg-author">
                  {msg.role === "user" ? "You" : "O-Pi"}
                </span>
                {msg.role === "assistant" && msg.text.trim() && (
                  <button
                    type="button"
                    className="opi-msg-speak-btn"
                    onClick={() => onSpeakMessage(msg.text)}
                  >
                    <Volume2 size={20} aria-hidden="true" />
                    Read This Aloud
                  </button>
                )}
              </div>

              {msg.activities && msg.activities.length > 0 && (
                <div className="opi-activities">
                  {msg.activities.map((act) => (
                    <span key={act.id} className="opi-activity-pill">
                      {act.status === "error" ? (
                        <AlertCircle size={16} aria-hidden="true" />
                      ) : (
                        <CheckCircle2 size={16} aria-hidden="true" />
                      )}
                      {act.summary}
                    </span>
                  ))}
                </div>
              )}

              <MathMarkdown content={msg.text} />
            </article>
          ))}

          {(isBusy || streamingText || streamingActivities.length > 0) && (
            <article className="opi-msg">
              <div className="opi-msg-header">
                <span className="opi-msg-author">O-Pi</span>
              </div>

              {streamingActivities.length > 0 && (
                <div className="opi-activities">
                  {streamingActivities.map((act) => (
                    <span key={act.id} className="opi-activity-pill">
                      {act.status === "running" ? (
                        <Loader2 size={16} aria-hidden="true" />
                      ) : act.status === "error" ? (
                        <AlertCircle size={16} aria-hidden="true" />
                      ) : (
                        <CheckCircle2 size={16} aria-hidden="true" />
                      )}
                      {act.summary}
                    </span>
                  ))}
                </div>
              )}

              {streamingText ? (
                <MathMarkdown content={streamingText} />
              ) : (
                <p>Thinking carefully…</p>
              )}
            </article>
          )}
        </>
      )}
    </div>
  );
}
