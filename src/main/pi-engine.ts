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
import type { AppConfig, ChatMessage, StreamEvent, ToolActivity } from "../shared/types.js";
import { buildSystemPrompt } from "./system-prompt.js";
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
        summary: target ? `Inspecting spreadsheet: ${target}` : "Inspecting spreadsheet…",
        status: "running",
      };
    case "edit_excel":
      return {
        id,
        toolName,
        summary: target ? `Updating spreadsheet: ${target}` : "Updating spreadsheet…",
        status: "running",
      };
    case "open_file_on_screen":
      return {
        id,
        toolName,
        summary: target ? `Opening ${target} on screen…` : "Opening file on screen…",
        status: "running",
      };
    case "read":
      return {
        id,
        toolName,
        summary: target ? `Reading ${target}…` : "Reading file…",
        status: "running",
      };
    case "write":
    case "edit":
      return {
        id,
        toolName,
        summary: target ? `Updating ${target}…` : "Updating file…",
        status: "running",
      };
    case "bash":
      return {
        id,
        toolName,
        summary: "Running calculation / command…",
        detail: typeof args?.command === "string" ? args.command : undefined,
        status: "running",
      };
    default:
      return {
        id,
        toolName,
        summary: `Running ${toolName}…`,
        status: "running",
      };
  }
}

function summarizeToolDone(toolName: string, existingSummary: string, isError: boolean): string {
  if (isError) {
    return existingSummary.replace(/…$/, "") + " (failed)";
  }
  switch (toolName) {
    case "inspect_excel":
      return existingSummary.replace("Inspecting", "Inspected").replace(/…$/, "");
    case "edit_excel":
      return existingSummary.replace("Updating", "Updated").replace(/…$/, "");
    case "open_file_on_screen":
      return existingSummary.replace("Opening", "Opened").replace(/…$/, "");
    case "read":
      return existingSummary.replace("Reading", "Read").replace(/…$/, "");
    case "write":
    case "edit":
      return existingSummary.replace("Updating", "Updated").replace(/…$/, "");
    case "bash":
      return "Completed calculation";
    default:
      return existingSummary.replace(/…$/, "");
  }
}

function friendlyErrorMessage(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("api key") || lower.includes("401") || lower.includes("403") || lower.includes("permission")) {
    return "Your Gemini API key could not be verified. Please open Family Setup and check your key.";
  }
  if (lower.includes("429") || lower.includes("quota") || lower.includes("rate limit")) {
    return "Google Gemini's free-tier rate limit was reached for a moment. Please wait 15–30 seconds and try again.";
  }
  if (lower.includes("network") || lower.includes("fetch") || lower.includes("enotfound")) {
    return "Could not reach Google Gemini. Please check your internet connection and try again.";
  }
  return raw;
}

export class OpiAgentEngine {
  private readonly userDataDir: string;
  private readonly openPathFn: (targetPath: string) => Promise<string>;
  private readonly emitStream: (event: StreamEvent) => void;

  private session: AgentSession | null = null;
  private unsubscribe: (() => void) | null = null;
  private sessionConfigKey = "";
  private activeMessageId: string | null = null;
  private activeText = "";
  private toolCallMap = new Map<string, ToolActivity>();
  private history: ChatMessage[] = [];

  constructor(
    userDataDir: string,
    openPathFn: (targetPath: string) => Promise<string>,
    emitStream: (event: StreamEvent) => void
  ) {
    this.userDataDir = userDataDir;
    this.openPathFn = openPathFn;
    this.emitStream = emitStream;
  }

  getHistory(): ChatMessage[] {
    return [...this.history];
  }

  async newSession(config: AppConfig): Promise<void> {
    await this.disposeSession();
    this.history = [];
    if (config.geminiApiKey.trim()) {
      await this.ensureSession(config);
    }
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
        message: "No Gemini API key is set yet. Please open Family Setup to add your free Gemini API key.",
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

    const assistantMsgId = `assistant-${Date.now()}`;
    this.activeMessageId = assistantMsgId;
    this.activeText = "";
    this.toolCallMap.clear();

    this.emitStream({ type: "status", status: "thinking" });

    try {
      const session = await this.ensureSession(config);
      await session.prompt(trimmed);

      const finalText = this.activeText.trim() || session.getLastAssistantText()?.trim() || "";
      const activities = Array.from(this.toolCallMap.values());

      if (finalText) {
        this.history.push({
          id: assistantMsgId,
          role: "assistant",
          text: finalText,
          timestamp: Date.now(),
          activities: activities.length > 0 ? activities : undefined,
        });
        this.emitStream({
          type: "message_done",
          messageId: assistantMsgId,
          fullText: finalText,
        });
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
      this.emitStream({ type: "error", message });
      this.emitStream({ type: "status", status: "error", detail: message });
    } finally {
      this.activeMessageId = null;
    }
  }

  async dispose(): Promise<void> {
    await this.disposeSession();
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
      throw new Error(`Could not find Gemini model "${config.modelId}" in Pi model registry.`);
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
      this.emitStream({
        type: "tool_end",
        messageId: msgId,
        activityId: prev?.id ?? event.toolCallId,
        status: nextStatus,
        summary: nextSummary,
      });
      this.emitStream({ type: "status", status: "thinking" });
    }
  }
}
