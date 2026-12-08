import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConversationStore } from "../src/main/conversation-store.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("ConversationStore", () => {
  it("saves, lists, loads, and deletes conversations", () => {
    const dir = mkdtempSync(join(os.tmpdir(), "opi-conv-"));
    tempDirs.push(dir);
    const store = new ConversationStore(join(dir, "conversations.json"));

    store.upsert({
      id: "conv-1",
      title: "Fibonacci-Tabelle",
      updatedAt: 1000,
      messages: [
        { id: "u1", role: "user", text: "Erstelle Fibonacci", timestamp: 1000 },
        { id: "a1", role: "assistant", text: "Erledigt.", timestamp: 1001 },
      ],
    });
    store.upsert({
      id: "conv-2",
      title: "Primzahlen",
      updatedAt: 2000,
      messages: [{ id: "u2", role: "user", text: "Primzahlen", timestamp: 2000 }],
    });

    const list = store.list();
    expect(list.map((c) => c.id)).toEqual(["conv-2", "conv-1"]);

    const loaded = store.get("conv-1");
    expect(loaded?.messages.length).toBe(2);

    store.delete("conv-2");
    expect(store.list().map((c) => c.id)).toEqual(["conv-1"]);
  });
});
