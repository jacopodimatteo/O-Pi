import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { parseRange } from '../../src/shared/refs';
import { Workbook } from '../../src/main/tables/workbook';
import { expect, test, type OPi } from './app';

const field = (page: Page) => page.getByLabel('Ihre Nachricht');
const button = (page: Page, name: string): Locator =>
  page.locator('.composer').getByRole('button', { name, exact: true });

async function ask(page: Page, text: string): Promise<void> {
  await field(page).fill(text);
  await button(page, 'Senden').click();
}

/** The assistant writes a table and then says so. */
function writesFibonacci({ gemini }: OPi): void {
  gemini.answer = ({ toolResults }) =>
    toolResults.length === 0
      ? [
          {
            functionCall: {
              name: 'tabellen__table_write',
              args: {
                path: 'Fibonacci.xlsx',
                cells: [
                  {
                    at: 'A1',
                    rows: [
                      ['n', 'F(n)'],
                      [0, 0],
                      [1, 1],
                    ],
                  },
                ],
                fill: [
                  { range: 'A4:A202', formula: '=A3+1' },
                  { range: 'B4:B202', formula: '=B2+B3' },
                ],
              },
            },
          },
        ]
      : [
          {
            text: 'Die Zahlen stehen in **B2:B202**. Es gilt \\(F_{n+1}=F_n+F_{n-1}\\).\n\n$$\\sum_{k=1}^n F_k = F_{n+2}-1$$',
          },
        ];
}

test('a question becomes a table beside the chat, shown once with its values', async ({ opi }) => {
  const { page, gemini, folder } = opi;
  writesFibonacci(opi);
  await ask(page, 'Berechne die Fibonacci-Zahlen bis 200.');
  await expect(page.locator('.answer')).toContainText('Die Zahlen stehen in B2:B202');
  await expect(page.locator('.answer .katex-display')).toBeVisible();
  await expect(page.locator('.step')).toHaveCount(1);
  await expect(page.locator('.step')).toHaveAttribute('data-status', 'done');

  await expect(page.getByRole('heading', { name: 'Fibonacci.xlsx' })).toBeVisible();
  await expect(page.locator('[data-cell="B12"]')).toHaveText('55');
  await expect(page.locator('.highlight')).toHaveAttribute('data-range', 'A1:B202');
  await page.locator('.grid').evaluate((grid) => grid.scrollTo(0, grid.scrollHeight));
  await expect(page.locator('[data-cell="B202"]')).toHaveText('2,80571E+41');

  await expect(page.locator('.chat-row')).toHaveText('Fibonacci-Zahlen');
  const workbook = await Workbook.open(join(folder, 'Fibonacci.xlsx'));
  expect(workbook.read(workbook.sheet(), parseRange('B12'))).toEqual([
    { cell: 'B12', value: 55, formula: '=B10+B11' },
  ]);

  const { system, tools } = gemini.chatRequests[0]!;
  expect(system).toMatch(/^You are O-Pi/);
  expect(system).toContain('# tabellen');
  expect(system).not.toContain('{%');
  expect(tools).toEqual(expect.arrayContaining(['shell', 'tabellen__table_read', 'tabellen__table_undo']));
});

test('marked cells and typed values reach the assistant and the file', async ({ opi }) => {
  const { page, gemini, folder } = opi;
  writesFibonacci(opi);
  await ask(page, 'Fibonacci bitte');
  await page.locator('[data-cell="B3"]').click();
  await expect(page.locator('.formula-bar')).toHaveText('B31');
  await page.keyboard.type('2,5');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-cell="B3"]')).toHaveText('2,5');
  await expect(page.locator('[data-cell="B5"]')).toHaveText('5');
  await page.locator('[data-cell="B5"]').click();
  await expect(page.locator('.formula-bar')).toHaveText('B5=B3+B4');

  await page.locator('[data-cell="B3"]').hover();
  await page.mouse.down();
  await page.locator('[data-cell="B6"]').hover();
  await page.mouse.up();
  await expect(page.locator('.composer-selection')).toHaveText('Markiert in der Tabelle: B3:B6');
  gemini.answer = () => [{ text: 'Verstanden.' }];
  await ask(page, 'Was steht hier?');
  await expect(page.locator('.answer').last()).toContainText('Verstanden.');
  expect(gemini.chatRequests.at(-1)!.question).toContain('He has selected B3:B6');
  await expect(page.locator('.question').last()).toHaveText('Was steht hier?');

  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.locator('[data-cell="B3"]')).toHaveText('1');
  const workbook = await Workbook.open(join(folder, 'Fibonacci.xlsx'));
  expect(workbook.read(workbook.sheet(), parseRange('B3'))[0]!.value).toBe(1);
});

