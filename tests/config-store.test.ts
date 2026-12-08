import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigStore, sanitizeConfig } from "../src/main/config-store.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("ConfigStore", () => {
  it("clamps fontSize and speechRate and migrates legacy themes and deprecated models", () => {
    const clamped = sanitizeConfig({
      fontSize: 99,
      speechRate: 0.1,
      theme: "pure-hc" as unknown as "dark",
      modelId: "gemini-2.5-flash",
    });
    expect(clamped.fontSize).toBe(36);
    expect(clamped.speechRate).toBe(0.6);
    expect(clamped.theme).toBe("dark");
    expect(clamped.modelId).toBe("gemini-3.5-flash-lite");
    expect(clamped.geminiTtsVoice).toBe("Kore");
  });

  it("persists and reloads config from disk", () => {
    const dir = mkdtempSync(join(os.tmpdir(), "opi-cfg-"));
    tempDirs.push(dir);
    const cfgPath = join(dir, "o-pi-config.json");

    const store = new ConfigStore(cfgPath);
    const saved = store.save({
      geminiApiKey: "AIzaTestKey123",
      fontSize: 32,
      knobMode: "fontSize",
    });
    expect(saved.fontSize).toBe(32);
    expect(saved.knobMode).toBe("fontSize");

    const reloaded = new ConfigStore(cfgPath).get();
    expect(reloaded.geminiApiKey).toBe("AIzaTestKey123");
    expect(reloaded.fontSize).toBe(32);
    expect(reloaded.knobMode).toBe("fontSize");
  });
});
