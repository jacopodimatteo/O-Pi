import { ArrowUp, LoaderCircle, Mic, Pause, Play, Square, Volume2 } from 'lucide-react';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { DictationState } from '../audio/useDictation';
import type { Reading } from '../audio/useReading';

interface Props {
  draft: string;
  onDraft: (text: string) => void;
  dictation: DictationState;
  level: number;
  isRunning: boolean;
  reading: Reading | null;
  canRead: boolean;
  selection: string | null;
  onSpeak: () => void;
  onSend: () => void;
  onRead: () => void;
}

export function Composer(props: Props) {
  const {
    draft,
    onDraft,
    dictation,
    level,
    isRunning,
    reading,
    canRead,
    selection,
    onSpeak,
    onSend,
    onRead,
  } = props;
  const field = useRef<HTMLTextAreaElement>(null);
  const isRecording = dictation === 'recording';

  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
    element.scrollTop = element.scrollHeight;
  }, [draft]);

  const readLabel = reading
    ? { loading: 'Einen Moment …', playing: 'Pause', paused: 'Weiter' }[reading.state]
    : 'Vorlesen';
  const readIcon = reading ? (
    { loading: <LoaderCircle className="spin" />, playing: <Pause />, paused: <Play /> }[reading.state]
  ) : (
    <Volume2 />
  );

  return (
    <div className="composer">
      {selection && <p className="composer-selection">Markiert in der Tabelle: {selection}</p>}
      <textarea
        ref={field}
        value={draft}
        rows={1}
        autoFocus
        aria-label="Ihre Nachricht"
        placeholder={isRecording ? 'Ich höre zu …' : 'Ihre Frage …'}
        onChange={(event) => onDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (!isRunning) onSend();
        }}
      />
      <div className="composer-buttons">
        <button
          className="big-button speak"
          data-active={isRecording || undefined}
          style={{ '--level': Math.min(1, level * 8) } as CSSProperties}
          disabled={dictation === 'starting' || dictation === 'writing'}
          onClick={onSpeak}
        >
          {dictation === 'writing' ? <LoaderCircle className="spin" /> : isRecording ? <Square /> : <Mic />}
          {dictation === 'writing' ? 'Schreibt …' : isRecording ? 'Fertig' : 'Sprechen'}
        </button>
        <button
          className="big-button send"
          disabled={!isRunning && !isRecording && (!draft.trim() || dictation !== 'idle')}
          onClick={onSend}
        >
          {isRunning ? <Square /> : <ArrowUp />}
          {isRunning ? 'Stopp' : 'Senden'}
        </button>
        <button
          className="big-button read"
          data-active={reading?.state === 'playing' || undefined}
          disabled={!reading && !canRead}
          onClick={onRead}
        >
          {readIcon} {readLabel}
        </button>
      </div>
    </div>
  );
}