test('a workbook he opens himself belongs to the chat and follows changes made in Excel', async ({ opi }) => {
  const { page, gemini, folder } = opi;
  const path = join(folder, 'Messwerte.xlsx');
  const workbook = await Workbook.create(path, 'Reihe');
  await workbook.write(workbook.sheet(), [{ at: 'A1', rows: [[1], [2], ['=A1+A2']] }], []);
  await opi.app.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [file] });
  }, path);
  await page.getByRole('button', { name: 'Tabelle öffnen' }).click();
  await expect(page.locator('[data-cell="A3"]')).toHaveText('3');
  await page.locator('[data-cell="A1"]').click();
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-cell="A3"]')).toHaveText('12');
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeEnabled();

  const inExcel = await Workbook.open(path);
  await inExcel.write(inExcel.sheet(), [{ at: 'A2', rows: [[5]] }], []);
  await expect(page.locator('[data-cell="A3"]')).toHaveText('15');
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeDisabled();

  await ask(page, 'Was ist die Summe?');
  await expect(page.locator('.answer')).toContainText('Gern.');
  expect(gemini.chatRequests[0]!.question).toContain(path);
  await expect(page.locator('[data-cell="A3"]')).toHaveText('15');
  await page.getByRole('button', { name: 'Neuer Chat' }).click();
  await expect(page.locator('.table-panel')).toHaveCount(0);
  await page.locator('.chat-title').first().click();
  await expect(page.locator('[data-cell="A3"]')).toHaveText('15');
});

test('dictation fills the field, and Senden during dictation sends at once', async ({ opi }) => {
  const { page, gemini } = opi;
  await button(page, 'Sprechen').click();
  await expect(button(page, 'Fertig')).toBeVisible();
  await page.waitForTimeout(1200); // The simulated microphone beeps once per second.
  await button(page, 'Fertig').click();
  await expect(field(page)).toHaveValue('Berechne die Fibonacci-Zahlen.');
  const request = gemini.requests.find((r) => r.path.includes('flash-lite:generateContent'))!;
  expect(request.body).toContain('audio/wav');
  expect(request.body.length).toBeGreaterThan(30_000);

  await field(page).fill('');
  await opi.press('speak');
  await expect(button(page, 'Fertig')).toBeVisible();
  await page.waitForTimeout(1200);
  await opi.press('send');
  await expect(page.locator('.question')).toHaveText('Berechne die Fibonacci-Zahlen.');
  await expect(page.locator('.answer')).toContainText('Gern.');
  await expect(field(page)).toHaveValue('');
});

test('reading aloud starts only on request, pauses, ends, and repeats without a new request', async ({
  opi,
}) => {
  const { page, gemini } = opi;
  gemini.answer = () => [{ text: 'Es gilt $x^2 = 4$ in **B4**.' }];
  await ask(page, 'Hallo');
  await expect(page.locator('.answer')).toContainText('in B4');
  await expect(button(page, 'Vorlesen')).toBeEnabled();
  const voice = () => gemini.requests.filter((r) => r.path.includes('tts'));
  expect(voice()).toHaveLength(0);

  await button(page, 'Vorlesen').click();
  await expect(button(page, 'Pause')).toBeVisible();
  expect(voice()).toHaveLength(1);
  expect(JSON.parse(voice()[0]!.body)).toMatchObject({
    contents: [{ parts: [{ text: 'Es gilt x Quadrat ist gleich 4 in B4.' }] }],
    generationConfig: { speechConfig: { languageCode: 'de-DE' } },
  });
  await opi.press('read');
  await expect(button(page, 'Weiter')).toBeVisible();
  await page.waitForTimeout(2500); // Longer than the rest of the audio: paused really means paused.
  await opi.press('read');
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(button(page, 'Vorlesen')).toBeVisible({ timeout: 4000 });

  await button(page, 'Vorlesen').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await opi.press('stopReading');
  await expect(button(page, 'Vorlesen')).toBeVisible();
  expect(voice()).toHaveLength(1);
});

