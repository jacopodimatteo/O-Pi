import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, session, shell } from "electron";
import type { AppConfig, StreamEvent } from "../shared/types.js";
import { IPC } from "../shared/types.js";
import { ConfigStore, getDefaultConfigPath } from "./config-store.js";
import { MacropadManager } from "./macropad.js";
import { OpiAgentEngine } from "./pi-engine.js";
import { testGeminiApiKey, transcribeAudioWithGemini } from "./transcription.js";
import { synthesizeSpeechWithGemini } from "./tts.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const isDev = Boolean(process.env.VITE_DEV_SERVER_URL) || !app.isPackaged && existsSync(join(__dirname, "../../src/renderer/index.html")) && !existsSync(join(__dirname, "../renderer/index.html"));

let mainWindow: BrowserWindow | null = null;
let configStore: ConfigStore;
let macropadManager: MacropadManager;
let agentEngine: OpiAgentEngine;

function emitStream(event: StreamEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC.AGENT_STREAM, event);
  }
}

function createWindow(initialTheme: "light" | "dark"): BrowserWindow {
  const win = new BrowserWindow({
    width: 1120,
    height: 840,
    minWidth: 760,
    minHeight: 580,
    title: "O-Pi",
    backgroundColor: initialTheme === "dark" ? "#1d1d1c" : "#ffffff",
    ...(process.platform === "darwin"
      ? {
          titleBarStyle: "hiddenInset" as const,
          trafficLightPosition: { x: 16, y: 15 },
        }
      : {}),
    webPreferences: {
      preload: join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL ?? (isDev ? "http://localhost:5173" : "");
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(join(__dirname, "../renderer/index.html"));
  }

  macropadManager.attachWindow(win);
  return win;
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC.CONFIG_GET, () => configStore.get());

  ipcMain.handle(IPC.CONFIG_SAVE, (_event, partial: Partial<AppConfig>) => {
    const updated = configStore.save(partial);
    macropadManager.updateConfig(updated.macropad, updated.globalMacropadShortcuts);
    return updated;
  });

  ipcMain.handle(IPC.CONFIG_PICK_WORKSPACE, async () => {
    if (!mainWindow) return null;
    const current = configStore.get().workspaceDir;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose Research & Documents Folder",
      defaultPath: existsSync(current) ? current : undefined,
      properties: ["openDirectory", "createDirectory"],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0] ?? null;
  });

  ipcMain.handle(IPC.CONFIG_TEST_API_KEY, async (_event, apiKey: string) => {
    return testGeminiApiKey(apiKey);
  });

  ipcMain.handle(IPC.AGENT_SEND, async (_event, text: string) => {
    const config = configStore.get();
    await agentEngine.sendMessage(text, config);
  });

  ipcMain.handle(IPC.AGENT_ABORT, async () => {
    await agentEngine.abort();
  });

  ipcMain.handle(IPC.AGENT_NEW_SESSION, async () => {
    await agentEngine.newSession(configStore.get());
  });

  ipcMain.handle(IPC.AGENT_GET_HISTORY, () => agentEngine.getHistory());

  ipcMain.handle(IPC.AGENT_LIST_CONVERSATIONS, () => agentEngine.listConversations());

  ipcMain.handle(IPC.AGENT_LOAD_CONVERSATION, async (_event, id: string) => {
    return agentEngine.loadConversation(id, configStore.get());
  });

  ipcMain.handle(IPC.AGENT_DELETE_CONVERSATION, (_event, id: string) => {
    return agentEngine.deleteConversation(id);
  });

  ipcMain.handle(IPC.SHELL_OPEN_PATH, async (_event, targetPath: string) => {
    return shell.openPath(targetPath);
  });

  ipcMain.handle(IPC.VOICE_TRANSCRIBE, async (_event, audioBase64: string, mimeType: string) => {
    const config = configStore.get();
    return transcribeAudioWithGemini(
      audioBase64,
      mimeType,
      config.geminiApiKey,
      config.speechLang
    );
  });

  ipcMain.handle(IPC.VOICE_SYNTHESIZE, async (_event, text: string) => {
    const config = configStore.get();
    return synthesizeSpeechWithGemini(
      text,
      config.geminiApiKey,
      config.geminiTtsVoice,
      config.speechLang
    );
  });

  ipcMain.handle(IPC.MACROPAD_SET_CAPTURE, (_event, paused: boolean) => {
    macropadManager.setCapturePaused(Boolean(paused));
  });
}

app.whenReady().then(() => {
  const userDataDir = app.getPath("userData");
  configStore = new ConfigStore(getDefaultConfigPath(userDataDir));
  const initialConfig = configStore.get();

  macropadManager = new MacropadManager(
    initialConfig.macropad,
    initialConfig.globalMacropadShortcuts
  );

  agentEngine = new OpiAgentEngine(
    userDataDir,
    (targetPath) => shell.openPath(targetPath),
    emitStream
  );

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === "media") {
      callback(true);
      return;
    }
    callback(false);
  });

  registerIpcHandlers();
  mainWindow = createWindow(initialConfig.theme);

  if (process.env.OPI_SMOKE_TEST === "1") {
    setTimeout(() => {
      app.quit();
    }, 1500);
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow(configStore.get().theme);
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  macropadManager?.dispose();
  void agentEngine?.dispose();
});
