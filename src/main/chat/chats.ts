import { randomUUID } from 'node:crypto';
import type { ChatSummary, ChatView } from '../../shared/app';
import { germanError } from '../errors';
import type { JsonFile } from '../store';
import type { TableDesk } from '../tables/desk';
import type { Engine } from './engine';
import { addUserMessage, applyUpdate, finishTurn, textOf, withContext, type Update } from './transcript';

const NEW_CHAT = 'new';
const PUBLISH_INTERVAL = 60;

/** What O-Pi remembers about a chat besides the messages, which goose stores. */
export interface ChatNotes {
  chats: Record<string, { firstWords?: string; table?: string }>;
}

interface Changes {
  chats?: ChatSummary[];
  chat?: ChatView;
}

/** All chats: the list on the left, the visible one, and those that still work in the background. */
export class Chats {
  list: ChatSummary[] = [];
  current: ChatView = emptyChat();
  private views = new Map<string, ChatView>();
  /** Chats that the running goose process knows. A new process has to load them first. */
  private loaded = new Set<string>();
  private loading = new Map<string, 'show' | 'ignore'>();
  private toolKeys = new Map<string, string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private engine: Engine,
    private desk: TableDesk,
    private notes: JsonFile<ChatNotes>,
    private publish: (changes: Changes) => void,
  ) {}

  chatOfToolKey(key: string): string | undefined {
    return this.toolKeys.get(key);
  }

  rememberTable(chat: string, table: string | null): void {
    if (chat === NEW_CHAT) return;
    const note = (this.notes.value.chats[chat] ??= {});
    if (table) note.table = table;
    else delete note.table;
    this.notes.save();
  }

  async refreshList(): Promise<void> {
    const stored = await this.engine.list();
    this.list = stored
      .map((chat) => ({
        id: chat.sessionId,
        title: this.title(chat.sessionId, chat.title),
        updatedAt: chat.updatedAt ?? '',
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    this.publish({ chats: this.list });
  }

  private title(id: string, title: string | null | undefined): string {
    const isOwn = title && !/^(new (chat|session)|acp session|untitled)/i.test(title);
    return isOwn ? title : (this.notes.value.chats[id]?.firstWords ?? 'Chat');
  }

  async startNew(): Promise<void> {
    this.current = emptyChat();
    this.publish({ chat: this.current });
    this.desk.discard(NEW_CHAT);
    await this.desk.showChat(NEW_CHAT);
  }

  async open(id: string): Promise<void> {
    let view = this.views.get(id);
    if (!view) {
      view = { ...emptyChat(), id, isLoading: true };
      this.views.set(id, view);
    }
    this.current = view;
    this.publish({ chat: view });
    const table = this.desk.showChat(id, this.notes.value.chats[id]?.table).catch(() => undefined);
    if (view.isLoading && !this.loading.has(id)) {
      try {
        await this.load(id, 'show');
        finishTurn(view.messages);
      } catch (error) {
        this.views.delete(id);
        view.error = germanError(error);
      }
      view.isLoading = false;
      this.changed(view);
    }
    await table;
  }

  private async load(id: string, mode: 'show' | 'ignore'): Promise<void> {
    const key = randomUUID();
    this.toolKeys.set(key, id);
    this.loading.set(id, mode);
    try {
      await this.engine.load(id, key);
      this.loaded.add(id);
    } finally {
      this.loading.delete(id);
    }
  }

  async send(text: string): Promise<void> {
    const view = this.current;
    if (view.isRunning || view.isLoading) return;
    view.error = null;
    view.isRunning = true;
    addUserMessage(view.messages, randomUUID(), text);
    this.changed(view);
    try {
      view.id ??= await this.create(view, text);
      if (!this.loaded.has(view.id)) await this.load(view.id, 'ignore');
      const context = view === this.current ? this.desk.context() : null;
      await this.engine.prompt(view.id, withContext(text, context));
      finishTurn(view.messages);
    } catch (error) {
      finishTurn(view.messages, error instanceof Error ? error.message : undefined);
      view.error = germanError(error);
    }
    view.isRunning = false;
    this.changed(view);
    await this.refreshList().catch(() => undefined); // The answer is there. The list catches up next time.
  }

  private async create(view: ChatView, text: string): Promise<string> {
    const key = randomUUID();
    this.toolKeys.set(key, NEW_CHAT); // goose asks for the list of tools before the chat has its id.
    const id = await this.engine.create(key);
    this.toolKeys.set(key, id);
    this.views.set(id, view);
    this.loaded.add(id);
    const firstWords = text.length > 48 ? `${text.slice(0, 48).trimEnd()} …` : text;
    this.notes.value.chats[id] = { firstWords };
    this.notes.save();
    if (view === this.current) this.desk.moveChat(NEW_CHAT, id);
    this.list = [{ id, title: firstWords, updatedAt: new Date().toISOString() }, ...this.list];
    this.publish({ chats: this.list });
    return id;
  }

  /** Sends his last message again after an error. */
  async retry(): Promise<void> {
    const question = this.current.messages.findLast((message) => message.role === 'user');
    if (question) await this.send(textOf(question));
  }

  async stop(): Promise<void> {
    if (this.current.isRunning && this.current.id) await this.engine.cancel(this.current.id);
  }

  async remove(id: string): Promise<void> {
    if (this.views.get(id)?.isRunning) await this.engine.cancel(id);
    await this.engine.remove(id);
    this.views.delete(id);
    this.loaded.delete(id);
    delete this.notes.value.chats[id];
    this.notes.save();
    if (this.current.id === id) await this.startNew();
    await this.refreshList();
  }

  message(id: string): string | null {
    const message = this.current.messages.find((other) => other.id === id);
    return message ? textOf(message) : null;
  }

  engineEnded(): void {
    this.loaded.clear();
    this.toolKeys.clear();
  }

  onUpdate(id: string, update: Update): void {
    if (update.sessionUpdate === 'session_info_update' && update.title) {
      const entry = this.list.find((chat) => chat.id === id);
      if (entry) entry.title = this.title(id, update.title);
      this.publish({ chats: this.list });
      return;
    }
    const mode = this.loading.get(id);
    const view = this.views.get(id);
    if (!view || mode === 'ignore') return;
    applyUpdate(view.messages, update, mode === 'show');
    this.changed(view);
  }

  /** Answers arrive in many small pieces. The window gets them a few times per second. */
  private changed(view: ChatView): void {
    if (view !== this.current || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.publish({ chat: this.current });
    }, PUBLISH_INTERVAL);
  }
}

function emptyChat(): ChatView {
  return { id: null, messages: [], isRunning: false, isLoading: false, error: null };
}
