import type { TableSelection, TableView } from './tables';

/** Everything the window shows. The main process owns it and sends the parts that changed. */

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export type MessagePart =
  | { type: 'text'; text: string }
  | { type: 'step'; id: string; label: string; detail: string; status: 'running' | 'done' | 'failed' };

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  parts: MessagePart[];
}

export interface ChatView {
  /** null until the first message of a new chat is sent. */
  id: string | null;
  messages: Message[];
  isRunning: boolean;
  isLoading: boolean;
  error: string | null;
}

export type TextSize = 'normal' | 'large' | 'huge';

export const KEY_ACTIONS = ['speak', 'send', 'read', 'stopReading', 'scrollUp', 'scrollDown'] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];

export const VOICES = ['Kore', 'Aoede', 'Charon', 'Puck'] as const;
export type Voice = (typeof VOICES)[number];

export interface Settings {
  textSize: TextSize;
  voice: Voice;
  /** Electron accelerators, for example "Ctrl+Alt+Shift+F1". */
  shortcuts: Record<KeyAction, string>;
}

export interface AppState {
  chats: ChatSummary[];
  chat: ChatView;
  table: TableView | null;
  settings: Settings;
  hasKey: boolean;
  /** Shortcuts that another program already uses. */
  blockedShortcuts: KeyAction[];
}

export type AudioEvent =
  | { readingId: number; type: 'audio'; pcm: Uint8Array }
  | { readingId: number; type: 'end' }
  | { readingId: number; type: 'error'; message: string };

export type Result<T = void> = { ok: true; value: T } | { ok: false; message: string };

/** What the window may ask the main process to do. */
export interface OPiApi {
  getState(): Promise<AppState>;
  onState(listener: (changes: Partial<AppState>) => void): () => void;
  onAudio(listener: (event: AudioEvent) => void): () => void;
  onKey(listener: (action: KeyAction) => void): () => void;

  send(text: string): Promise<Result>;
  retry(): Promise<Result>;
  stop(): Promise<Result>;
  newChat(): Promise<Result>;
  openChat(id: string): Promise<Result>;
  /** Asks him first. */
  deleteChat(id: string): Promise<Result>;

  transcribe(wav: Uint8Array): Promise<Result<string>>;
  readAloud(readingId: number, messageId: string): Promise<Result>;
  stopReading(): Promise<Result>;

  chooseTable(): Promise<Result>;
  dropTable(file: File): Promise<Result>;
  closeTable(): Promise<Result>;
  showSheet(name: string): Promise<Result>;
  selectCells(selection: TableSelection | null): Promise<Result>;
  typeCell(sheet: string, cell: string, text: string): Promise<Result>;
  undoTable(): Promise<Result>;
  openInExcel(): Promise<Result>;

  openLink(url: string): Promise<Result>;
  saveSettings(changes: Partial<Settings>): Promise<Result>;
  /** Checks the key with Google before it is stored. */
  saveKey(key: string): Promise<Result>;
}
