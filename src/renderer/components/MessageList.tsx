import { AlertCircle, CheckCircle2, Loader2, Volume2 } from "lucide-react";
import type { RefObject } from "react";
import type { ChatMessage, ToolActivity } from "../../shared/types.js";
import { MathMarkdown } from "./MathMarkdown.js";

interface MessageListProps {
  messages: ChatMessage[];
  streamingText: string;
  streamingActivities: ToolActivity[];
  isBusy: boolean;
  onSpeakMessage: (text: string) => void;
  containerRef: RefObject<HTMLDivElement | null>;
}

export function MessageList({
  messages,
  streamingText,
  streamingActivities,
  isBusy,
  onSpeakMessage,
  containerRef,
}: MessageListProps) {
  return (
    <div className="timeline-pane" ref={containerRef} role="log" aria-live="polite">
      <div className="timeline">
        {messages.map((msg) =>
          msg.role === "user" ? (
            <div key={msg.id} className="timeline-item--user">
              <div className="timeline-item__bubble">
                <MathMarkdown content={msg.text} />
              </div>
            </div>
          ) : (
            <article
              key={msg.id}
              className={`timeline-item--assistant ${msg.isError ? "timeline-item--error" : ""}`}
            >
              {msg.activities && msg.activities.length > 0 && (
                <div className="timeline-item__tools">
                  {msg.activities.map((act) => (
                    <span key={act.id} className="timeline-tool">
                      {act.status === "error" ? (
                        <AlertCircle size={14} aria-hidden="true" />
                      ) : (
                        <CheckCircle2 size={14} aria-hidden="true" />
                      )}
                      {act.summary}
                    </span>
                  ))}
                </div>
              )}

              <MathMarkdown content={msg.text} />

              {msg.text.trim() && (
                <div className="timeline-item__actions">
                  <button
                    type="button"
                    className="timeline-item__action"
                    onClick={() => onSpeakMessage(msg.text)}
                  >
                    <Volume2 size={14} aria-hidden="true" />
                    <span>Read aloud</span>
                  </button>
                </div>
              )}
            </article>
          )
        )}

        {(isBusy || streamingText || streamingActivities.length > 0) && (
          <article className="timeline-item--assistant">
            {streamingActivities.length > 0 && (
              <div className="timeline-item__tools">
                {streamingActivities.map((act) => (
                  <span key={act.id} className="timeline-tool">
                    {act.status === "running" ? (
                      <Loader2 size={14} aria-hidden="true" />
                    ) : act.status === "error" ? (
                      <AlertCircle size={14} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 size={14} aria-hidden="true" />
                    )}
                    {act.summary}
                  </span>
                ))}
              </div>
            )}

            {streamingText ? (
              <MathMarkdown content={streamingText} />
            ) : (
              <p style={{ color: "var(--muted)", margin: 0 }}>Thinking…</p>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
