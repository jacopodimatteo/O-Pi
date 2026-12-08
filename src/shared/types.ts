export type ThemeMode = "light" | "dark";

export type KnobMode = "scroll" | "fontSize" | "speechRate";

export type TtsProvider = "gemini" | "system";

export const GEMINI_TTS_VOICES = [
  "Kore",
  "Charon",
  "Fenrir",
  "Aoede",
  "Puck",
  "Leda",
] as const;

export type MacropadAction =
  | "dictate"
  | "send"
  | "readAloud"
  | "knobLeft"
  | "knobRight"
  | "knobPress";

export type MacropadBindings = Record<MacropadAction, string>;

export interface AppConfig {
  geminiApiKey: string;
  modelId: string;
  workspaceDir: string;
  theme: ThemeMode;
  fontSize: number;
  speechRate: number;
  ttsProvider: TtsProvider;
  geminiTtsVoice: string;
  speechVoice: string;
  speechLang: string;
  autoReadAloud: boolean;
  globalMacropadShortcuts: boolean;
  knobMode: KnobMode;
  macropad: MacropadBindings;
}

export interface GeminiModelOption {
  id: string;
  label: string;
  description: string;
}

export const CURATED_GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (Empfohlen)",
    description: "Schnell und zuverlässig für Alltag, Recherche und Excel.",
  },
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash (Ausgewogen)",
    description: "Stärkere Logik und Werkzeugnutzung für anspruchsvollere Aufgaben.",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen (Starke Mathematik)",
    description: "Besonders stark für mathematische Beweise, Herleitungen und komplexe Analysen.",
  },
  {
    id: "gemma-4-31b-it",
    label: "Gemma 4 31B (Offenes Modell)",
    description: "Offenes Google-Modell ohne Nutzungsgebühren.",
  },
];

export type AgentStatus = "ready" | "thinking" | "working" | "error";

export interface ExcelCellPreview {
  value: string;
  formula?: string;
}

export interface ExcelSheetPreview {
  name: string;
  rows: ExcelCellPreview[][];
  totalRows: number;
  totalCols: number;
}

export interface ExcelPreview {
  filePath: string;
  fileName: string;
  sheets: ExcelSheetPreview[];
}

export interface ToolActivity {
  id: string;
  toolName: string;
  summary: string;
  detail?: string;
  status: "running" | "done" | "error";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  activities?: ToolActivity[];
  excelPreviews?: ExcelPreview[];
  isError?: boolean;
}

export interface ConversationRecord {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: number;
  messageCount: number;
}

export type StreamEvent =
  | { type: "status"; status: AgentStatus; detail?: string }
  | { type: "text_delta"; messageId: string; delta: string }
  | { type: "tool_start"; messageId: string; activity: ToolActivity }
  | {
      type: "tool_end";
      messageId: string;
      activityId: string;
      status: "done" | "error";
      summary?: string;
      excelPreview?: ExcelPreview;
    }
  | { type: "message_done"; messageId: string; fullText: string }
  | { type: "conversations_changed"; activeId: string }
  | { type: "error"; message: string };

export interface TranscriptionResult {
  ok: boolean;
  text?: string;
  error?: string;
}

export interface SynthesisResult {
  ok: boolean;
  audioBase64?: string;
  mimeType?: string;
  error?: string;
}

export interface ApiKeyTestResult {
  ok: boolean;
  message: string;
}

export const IPC = {
  CONFIG_GET: "opi:config:get",
  CONFIG_SAVE: "opi:config:save",
  CONFIG_PICK_WORKSPACE: "opi:config:pickWorkspace",
  CONFIG_TEST_API_KEY: "opi:config:testApiKey",
  AGENT_SEND: "opi:agent:send",
  AGENT_ABORT: "opi:agent:abort",
  AGENT_NEW_SESSION: "opi:agent:newSession",
  AGENT_GET_HISTORY: "opi:agent:getHistory",
  AGENT_LIST_CONVERSATIONS: "opi:agent:listConversations",
  AGENT_LOAD_CONVERSATION: "opi:agent:loadConversation",
  AGENT_DELETE_CONVERSATION: "opi:agent:deleteConversation",
  AGENT_STREAM: "opi:agent:stream",
  VOICE_TRANSCRIBE: "opi:voice:transcribe",
  VOICE_SYNTHESIZE: "opi:voice:synthesize",
  SHELL_OPEN_PATH: "opi:shell:openPath",
  MACROPAD_ACTION: "opi:macropad:action",
  MACROPAD_SET_CAPTURE: "opi:macropad:setCapture",
} as const;
