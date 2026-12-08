export type ThemeMode = "light-hc" | "dark-hc" | "pure-hc";

export type KnobMode = "scroll" | "fontSize" | "speechRate";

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
  tierHint: string;
}

export const CURATED_GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash (Recommended)",
    description: "Fast, accurate, and generous free-tier quota for everyday research & Excel.",
    tierHint: "Free tier available",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro (Deep Math)",
    description: "Strongest reasoning for complex mathematical proofs and multi-step derivations.",
    tierHint: "Free tier (lower RPM) / Pay-as-you-go",
  },
  {
    id: "gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash-Lite (Highest Free Quota)",
    description: "Lightest and fastest model with the highest free daily request limit.",
    tierHint: "Highest free tier",
  },
];

export type AgentStatus =
  | "ready"
  | "thinking"
  | "working"
  | "error";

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
  isError?: boolean;
}

export type StreamEvent =
  | { type: "status"; status: AgentStatus; detail?: string }
  | { type: "text_delta"; messageId: string; delta: string }
  | { type: "tool_start"; messageId: string; activity: ToolActivity }
  | { type: "tool_end"; messageId: string; activityId: string; status: "done" | "error"; summary?: string }
  | { type: "message_done"; messageId: string; fullText: string }
  | { type: "error"; message: string };

export interface TranscriptionResult {
  ok: boolean;
  text?: string;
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
  AGENT_STREAM: "opi:agent:stream",
  VOICE_TRANSCRIBE: "opi:voice:transcribe",
  MACROPAD_ACTION: "opi:macropad:action",
  MACROPAD_SET_CAPTURE: "opi:macropad:setCapture",
} as const;
