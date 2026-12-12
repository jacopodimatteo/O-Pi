import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron';
import type { AppState, OPiApi, Result } from '../shared/app';
import type { TableView } from '../shared/tables';
import { Chats, type ChatNotes } from './chat/chats';
import { Engine } from './chat/engine';
import { germanError, logErrorsTo } from './errors';
import { registerKeys } from './keys';
import { SettingsStore } from './settings';
import { checkKey, transcribe } from './speech/gemini';
import { Reader } from './speech/reader';
import { spokenText } from './speech/spoken';
import { JsonFile } from './store';
import { Backups } from './tables/backups';
import { TableDesk } from './tables/desk';
import { startToolServer, type ToolServer } from './tables/tools';

const TEXT_ZOOM = { normal: 1, large: 1.2, huge: 1.45 };

const dataFolder = process.env.O_PI_DATA_DIR;
if (dataFolder) {
  mkdirSync(dataFolder, { recursive: true });
  app.setPath('userData', dataFolder);
}

let window: BrowserWindow | null = null;

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', showWindow);
  app
    .whenReady()
    .then(start)
    .catch((error: unknown) => {
      dialog.showErrorBox('O-Pi', `O-Pi konnte nicht starten.\n\n${String(error)}`);
      app.quit();
    });
} else {
  app.quit();
}

