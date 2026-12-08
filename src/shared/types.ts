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
  tierHint: string;
}

export const CURATED_GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (Recommended)",
    description: "Fast, reliable, and lowest cost for everyday research, Excel, and voice dictation.",
    tierHint: "Free tier / $0.30 in · $2.50 out per 1M",
  },
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash (Balanced)",
    description: "Stronger reasoning and tool use at a moderate price.",
    tierHint: "Free tier / $0.75 in · $3.75 out per 1M",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen (Strong Math)",
    description: "High-capability Gemini 4 model for complex mathematical proofs and derivations.",
    tierHint: "Free tier / $1.50 in · $7.50 out per 1M",
  },
  {
    id: "gemma-4-31b-it",
    label: "Gemma 4 31B (Open Model)",
    description: "Open-weight model from Google available free of charge.",
    tierHint: "Free tier ($0/M)",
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
  AGENT_STREAM: "opi:agent:stream",
  VOICE_TRANSCRIBE: "opi:voice:transcribe",
  VOICE_SYNTHESIZE: "opi:voice:synthesize",
  MACROPAD_ACTION: "opi:macropad:action",
  MACROPAD_SET_CAPTURE: "opi:macropad:setCapture",
} as const;
