import { FileSpreadsheet, MessageSquarePlus, Settings, Trash2 } from 'lucide-react';
import type { ChatSummary } from '../../shared/app';

interface Props {
  chats: ChatSummary[];
  currentId: string | null;
  onNew: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenTable: () => void;
  onSettings: () => void;
}

export function Sidebar({ chats, currentId, onNew, onOpen, onDelete, onOpenTable, onSettings }: Props) {
  return (
    <aside className="sidebar">
      <button className="sidebar-button" onClick={onNew}>
        <MessageSquarePlus /> Neuer Chat
      </button>
      <button className="sidebar-button" onClick={onOpenTable}>
        <FileSpreadsheet /> Tabelle öffnen
      </button>
      <nav className="chat-list" aria-label="Chats">
        {chats.map((chat) => (
          <div key={chat.id} className="chat-row" data-current={chat.id === currentId || undefined}>
            <button className="chat-title" onClick={() => onOpen(chat.id)} title={chat.title}>
              <span>{chat.title}</span>
            </button>
            {chat.id === currentId && (
              <button
                className="icon-button"
                onClick={() => onDelete(chat.id)}
                aria-label="Chat löschen"
                title="Chat löschen"
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}
      </nav>
      <button className="sidebar-button sidebar-settings" onClick={onSettings}>
        <Settings /> Einstellungen
      </button>
    </aside>
  );
}
