import { app, type BrowserWindow, ipcMain, session } from "electron";
import { resolveGoogleApiKey } from "./gemini-key";
import { registerOpiMacropad, unregisterOpiMacropad } from "./macropad";
import { transcribeAudioWithGemini } from "./stt";
import { streamSpeechWithGemini } from "./tts";

let activeTtsAbort: AbortController | null = null;

export function registerOpiHandlers(getMainWindow: () => BrowserWindow | null): void {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === "media") {
      callback(true);
      return;
    }
    callback(false);
  });

  ipcMain.handle(
    "opi:stt:transcribe",
    async (_event, audioBase64: string, mimeType: string, languageHint?: string) => {
      const apiKey = resolveGoogleApiKey();
      return transcribeAudioWithGemini(audioBase64, mimeType, apiKey, languageHint ?? "de-DE");
    },
  );

  ipcMain.handle("opi:tts:stop", () => {
    if (activeTtsAbort) {
      activeTtsAbort.abort();
      activeTtsAbort = null;
    }
  });

  ipcMain.handle(
    "opi:tts:start",
    async (event, runId: number, text: string, voiceName?: string, languageCode?: string) => {
      if (activeTtsAbort) {
        activeTtsAbort.abort();
      }
      const controller = new AbortController();
      activeTtsAbort = controller;

      const apiKey = resolveGoogleApiKey();
      void streamSpeechWithGemini(
        text,
        apiKey,
        voiceName ?? "Kore",
        languageCode ?? "de-DE",
        controller.signal,
        {
          onChunk: (audioBase64, sampleRate) => {
            if (!event.sender.isDestroyed()) {
              event.sender.send("opi:tts:chunk", { runId, audioBase64, sampleRate });
            }
          },
          onDone: () => {
            if (activeTtsAbort === controller) activeTtsAbort = null;
            if (!event.sender.isDestroyed()) {
              event.sender.send("opi:tts:done", { runId });
            }
          },
          onError: (message) => {
            if (activeTtsAbort === controller) activeTtsAbort = null;
            if (!event.sender.isDestroyed()) {
              event.sender.send("opi:tts:error", { runId, message });
            }
          },
        },
      );
    },
  );

  registerOpiMacropad(getMainWindow);
  app.on("will-quit", () => {
    unregisterOpiMacropad();
  });
}
