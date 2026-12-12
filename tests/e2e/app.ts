import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, test as base, type ElectronApplication, type Page } from '@playwright/test';
import { FakeGemini } from './gemini';

export interface OPi {
  app: ElectronApplication;
  page: Page;
  gemini: FakeGemini;
  /** Where O-Pi keeps its own files. */
  data: string;
  /** Stands in for his documents folder. */
  folder: string;
  restart: () => Promise<void>;
  /** Acts like a key of the small keypad. */
  press: (action: string) => Promise<void>;
}

/** The real O-Pi with real goose, its own empty data folder, and Google replaced by FakeGemini. */
export const test = base.extend<{ apiKey: string; opi: OPi }>({
  apiKey: ['test-key', { option: true }],
  opi: async ({ apiKey }, use) => {
    const gemini = await FakeGemini.start();
    const root = mkdtempSync(join(tmpdir(), 'o-pi-e2e-'));
    const folder = mkdtempSync(join(tmpdir(), 'o-pi-docs-'));
    const launch = async () => {
      const app = await _electron.launch({
        // Set O_PI_APP to test a packaged app instead of the build in out/.
        ...(process.env.O_PI_APP && { executablePath: process.env.O_PI_APP }),
        args: [
          ...(process.env.O_PI_APP ? [] : ['.']),
          '--use-fake-device-for-media-stream',
          '--use-mock-keychain',
          // The screen of the Windows test machine is far smaller than his.
          ...(process.env.CI ? ['--force-device-scale-factor=0.5'] : []),
        ],
        env: {
          ...(process.env as Record<string, string>),
          O_PI_DATA_DIR: root,
          O_PI_WORK_DIR: folder,
          O_PI_API_KEY: apiKey,
          O_PI_GEMINI_URL: gemini.url,
        },
      });
      return { app, page: await app.firstWindow() };
    };
    const opi: OPi = {
      ...(await launch()),
      gemini,
      data: root,
      folder,
      restart: async () => {
        await opi.app.close();
        Object.assign(opi, await launch());
      },
      press: (action) =>
        opi.app.evaluate(({ BrowserWindow }, name) => {
          BrowserWindow.getAllWindows()[0]!.webContents.send('key', name);
        }, action),
    };
    await use(opi);
    await opi.app.close();
    gemini.close();
  },
});

export { expect } from '@playwright/test';
