import { AlertCircle, Check, Loader2, Volume2 } from "lucide-react";
import type { RefObject } from "react";
import type { ChatMessage, ExcelPreview, ToolActivity } from "../../shared/types.js";
import { ExcelPreviewCard } from "./ExcelPreviewCard.js";
import { hasInlineExcelSlices, MathMarkdown } from "./MathMarkdown.js";

interface MessageListProps {
  messages: ChatMessage[];
  streamingText: string;
  streamingActivities: ToolActivity[];
  streamingPreviews: ExcelPreview[];
  isBusy: boolean;
  onSpeakMessage: (text: string) => void;
  containerRef: RefObject<HTMLDivElement | null>;
}

function ToolRows({ activities }: { activities: ToolActivity[] }) {
  return (
    <div className="timeline-tools-list">
      {activities.map((act) => (
        <div
          key={act.id}
          className={`timeline-tool-row ${
            act.status === "running" ? "is-running" : act.status === "error" ? "is-error" : ""
          }`}
        >
          <span className="timeline-tool-row__glyph" aria-hidden="true">
            {act.status === "running" ? (
              <Loader2 size={14} />
            ) : act.status === "error" ? (
              <AlertCircle size={14} />
            ) : (
              <Check size={14} />
            )}
          </span>
          <span className="timeline-tool-row__label">{act.summary}</span>
        </div>
      ))}
    </div>
  );
}

export function MessageList({
  messages,
  streamingText,
  streamingActivities,
  streamingPreviews,
  isBusy,
  onSpeakMessage,
  containerRef,
}: MessageListProps) {
  return (
    <div className="timeline-pane" ref={containerRef} role="log" aria-live="polite">
      <div className="timeline">
        {messages.map((msg) => {
          const embeddedInline = msg.role === "assistant" && hasInlineExcelSlices(msg.text);
          return msg.role === "user" ? (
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
                <ToolRows activities={msg.activities} />
              )}

              <MathMarkdown content={msg.text} excelPreviews={msg.excelPreviews} />

              {!embeddedInline &&
                msg.excelPreviews &&
                msg.excelPreviews.map((preview) => (
                  <ExcelPreviewCard key={preview.filePath} preview={preview} />
                ))}

              {msg.text.trim() && (
                <div className="timeline-item__actions">
                  <button
                    type="button"
                    className="timeline-item__action"
                    onClick={() => onSpeakMessage(msg.text)}
                  >
                    <Volume2 size={14} aria-hidden="true" />
                    <span>Vorlesen</span>
                  </button>
                </div>
              )}
            </article>
          );
        })}

        {(isBusy || streamingText || streamingActivities.length > 0 || streamingPreviews.length > 0) && (
          <article className="timeline-item--assistant">
            {streamingActivities.length > 0 && <ToolRows activities={streamingActivities} />}

            {streamingText ? (
              <MathMarkdown content={streamingText} excelPreviews={streamingPreviews} />
            ) : (
              <p style={{ color: "var(--muted)", margin: 0 }}>Denkt nach…</p>
            )}

            {!hasInlineExcelSlices(streamingText) &&
              streamingPreviews.map((preview) => (
                <ExcelPreviewCard key={preview.filePath} preview={preview} />
              ))}
          </article>
        )}
      </div>
    </div>
  );
}
