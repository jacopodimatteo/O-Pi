import { Check, ChevronRight, Copy, LoaderCircle, PanelLeft, Pause, Play, Volume2, X } from 'lucide-react';
import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { ChatView, Message, MessagePart } from '../../shared/app';
import type { Reading } from '../audio/useReading';
import { Markdown } from './Markdown';

interface Props {
  ref: RefObject<HTMLDivElement | null>;
  chat: ChatView;
  reading: Reading | null;
  showsSidebar: boolean;
  onToggleSidebar: () => void;
  onRead: (messageId: string) => void;
}

export function Transcript({ ref, chat, reading, showsSidebar, onToggleSidebar, onRead }: Props) {
  const follows = useRef(true);
  const count = chat.messages.length;

  // Follows the answer while he is at the end, and stays put once he scrolls up to read.
  useLayoutEffect(() => {
    follows.current = true;
  }, [chat.id, count]);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element && follows.current) element.scrollTop = element.scrollHeight;
  }, [ref, chat]);

  const last = chat.messages.at(-1);
  const isThinking = chat.isRunning && !(last?.role === 'assistant' && isBusy(last.parts.at(-1)));

  return (
    <div
      className="transcript"
      ref={ref}
      onScroll={({ currentTarget: element }) => {
        follows.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
      }}
    >
      {showsSidebar ? (
        <button
          className="icon-button sidebar-toggle"
          onClick={onToggleSidebar}
          aria-label="Seitenleiste ausblenden"
        >
          <PanelLeft />
        </button>
      ) : (
        <button className="button sidebar-toggle" onClick={onToggleSidebar}>
          <PanelLeft /> Chats
        </button>
      )}
      {count === 0 && !chat.isLoading && <Welcome />}
      {chat.messages.map((message) =>
        message.role === 'user' ? (
          <div key={message.id} className="question">
            {message.parts.map((part) => part.type === 'text' && part.text)}
          </div>
        ) : (
          <Answer
            key={message.id}
            message={message}
            isFinished={!chat.isRunning || message !== last}
            readingState={reading?.messageId === message.id ? reading.state : null}
            onRead={onRead}
          />
        ),
      )}
      {(isThinking || chat.isLoading) && (
        <p className="thinking" role="status">
          <LoaderCircle className="spin" /> {chat.isLoading ? 'Wird geladen …' : 'Denkt nach …'}
        </p>
      )}
    </div>
  );
}

/** While text grows or a step turns, "Denkt nach" would be noise. */
function isBusy(part: MessagePart | undefined): boolean {
  return part?.type === 'text' || (part?.type === 'step' && part.status === 'running');
}

function Welcome() {
  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend';
  return (
    <div className="welcome">
      <h1>{greeting}</h1>
      <p>Drücken Sie „Sprechen“ und stellen Sie Ihre Frage, oder schreiben Sie sie unten in das Feld.</p>
    </div>
  );
}

interface AnswerProps {
  message: Message;
  isFinished: boolean;
  readingState: Reading['state'] | null;
  onRead: (messageId: string) => void;
}

const Answer = memo(
  function Answer({ message, isFinished, readingState, onRead }: AnswerProps) {
    const text = message.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n\n');
    return (
      <article className="answer">
        {message.parts.map((part, index) =>
          part.type === 'text' ? (
            <Markdown key={index} text={part.text} />
          ) : (
            <Step key={part.id} step={part} />
          ),
        )}
        {isFinished && text && (
          <div className="answer-actions">
            <button className="quiet-button" onClick={() => onRead(message.id)}>
              {readingState === 'playing' ? <Pause /> : readingState === 'paused' ? <Play /> : <Volume2 />}
              {readingState === 'playing' ? 'Pause' : readingState === 'paused' ? 'Weiter' : 'Vorlesen'}
            </button>
            <CopyButton text={text} />
          </div>
        )}
      </article>
    );
  },
  (before, after) =>
    before.isFinished === after.isFinished &&
    before.readingState === after.readingState &&
    before.onRead === after.onRead &&
    JSON.stringify(before.message) === JSON.stringify(after.message),
);

function Step({ step }: { step: Extract<MessagePart, { type: 'step' }> }) {
  const icon = { running: <LoaderCircle className="spin" />, done: <Check />, failed: <X /> }[step.status];
  if (!step.detail) {
    return (
      <div className="step" data-status={step.status}>
        <span className="step-title">
          {icon} {step.label}
        </span>
      </div>
    );
  }
  return (
    <details className="step" data-status={step.status}>
      <summary className="step-title">
        {icon} {step.label} <ChevronRight className="step-arrow" />
      </summary>
      <pre>{step.detail}</pre>
    </details>
  );
}

function CopyButton({ text }: { text: string }) {
  const [isCopied, setIsCopied] = useState(false);
  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [isCopied]);
  return (
    <button
      className="quiet-button"
      onClick={() => void navigator.clipboard.writeText(text).then(() => setIsCopied(true))}
    >
      {isCopied ? <Check /> : <Copy />} {isCopied ? 'Kopiert' : 'Kopieren'}
    </button>
  );
}
