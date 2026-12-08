import { existsSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import {
  type AgentSession,
  type AgentSessionEvent,
  createAgentSession,
  DefaultResourceLoader,
  ModelRuntime,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import type {
  AppConfig,
  ChatMessage,
  ConversationSummary,
  ExcelPreview,
  StreamEvent,
  ToolActivity,
} from "../shared/types.js";
import { ConversationStore, getDefaultConversationsPath } from "./conversation-store.js";
import { buildSystemPrompt } from "./system-prompt.js";
import { generateConversationTitle } from "./title-generator.js";
import { createOpiCustomTools } from "./tools/excel-tools.js";

function summarizeToolStart(toolName: string, args: Record<string, unknown> | undefined): ToolActivity {
  const id = `${toolName}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const filePath = typeof args?.filePath === "string" ? basename(args.filePath) : undefined;
  const pathArg = typeof args?.path === "string" ? basename(args.path) : undefined;
  const target = filePath ?? pathArg;

  switch (toolName) {
    case "inspect_excel":
      return {
        id,
        toolName,
        summary: target ? `Prüfe Tabelle ${target}…` : "Prüfe Tabelle…",
        status: "running",
      };
    case "edit_excel":
      return {
        id,
        toolName,
        summary: target ? `Bearbeite Tabelle ${target}…` : "Bearbeite Tabelle…",
        status: "running",
      };
    case "open_file_on_screen":
      return {
        id,
        toolName,
        summary: target ? `Öffne ${target}…` : "Öffne Datei…",
        status: "running",
      };
    case "read":
      return {
        id,
        toolName,
        summary: target ? `Lese ${target}…` : "Lese Datei…",
        status: "running",
      };
    case "write":
    case "edit":
      return {
        id,
        toolName,
        summary: target ? `Schreibe ${target}…` : "Schreibe Datei…",
        status: "running",
      };
    case "bash":
      return {
        id,
        toolName,
        summary: "Führe Berechnung aus…",
        detail: typeof args?.command === "string" ? args.command : undefined,
        status: "running",
      };
    default:
      return {
        id,
        toolName,
        summary: `Führe ${toolName} aus…`,
        status: "running",
      };
  }
}

function summarizeToolDone(toolName: string, existingSummary: string, isError: boolean): string {
  if (isError) {
    return existingSummary.replace(/…$/, "") + " (fehlgeschlagen)";
  }
  switch (toolName) {
    case "inspect_excel":
      return existingSummary.replace("Prüfe", "Tabelle geprüft:").replace(/…$/, "");
    case "edit_excel":
      return existingSummary.replace("Bearbeite", "Tabelle aktualisiert:").replace(/…$/, "");
    case "open_file_on_screen":
      return existingSummary.replace("Öffne", "Geöffnet:").replace(/…$/, "");
    case "read":
      return existingSummary.replace("Lese", "Gelesen:").replace(/…$/, "");
    case "write":
    case "edit":
      return existingSummary.replace("Schreibe", "Aktualisiert:").replace(/…$/, "");
    case "bash":
      return "Berechnung abgeschlossen";
    default:
      return existingSummary.replace(/…$/, "");
  }
}

function friendlyErrorMessage(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("api key") || lower.includes("401") || lower.includes("403") || lower.includes("permission")) {
    return "Der Gemini-API-Schlüssel konnte nicht überprüft werden. Bitte prüfen Sie ihn in den Einstellungen.";
  }
  if (lower.includes("429") || lower.includes("quota") || lower.includes("rate limit")) {
    return "Das Gemini-Anfragelimit wurde kurzzeitig erreicht. Bitte warten Sie 15–30 Sekunden und versuchen Sie es erneut.";
  }
  if (lower.includes("network") || lower.includes("fetch") || lower.includes("enotfound")) {
    return "Keine Verbindung zu Google Gemini. Bitte prüfen Sie die Internetverbindung.";
  }
  return raw;
}

function deriveTitle(messages: ChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === "user" && m.text.trim());
  if (!firstUser) return "Neues Gespräch";
  const singleLine = firstUser.text.replace(/\s+/g, " ").trim();
  return singleLine.length > 52 ? singleLine.slice(0, 51) + "…" : singleLine;
}

export class OpiAgentEngine {
  private readonly userDataDir: string;
  private readonly openPathFn: (targetPath: string) => Promise<string>;
  private readonly emitStream: (event: StreamEvent) => void;
  private readonly conversationStore: ConversationStore;

  private session: AgentSession | null = null;
  private unsubscribe: (() => void) | null = null;
  private sessionConfigKey = "";
  private activeMessageId: string | null = null;
  private activeText = "";
  private toolCallMap = new Map<string, ToolActivity>();
  private activeExcelPreviews: ExcelPreview[] = [];
  private currentConversationId: string = `conv-${Date.now()}`;
  private currentTitle: string | null = null;
  private history: ChatMessage[] = [];
  private restoredContextPreamble = "";

  constructor(
    userDataDir: string,
    openPathFn: (targetPath: string) => Promise<string>,
    emitStream: (event: StreamEvent) => void
  ) {
    this.userDataDir = userDataDir;
    this.openPathFn = openPathFn;
    this.emitStream = emitStream;
    this.conversationStore = new ConversationStore(getDefaultConversationsPath(userDataDir));
  }

  getHistory(): ChatMessage[] {
    return [...this.history];
  }

  listConversations(): ConversationSummary[] {
    return this.conversationStore.list();
  }

  async loadConversation(id: string, config: AppConfig): Promise<ChatMessage[]> {
    const record = this.conversationStore.get(id);
    if (!record) return this.getHistory();

    await this.disposeSession();
    this.currentConversationId = record.id;
    this.currentTitle = record.title;
    this.history = [...record.messages];

    // Provide concise transcript context so follow-up questions continue naturally
    const recent = record.messages
      .slice(-8)
      .map((m) => `${m.role === "user" ? "Nutzer" : "O-Pi"}: ${m.text.slice(0, 600)}`)
      .join("\n\n");
    this.restoredContextPreamble = recent
      ? `[Bisheriger Gesprächsverlauf zur Orientierung:]\n${recent}\n\n[Neue Nachricht des Nutzers:]\n`
      : "";

    if (config.geminiApiKey.trim()) {
      await this.ensureSession(config);
    }
    this.emitStream({ type: "conversations_changed", activeId: this.currentConversationId });
    this.emitStream({ type: "status", status: "ready" });
    return this.getHistory();
  }

  deleteConversation(id: string): ConversationSummary[] {
    this.conversationStore.delete(id);
    if (this.currentConversationId === id) {
      this.currentConversationId = `conv-${Date.now()}`;
      this.currentTitle = null;
      this.history = [];
      this.restoredContextPreamble = "";
    }
    this.emitStream({ type: "conversations_changed", activeId: this.currentConversationId });
    return this.conversationStore.list();
  }

  async newSession(config: AppConfig): Promise<void> {
    this.saveCurrentConversation();
    await this.disposeSession();
    this.currentConversationId = `conv-${Date.now()}`;
    this.currentTitle = null;
    this.history = [];
    this.restoredContextPreamble = "";
    if (config.geminiApiKey.trim()) {
      await this.ensureSession(config);
    }
    this.emitStream({ type: "conversations_changed", activeId: this.currentConversationId });
    this.emitStream({ type: "status", status: "ready" });
  }

  async abort(): Promise<void> {
    if (this.session) {
      await this.session.abort();
    }
    this.emitStream({ type: "status", status: "ready" });
  }

  async sendMessage(text: string, config: AppConfig): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) return;

    if (!config.geminiApiKey.trim()) {
      this.emitStream({
        type: "error",
        message: "Noch kein Gemini-API-Schlüssel hinterlegt. Bitte öffnen Sie „Einstellungen“.",
      });
      return;
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: trimmed,
      timestamp: Date.now(),
    };
    this.history.push(userMsg);
    this.saveCurrentConversation();

    const assistantMsgId = `assistant-${Date.now()}`;
    this.activeMessageId = assistantMsgId;
    this.activeText = "";
    this.toolCallMap.clear();
    this.activeExcelPreviews = [];

    this.emitStream({ type: "status", status: "thinking" });

    try {
      const session = await this.ensureSession(config);
      const promptText = this.restoredContextPreamble
        ? `${this.restoredContextPreamble}${trimmed}`
        : trimmed;
      this.restoredContextPreamble = "";

      await session.prompt(promptText);

      const finalText = this.activeText.trim() || session.getLastAssistantText()?.trim() || "";
      const activities = Array.from(this.toolCallMap.values());
      const excelPreviews = [...this.activeExcelPreviews];

      if (finalText) {
        this.history.push({
          id: assistantMsgId,
          role: "assistant",
          text: finalText,
          timestamp: Date.now(),
          activities: activities.length > 0 ? activities : undefined,
          excelPreviews: excelPreviews.length > 0 ? excelPreviews : undefined,
        });
        this.saveCurrentConversation();
        this.emitStream({
          type: "message_done",
          messageId: assistantMsgId,
          fullText: finalText,
        });
        this.emitStream({ type: "conversations_changed", activeId: this.currentConversationId });

        if (!this.currentTitle) {
          const convId = this.currentConversationId;
          const snapshotMessages = [...this.history];
          void generateConversationTitle(trimmed, finalText, config.geminiApiKey).then((title) => {
            if (!title) return;
            if (this.currentConversationId === convId) {
              this.currentTitle = title;
            }
            const existing = this.conversationStore.get(convId);
            this.conversationStore.upsert({
              id: convId,
              title,
              updatedAt: existing?.updatedAt ?? Date.now(),
              messages: existing?.messages ?? snapshotMessages,
            });
            this.emitStream({ type: "conversations_changed", activeId: this.currentConversationId });
          });
        }
      }
      this.emitStream({ type: "status", status: "ready" });
    } catch (err) {
      const message = friendlyErrorMessage(err instanceof Error ? err.message : String(err));
      this.history.push({
        id: assistantMsgId,
        role: "assistant",
        text: message,
        timestamp: Date.now(),
        isError: true,
      });
      this.saveCurrentConversation();
      this.emitStream({ type: "error", message });
      this.emitStream({ type: "status", status: "error", detail: message });
    } finally {
      this.activeMessageId = null;
    }
  }

  async dispose(): Promise<void> {
    this.saveCurrentConversation();
    await this.disposeSession();
  }

  private saveCurrentConversation(): void {
    if (this.history.length === 0) return;
    this.conversationStore.upsert({
      id: this.currentConversationId,
      title: this.currentTitle ?? deriveTitle(this.history),
      updatedAt: Date.now(),
      messages: this.history,
    });
  }

  private async disposeSession(): Promise<void> {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    if (this.session) {
      this.session.dispose();
      this.session = null;
    }
    this.sessionConfigKey = "";
  }

  private async ensureSession(config: AppConfig): Promise<AgentSession> {
    const key = `${config.geminiApiKey}|${config.modelId}|${config.workspaceDir}`;
    if (this.session && this.sessionConfigKey === key) {
      return this.session;
    }

    await this.disposeSession();

    const workspaceDir = existsSync(config.workspaceDir) ? config.workspaceDir : process.cwd();
    const agentDir = join(this.userDataDir, "pi-agent");
    const sessionsDir = join(this.userDataDir, "sessions");
    mkdirSync(agentDir, { recursive: true });
    mkdirSync(sessionsDir, { recursive: true });

    const modelRuntime = await ModelRuntime.create({
      authPath: join(agentDir, "auth.json"),
      refreshOnCreate: false,
    });
    await modelRuntime.setRuntimeApiKey("google", config.geminiApiKey.trim());

    const model =
      modelRuntime.getModel("google", config.modelId) ??
      modelRuntime.getModel("google", "gemini-3.5-flash-lite") ??
      modelRuntime.getModels("google")[0];

    if (!model) {
      throw new Error(`Gemini-Modell "${config.modelId}" nicht gefunden.`);
    }

    const settingsManager = SettingsManager.inMemory({
      defaultProvider: "google",
      defaultModel: model.id,
    });

    const loader = new DefaultResourceLoader({
      cwd: workspaceDir,
      agentDir,
      settingsManager,
      noExtensions: true,
      noSkills: true,
      noPromptTemplates: true,
      noThemes: true,
      noContextFiles: true,
      systemPrompt: buildSystemPrompt(workspaceDir),
    });
    await loader.reload();

    const customTools = createOpiCustomTools(workspaceDir, this.openPathFn);
    const sessionManager = SessionManager.create(workspaceDir, sessionsDir);

    const { session } = await createAgentSession({
      cwd: workspaceDir,
      agentDir,
      modelRuntime,
      model,
      thinkingLevel: "medium",
      customTools,
      resourceLoader: loader,
      sessionManager,
      settingsManager,
    });

    this.unsubscribe = session.subscribe((event: AgentSessionEvent) => {
      this.handleSessionEvent(event);
    });

    this.session = session;
    this.sessionConfigKey = key;
    return session;
  }

  private handleSessionEvent(event: AgentSessionEvent): void {
    const msgId = this.activeMessageId ?? `assistant-${Date.now()}`;

    if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
      const delta = event.assistantMessageEvent.delta;
      this.activeText += delta;
      this.emitStream({
        type: "text_delta",
        messageId: msgId,
        delta,
      });
      return;
    }

    if (event.type === "tool_execution_start") {
      const activity = summarizeToolStart(
        event.toolName,
        event.args as Record<string, unknown> | undefined
      );
      this.toolCallMap.set(event.toolCallId, activity);
      this.emitStream({ type: "status", status: "working", detail: activity.summary });
      this.emitStream({ type: "tool_start", messageId: msgId, activity });
      return;
    }

    if (event.type === "tool_execution_end") {
      const prev = this.toolCallMap.get(event.toolCallId);
      const nextSummary = summarizeToolDone(
        event.toolName,
        prev?.summary ?? event.toolName,
        event.isError
      );
      const nextStatus: "done" | "error" = event.isError ? "error" : "done";
      if (prev) {
        prev.summary = nextSummary;
        prev.status = nextStatus;
      }

      const details = (event.result as { details?: { excelPreview?: ExcelPreview } } | undefined)
        ?.details;
      const excelPreview = !event.isError ? details?.excelPreview : undefined;
      if (excelPreview) {
        // Keep latest preview per filePath
        this.activeExcelPreviews = [
          ...this.activeExcelPreviews.filter((p) => p.filePath !== excelPreview.filePath),
          excelPreview,
        ];
      }

      this.emitStream({
        type: "tool_end",
        messageId: msgId,
        activityId: prev?.id ?? event.toolCallId,
        status: nextStatus,
        summary: nextSummary,
        excelPreview,
      });
      this.emitStream({ type: "status", status: "thinking" });
    }
  }
}