function showWindow(): void {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

async function start(): Promise<void> {
  const userData = app.getPath('userData');
  logErrorsTo(join(userData, 'o-pi.log'));
  const workFolder = process.env.O_PI_WORK_DIR ?? app.getPath('documents');
  const settings = new SettingsStore(join(userData, 'settings.json'));
  const notes = new JsonFile<ChatNotes>(join(userData, 'chats.json'), { chats: {} });

  let table: TableView | null = null;
  let blockedShortcuts: AppState['blockedShortcuts'] = [];
  const publish = (changes: Partial<AppState>) => {
    if (window && !window.isDestroyed()) window.webContents.send('state', changes);
  };

  const desk = new TableDesk(
    workFolder,
    new Backups(join(userData, 'backups')),
    (view) => {
      table = view;
      publish({ table });
    },
    (chat, path) => chats.rememberTable(chat, path),
  );
  const toolServer: ToolServer = await startToolServer(desk, (key) => chats.chatOfToolKey(key));
  const engine = new Engine({
    binary: engineBinary(),
    folder: join(userData, 'engine'),
    workFolder,
    toolFolder: app.isPackaged ? join(process.resourcesPath, 'tools') : null,
    apiKey: () => settings.apiKey,
    toolServer: (key) => ({ url: toolServer.url(key), token: toolServer.token }),
    onUpdate: (id, update) => chats.onUpdate(id, update),
    onExit: () => chats.engineEnded(),
  });
  const chats: Chats = new Chats(engine, desk, notes, publish);
  const reader = new Reader((event) => {
    if (window && !window.isDestroyed()) window.webContents.send('audio', event);
  });

  const useShortcuts = () => {
    blockedShortcuts = registerKeys(settings.settings.shortcuts, (action) => {
      if (action === 'speak') showWindow();
      window?.webContents.send('key', action);
    });
    publish({ blockedShortcuts });
  };

  const openTable = async (path: string) => {
    await desk.openFile(path);
  };

  const actions: Actions = {
    send: (text) => chats.send(text),
    retry: () => chats.retry(),
    stop: () => chats.stop(),
    newChat: () => chats.startNew(),
    openChat: (id) => chats.open(id),
    deleteChat: async (id) => {
      const title = chats.list.find((chat) => chat.id === id)?.title ?? '';
      const { response } = await dialog.showMessageBox(window!, {
        type: 'question',
        message: `Den Chat „${title}“ löschen?`,
        detail: 'Er lässt sich danach nicht wiederherstellen. Ihre Excel-Dateien bleiben erhalten.',
        buttons: ['Löschen', 'Behalten'],
        defaultId: 1,
        cancelId: 1,
      });
      if (response === 0) await chats.remove(id);
    },

    transcribe: (wav) => transcribe(requireKey(), wav),
    readAloud: (readingId, messageId) => {
      const text = chats.message(messageId);
      if (!text) throw new Error('This message does not exist.');
      void reader.read(readingId, requireKey(), text, settings.settings.voice);
    },
    stopReading: () => reader.stop(),

    chooseTable: async () => {
      const { filePaths } = await dialog.showOpenDialog(window!, {
        title: 'Excel-Tabelle öffnen',
        defaultPath: workFolder,
        filters: [{ name: 'Excel-Tabellen', extensions: ['xlsx', 'xlsm'] }],
        properties: ['openFile'],
      });
      if (filePaths[0]) await openTable(filePaths[0]);
    },
    openTablePath: openTable,
    closeTable: () => desk.close(),
    showSheet: (name) => desk.showSheet(name),
    selectCells: (selection) => desk.select(selection),
    typeCell: (sheet, cell, text) => desk.typeCell(sheet, cell, text),
    undoTable: () => desk.undoVisible(),
    openInExcel: async () => {
      const path = desk.visible?.path;
      const problem = path && (await shell.openPath(path));
      if (problem) throw new Error(problem);
    },

    openLink: async (url) => {
      if (/^https?:\/\//i.test(url)) await shell.openExternal(url);
    },
    saveSettings: (changes) => {
      settings.update(changes);
      if (changes.textSize) window?.webContents.setZoomFactor(TEXT_ZOOM[settings.settings.textSize]);
      if (changes.shortcuts) useShortcuts();
      publish({ settings: settings.settings });
    },
    saveKey: async (key) => {
      await checkKey(key.trim());
      settings.apiKey = key.trim();
      await engine.stop();
      chats.engineEnded();
      publish({ hasKey: true });
    },
  };

  function requireKey(): string {
    const key = settings.apiKey;
    if (!key) throw new Error('API key missing');
    return key;
  }

  ipcMain.handle('getState', (): AppState => ({
    chats: chats.list,
    chat: chats.current,
    table,
    settings: settings.settings,
    hasKey: settings.apiKey !== null,
    blockedShortcuts,
  }));
  for (const [name, action] of Object.entries(actions)) {
    ipcMain.handle(name, async (event, ...values: unknown[]): Promise<Result<unknown>> => {
      if (event.sender !== window?.webContents) return { ok: false, message: 'Nicht erlaubt.' };
      try {
        return { ok: true, value: await (action as (...args: unknown[]) => unknown)(...values) };
      } catch (error) {
        return { ok: false, message: germanError(error) };
      }
    });
  }

  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => {
    reader.stop();
    desk.dispose();
    toolServer.close();
    void engine.stop();
  });

  openWindow(TEXT_ZOOM[settings.settings.textSize]);
  useShortcuts();
  void spokenText(''); // Loads the German rules for formulas now, so the first reading starts sooner.
  await desk.showChat('new');
  await chats.refreshList().catch(() => undefined); // Without the list he can still start a new chat.
}

/** The calls of the window, without the ones that only listen. */
type Actions = {
  [Name in Exclude<keyof OPiApi, 'getState' | 'onState' | 'onAudio' | 'onKey' | 'dropTable'>]: (
    ...args: Parameters<OPiApi[Name]>
  ) => ActionValue<OPiApi[Name]> | Promise<ActionValue<OPiApi[Name]>>;
} & { openTablePath: (path: string) => Promise<void> };
type ActionValue<F> = F extends (...args: never[]) => Promise<Result<infer T>> ? T : never;

function engineBinary(): string {
  const name = process.platform === 'win32' ? 'goose.exe' : 'goose';
  if (app.isPackaged) return join(process.resourcesPath, 'engine', name);
  const folder = dirname(
    createRequire(import.meta.url).resolve(
      `@aaif/goose-binary-${process.platform}-${process.arch}/package.json`,
    ),
  );
  const binary = join(folder, 'bin', name);
  if (!existsSync(binary)) throw new Error(`goose is missing: ${binary}`);
  return binary;
}

function openWindow(zoomFactor: number): void {
  Menu.setApplicationMenu(
    process.platform === 'darwin'
      ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }])
      : null,
  );
  session.defaultSession.setPermissionRequestHandler((contents, permission, allow) => {
    allow(contents === window?.webContents && permission === 'media');
  });
  window = new BrowserWindow({
    title: 'O-Pi',
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      zoomFactor,
    },
  });
  window.once('ready-to-show', () => {
    window?.maximize();
    window?.show();
  });
  window.on('closed', () => (window = null));
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('did-finish-load', () => window?.webContents.setZoomFactor(zoomFactor));
  if (process.env.ELECTRON_RENDERER_URL) void window.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void window.loadFile(join(import.meta.dirname, '../renderer/index.html'));
}
