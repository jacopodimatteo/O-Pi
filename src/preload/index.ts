import { contextBridge, ipcRenderer } from "electron";
import type {
  ApiKeyTestResult,
  AppConfig,
  ChatMessage,
  ConversationSummary,
  MacropadAction,
  StreamEvent,
  SynthesisResult,
  TranscriptionResult,
} from "../shared/types.js";

const IPC = {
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

export interface OpiBridge {
  platform: NodeJS.Platform;
  getConfig: () => Promise<AppConfig>;
  saveConfig: (partial: Partial<AppConfig>) => Promise<AppConfig>;
  pickWorkspace: () => Promise<string | null>;
  testApiKey: (apiKey: string) => Promise<ApiKeyTestResult>;
  sendMessage: (text: string) => Promise<void>;
  abortAgent: () => Promise<void>;
  newSession: () => Promise<void>;
  getHistory: () => Promise<ChatMessage[]>;
  listConversations: () => Promise<ConversationSummary[]>;
  loadConversation: (id: string) => Promise<ChatMessage[]>;
  deleteConversation: (id: string) => Promise<ConversationSummary[]>;
  openPath: (targetPath: string) => Promise<string>;
  transcribeAudio: (audioBase64: string, mimeType: string) => Promise<TranscriptionResult>;
  synthesizeSpeech: (text: string) => Promise<SynthesisResult>;
  setMacropadCapturePaused: (paused: boolean) => Promise<void>;
  onStreamEvent: (cb: (event: StreamEvent) => void) => () => void;
  onMacropadAction: (cb: (action: MacropadAction) => void) => () => void;
}

const bridge: OpiBridge = {
  platform: process.platform,
  getConfig: () => ipcRenderer.invoke(IPC.CONFIG_GET),
  saveConfig: (partial) => ipcRenderer.invoke(IPC.CONFIG_SAVE, partial),
  pickWorkspace: () => ipcRenderer.invoke(IPC.CONFIG_PICK_WORKSPACE),
  testApiKey: (apiKey) => ipcRenderer.invoke(IPC.CONFIG_TEST_API_KEY, apiKey),
  sendMessage: (text) => ipcRenderer.invoke(IPC.AGENT_SEND, text),
  abortAgent: () => ipcRenderer.invoke(IPC.AGENT_ABORT),
  newSession: () => ipcRenderer.invoke(IPC.AGENT_NEW_SESSION),
  getHistory: () => ipcRenderer.invoke(IPC.AGENT_GET_HISTORY),
  listConversations: () => ipcRenderer.invoke(IPC.AGENT_LIST_CONVERSATIONS),
  loadConversation: (id) => ipcRenderer.invoke(IPC.AGENT_LOAD_CONVERSATION, id),
  deleteConversation: (id) => ipcRenderer.invoke(IPC.AGENT_DELETE_CONVERSATION, id),
  openPath: (targetPath) => ipcRenderer.invoke(IPC.SHELL_OPEN_PATH, targetPath),
  transcribeAudio: (audioBase64, mimeType) =>
    ipcRenderer.invoke(IPC.VOICE_TRANSCRIBE, audioBase64, mimeType),
  synthesizeSpeech: (text) => ipcRenderer.invoke(IPC.VOICE_SYNTHESIZE, text),
  setMacropadCapturePaused: (paused) => ipcRenderer.invoke(IPC.MACROPAD_SET_CAPTURE, paused),
  onStreamEvent: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: StreamEvent) => cb(payload);
    ipcRenderer.on(IPC.AGENT_STREAM, handler);
    return () => ipcRenderer.removeListener(IPC.AGENT_STREAM, handler);
  },
  onMacropadAction: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, action: MacropadAction) => cb(action);
    ipcRenderer.on(IPC.MACROPAD_ACTION, handler);
    return () => ipcRenderer.removeListener(IPC.MACROPAD_ACTION, handler);
  },
};

contextBridge.exposeInMainWorld("opi", bridge);
