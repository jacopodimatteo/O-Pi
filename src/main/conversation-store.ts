import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ConversationRecord, ConversationSummary } from "../shared/types.js";

export class ConversationStore {
  private readonly filePath: string;
  private records: ConversationRecord[] | null = null;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  private load(): ConversationRecord[] {
    if (this.records) return this.records;
    try {
      if (existsSync(this.filePath)) {
        const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as ConversationRecord[];
        if (Array.isArray(parsed)) {
          this.records = parsed;
          return this.records;
        }
      }
    } catch {
      // Fall back to empty history if file is unreadable
    }
    this.records = [];
    return this.records;
  }

  private persist(): void {
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(this.filePath, JSON.stringify(this.load(), null, 2), "utf8");
  }

  list(): ConversationSummary[] {
    return this.load()
      .filter((r) => r.messages.length > 0)
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((r) => ({
        id: r.id,
        title: r.title,
        updatedAt: r.updatedAt,
        messageCount: r.messages.length,
      }));
  }

  get(id: string): ConversationRecord | undefined {
    return this.load().find((r) => r.id === id);
  }

  upsert(record: ConversationRecord): void {
    const all = this.load();
    const idx = all.findIndex((r) => r.id === record.id);
    if (idx >= 0) {
      all[idx] = record;
    } else {
      all.push(record);
    }
    this.persist();
  }

  delete(id: string): void {
    const filtered = this.load().filter((r) => r.id !== id);
    this.records = filtered;
    this.persist();
  }
}

export function getDefaultConversationsPath(userDataDir: string): string {
  return join(userDataDir, "conversations.json");
}
