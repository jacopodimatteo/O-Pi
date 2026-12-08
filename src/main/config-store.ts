import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import { dirname, join } from "node:path";
import { DEFAULT_MACROPAD_BINDINGS, normalizeMacropadBindings } from "../shared/macropad.js";
import type { AppConfig } from "../shared/types.js";

export function createDefaultConfig(): AppConfig {
  return {
    geminiApiKey: process.env.GEMINI_API_KEY ?? "",
    modelId: "gemini-3.5-flash-lite",
    workspaceDir: os.homedir(),
    theme: "light",
    fontSize: 22,
    speechRate: 0.9,
    ttsProvider: "gemini",
    geminiTtsVoice: "Kore",
    speechVoice: "",
    speechLang: "de-DE",
    autoReadAloud: true,
    globalMacropadShortcuts: true,
    knobMode: "scroll",
    macropad: { ...DEFAULT_MACROPAD_BINDINGS },
  };
}

export function sanitizeConfig(raw: Partial<AppConfig> | null | undefined): AppConfig {
  const defaults = createDefaultConfig();
  if (!raw || typeof raw !== "object") {
    return defaults;
  }

  const fontSize =
    typeof raw.fontSize === "number" && Number.isFinite(raw.fontSize)
      ? Math.min(36, Math.max(16, Math.round(raw.fontSize)))
      : defaults.fontSize;

  const speechRate =
    typeof raw.speechRate === "number" && Number.isFinite(raw.speechRate)
      ? Math.min(1.5, Math.max(0.6, Number(raw.speechRate.toFixed(2))))
      : defaults.speechRate;

  const rawTheme = raw.theme as string | undefined;
  const theme =
    rawTheme === "dark" || rawTheme === "dark-hc" || rawTheme === "pure-hc"
      ? "dark"
      : rawTheme === "light" || rawTheme === "light-hc"
        ? "light"
        : defaults.theme;

  const knobMode =
    raw.knobMode === "scroll" || raw.knobMode === "fontSize" || raw.knobMode === "speechRate"
      ? raw.knobMode
      : defaults.knobMode;

  const workspaceDir =
    typeof raw.workspaceDir === "string" && raw.workspaceDir.trim().length > 0
      ? raw.workspaceDir.trim()
      : defaults.workspaceDir;

  const geminiApiKey =
    typeof raw.geminiApiKey === "string" && raw.geminiApiKey.trim().length > 0
      ? raw.geminiApiKey.trim()
      : defaults.geminiApiKey;

  const DEPRECATED_MODELS = new Set([
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-2.5-flash-lite",
  ]);
  const rawModelId =
    typeof raw.modelId === "string" && raw.modelId.trim().length > 0
      ? raw.modelId.trim()
      : defaults.modelId;
  const modelId = DEPRECATED_MODELS.has(rawModelId)
    ? "gemini-3.5-flash-lite"
    : rawModelId;

  const ttsProvider =
    raw.ttsProvider === "gemini" || raw.ttsProvider === "system"
      ? raw.ttsProvider
      : defaults.ttsProvider;

  const geminiTtsVoice =
    typeof raw.geminiTtsVoice === "string" && raw.geminiTtsVoice.trim().length > 0
      ? raw.geminiTtsVoice.trim()
      : defaults.geminiTtsVoice;

  return {
    geminiApiKey,
    modelId,
    workspaceDir,
    theme,
    fontSize,
    speechRate,
    ttsProvider,
    geminiTtsVoice,
    speechVoice: typeof raw.speechVoice === "string" ? raw.speechVoice : defaults.speechVoice,
    speechLang:
      typeof raw.speechLang === "string" && raw.speechLang.trim().length > 0
        ? raw.speechLang.trim()
        : defaults.speechLang,
    autoReadAloud:
      typeof raw.autoReadAloud === "boolean" ? raw.autoReadAloud : defaults.autoReadAloud,
    globalMacropadShortcuts:
      typeof raw.globalMacropadShortcuts === "boolean"
        ? raw.globalMacropadShortcuts
        : defaults.globalMacropadShortcuts,
    knobMode,
    macropad: normalizeMacropadBindings(raw.macropad),
  };
}

export class ConfigStore {
  private readonly filePath: string;
  private cached: AppConfig | null = null;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  get(): AppConfig {
    if (this.cached) return this.cached;
    try {
      if (existsSync(this.filePath)) {
        const raw = JSON.parse(readFileSync(this.filePath, "utf8")) as Partial<AppConfig>;
        this.cached = sanitizeConfig(raw);
        return this.cached;
      }
    } catch {
      // Fall back to defaults if config file is unreadable or malformed.
    }
    this.cached = createDefaultConfig();
    return this.cached;
  }

  save(next: Partial<AppConfig>): AppConfig {
    const merged = sanitizeConfig({ ...this.get(), ...next });
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(this.filePath, JSON.stringify(merged, null, 2), "utf8");
    this.cached = merged;
    return merged;
  }
}

export function getDefaultConfigPath(userDataDir: string): string {
  return join(userDataDir, "o-pi-config.json");
}