test('old chats return after a restart with their table and keep working', async ({ opi }) => {
  writesFibonacci(opi);
  await ask(opi.page, 'Fibonacci bitte');
  await expect(opi.page.locator('.answer')).toContainText('Die Zahlen stehen');
  await expect(opi.page.locator('.chat-row')).toHaveText('Fibonacci-Zahlen');
  await opi.page.getByRole('button', { name: 'Neuer Chat' }).click();
  await expect(opi.page.locator('.table-panel')).toHaveCount(0);
  await expect(opi.page.locator('.question')).toHaveCount(0);

  await opi.restart();
  const { page, gemini } = opi;
  await page.getByRole('button', { name: 'Fibonacci-Zahlen' }).click();
  await expect(page.locator('.question')).toHaveText('Fibonacci bitte');
  await expect(page.locator('.answer')).toContainText('Die Zahlen stehen');
  await expect(page.locator('.step')).toHaveText(/Tabelle schreiben/);
  await expect(page.locator('[data-cell="B12"]')).toHaveText('55');

  gemini.answer = ({ toolResults }) =>
    toolResults.length === 0
      ? [{ functionCall: { name: 'tabellen__table_show', args: { path: 'Fibonacci.xlsx', range: 'B150' } } }]
      : [{ text: 'Sehen Sie B150.' }];
  await ask(page, 'Zeigen Sie mir n = 148.');
  await expect(page.locator('.answer').last()).toContainText('Sehen Sie B150.');
  await expect(page.locator('.highlight')).toBeInViewport();
  await expect(page.locator('[data-cell="B150"]')).toBeInViewport();
});

test('problems are explained in German and can be retried', async ({ opi }) => {
  const { page, gemini } = opi;
  gemini.failure = { status: 402, message: 'Your prepayment credits are depleted.' };
  await ask(page, 'Hallo');
  await expect(page.getByRole('alert')).toContainText('Das Guthaben bei Google ist aufgebraucht.');
  gemini.failure = { status: 400, message: 'API key not valid. Please pass a valid API key.' };
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(page.getByRole('alert')).toContainText('Google nimmt den Schlüssel nicht an.', {
    timeout: 20_000,
  });
  await expect(page.locator('body')).not.toContainText('Ran into this error');
  gemini.failure = null;
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(page.locator('.answer')).toContainText('Gern.');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.question')).toHaveCount(1);

  await opi.restart();
  await opi.page.locator('.chat-title').first().click();
  await expect(opi.page.locator('.answer')).toContainText('Gern.');
  await expect(opi.page.locator('.question')).toHaveCount(1);
  await expect(opi.page.locator('body')).not.toContainText('Ran into this error');
});

test('Stopp ends an answer, and goose may crash without losing the chat', async ({ opi }) => {
  const { page, gemini } = opi;
  gemini.pause = 100;
  gemini.answer = () => [{ text: 'Lange Antwort. '.repeat(200) }];
  await ask(page, 'Erzählen Sie.');
  await expect(page.locator('.answer')).toContainText('Lange Antwort.');
  await button(page, 'Stopp').click();
  await expect(button(page, 'Senden')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);

  await ask(page, 'Und weiter?');
  await expect(page.locator('.answer').nth(1)).toContainText('Lange Antwort.');
  await opi.app.evaluate(() => {
    const command =
      process.platform === 'win32' ? 'taskkill /F /T /IM goose.exe' : `pkill -P ${process.pid} goose`;
    process.getBuiltinModule('node:child_process').execSync(command);
  });
  await expect(page.getByRole('alert')).toBeVisible();
  gemini.pause = 0;
  gemini.answer = () => [{ text: 'Wieder da.' }];
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(page.locator('.answer').last()).toContainText('Wieder da.');
});

