import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type DragEvent } from 'react';
import type { AppState, KeyAction, Result } from '../shared/app';
import { useDictation } from './audio/useDictation';
import { useReading } from './audio/useReading';
import { Composer } from './components/Composer';
import { KeySetup } from './components/KeySetup';
import { Notice } from './components/Notice';
import { SettingsDialog } from './components/SettingsDialog';
import { Sidebar } from './components/Sidebar';
import { TablePanel } from './components/TablePanel';
import { Transcript } from './components/Transcript';

export function App({ initialState }: { initialState: AppState }) {
  const [state, setState] = useState(initialState);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [showsSettings, setShowsSettings] = useState(false);
  const [sidebarChoice, setSidebarChoice] = useState<boolean | null>(null);
  const isWide = useMediaQuery('(min-width: 1080px)');
  const [selection, setSelection] = useState<string | null>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const { chat, table } = state;
  // Chat and table need the room on a small screen. He can still bring the list back.
  const showsSidebar = sidebarChoice ?? (isWide || !table);

  useEffect(() => window.oPi.onState((changes) => setState((current) => ({ ...current, ...changes }))), []);

  const run = useCallback(async (action: Promise<Result>) => {
    setNotice(null);
    const result = await action;
    if (!result.ok) setNotice(result.message);
  }, []);

  const { reading, toggle, stop: stopReading } = useReading(setNotice);
  const answer = chat.messages.findLast((message) => message.role === 'assistant');
  const canRead = Boolean(answer?.parts.some((part) => part.type === 'text')) && !chat.isRunning;

  const send = (text: string) => {
    if (!text.trim() || chat.isRunning || chat.isLoading) return;
    setDraft('');
    void run(window.oPi.send(text.trim()));
  };
  const dictation = useDictation((text, sendNow) => {
    const whole = [draft.trim(), text].filter(Boolean).join(' ');
    if (sendNow) send(whole);
    else setDraft(whole);
  }, setNotice);

  const speak = () => {
    setNotice(null);
    if (dictation.state === 'recording') dictation.finish(false);
    else {
      stopReading(); // Otherwise the microphone would hear the voice.
      dictation.start();
    }
  };
  const sendOrStop = () => {
    if (chat.isRunning) void run(window.oPi.stop());
    else if (dictation.state === 'recording') dictation.finish(true);
    else send(draft);
  };
  const readOrPause = () => {
    setNotice(null);
    if (reading) toggle(reading.messageId);
    else if (answer && canRead) toggle(answer.id);
  };
  const scroll = (direction: number) => {
    transcript.current?.scrollBy({ top: direction * 160, behavior: 'smooth' });
  };

  const onKey = useRef<(action: KeyAction) => void>(() => {});
  onKey.current = (action) => {
    if (showsSettings) return; // There the keys are being set up.
    const actions: Record<KeyAction, () => void> = {
      speak,
      send: sendOrStop,
      read: readOrPause,
      stopReading,
      scrollUp: () => scroll(-1),
      scrollDown: () => scroll(1),
    };
    actions[action]();
  };
  useEffect(() => window.oPi.onKey((action) => onKey.current(action)), []);

  const leaveChat = () => {
    stopReading();
    setSelection(null);
  };
  const openTable = () => void run(window.oPi.chooseTable());
  const drop = (event: DragEvent) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) void run(window.oPi.dropTable(file));
  };

  return (
    <div className="app" onDragOver={(event) => event.preventDefault()} onDrop={drop}>
      {showsSidebar && (
        <Sidebar
          chats={state.chats}
          currentId={chat.id}
          onNew={() => {
            leaveChat();
            void run(window.oPi.newChat());
          }}
          onOpen={(id) => {
            if (id === chat.id) return;
            leaveChat();
            void run(window.oPi.openChat(id));
          }}
          onDelete={(id) => void run(window.oPi.deleteChat(id))}
          onOpenTable={openTable}
          onSettings={() => setShowsSettings(true)}
        />
      )}
      <main className="chat">
        {state.hasKey ? (
          <>
            <Transcript
              ref={transcript}
              chat={chat}
              reading={reading}
              showsSidebar={showsSidebar}
              onToggleSidebar={() => setSidebarChoice(!showsSidebar)}
              onRead={toggle}
            />
            {chat.error && (
              <Notice
                text={chat.error}
                action="Erneut versuchen"
                onAction={() => void run(window.oPi.retry())}
              />
            )}
            {notice && <Notice text={notice} onClose={() => setNotice(null)} />}
            <Composer
              draft={draft}
              onDraft={setDraft}
              dictation={dictation.state}
              level={dictation.level}
              isRunning={chat.isRunning}
              reading={reading}
              canRead={canRead}
              selection={selection}
              onSpeak={speak}
              onSend={sendOrStop}
              onRead={readOrPause}
            />
          </>
        ) : (
          <div className="setup">
            <KeySetup />
          </div>
        )}
      </main>
      {table && (
        <TablePanel
          key={table.path}
          table={table}
          onSelect={(range) => {
            setSelection(range);
            void window.oPi.selectCells(range ? { sheet: table.sheet.name, range } : null);
          }}
          onRun={(action) => void run(action)}
        />
      )}
      {showsSettings && <SettingsDialog state={state} onClose={() => setShowsSettings(false)} />}
    </div>
  );
}

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    () => matchMedia(query).matches,
  );
}