test('settings change the text size and the keys, and stay after a restart', async ({ opi }) => {
  const { page } = opi;
  const zoom = () =>
    opi.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.zoomFactor);
  expect(await zoom()).toBeCloseTo(1.2);
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await page.getByRole('button', { name: 'Sehr groß' }).click();
  await expect.poll(zoom).toBeCloseTo(1.45);
  await page.getByLabel('Taste 1: Sprechen').press('Control+Alt+KeyJ');
  await expect(page.getByLabel('Taste 1: Sprechen')).toHaveValue('Ctrl+Alt+J');
  await page.getByLabel('Taste 2: Senden').press('a');
  await expect(page.locator('.settings')).toContainText('Diese Taste allein wird zum Schreiben gebraucht.');
  await opi.restart();
  await expect.poll(zoom).toBeCloseTo(1.45);
  await opi.page.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(opi.page.getByLabel('Taste 1: Sprechen')).toHaveValue('Ctrl+Alt+J');
  await expect(opi.page.getByRole('button', { name: 'Sehr groß' })).toHaveAttribute('aria-pressed', 'true');
  const registered = await opi.app.evaluate(({ globalShortcut }) =>
    globalShortcut.isRegistered('Ctrl+Alt+J'),
  );
  expect(registered).toBe(true);
});

test('on a small screen the table gets the room, and a labelled button brings the chats back', async ({
  opi,
}) => {
  const { page } = opi;
  // O-Pi fills the screen when it starts. Only then can the window become smaller.
  await expect
    .poll(() => opi.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isMaximized()))
    .toBe(true);
  await opi.app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]!;
    window.unmaximize();
    window.setSize(1024, 720);
  });
  await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThan(1000);
  await expect(page.getByRole('button', { name: 'Neuer Chat' })).toBeVisible();
  writesFibonacci(opi);
  await ask(page, 'Fibonacci bitte');
  await expect(page.locator('.table-panel')).toBeVisible();
  await expect(page.locator('.sidebar')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tabelle schließen' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Chats', exact: true }).click();
  await expect(page.locator('.chat-row')).toHaveText('Fibonacci-Zahlen');
});

test('deleting a chat asks first and leaves the workbook alone', async ({ opi }) => {
  const { page, folder } = opi;
  writesFibonacci(opi);
  await ask(page, 'Fibonacci bitte');
  await expect(page.locator('.chat-row')).toHaveText('Fibonacci-Zahlen');
  const answerDialog = (response: number) =>
    opi.app.evaluate(({ dialog }, value) => {
      dialog.showMessageBox = () => Promise.resolve({ response: value, checkboxChecked: false });
    }, response);
  await answerDialog(1);
  await page.getByRole('button', { name: 'Chat löschen' }).click();
  await expect(page.locator('.question')).toHaveCount(1);
  await answerDialog(0);
  await page.getByRole('button', { name: 'Chat löschen' }).click();
  await expect(page.locator('.chat-row')).toHaveCount(0);
  await expect(page.locator('.question')).toHaveCount(0);
  expect(existsSync(join(folder, 'Fibonacci.xlsx'))).toBe(true);
  expect(readdirSync(folder)).toEqual(['Fibonacci.xlsx']);
});

test.describe('without a key', () => {
  test.use({ apiKey: '' });
  test('O-Pi asks for it first, stores it encrypted and uses it', async ({ opi }) => {
    const { page, data } = opi;
    await expect(page.getByRole('heading', { name: 'Schlüssel von Google' })).toBeVisible();
    await expect(page.locator('.composer')).toHaveCount(0);
    await page.getByLabel('Schlüssel', { exact: true }).fill(' new-key ');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await ask(page, 'Hallo');
    await expect(page.locator('.answer')).toContainText('Gern.');
    expect(readFileSync(join(data, 'settings.json'), 'utf8')).not.toContain('new-key');
    expect(opi.gemini.keys).toEqual(new Set(['new-key']));
  });
});
