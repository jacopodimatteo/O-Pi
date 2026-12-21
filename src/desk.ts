import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import type { TableView } from './view';
import type { Backups } from './backups';
import { parseRange, rangeName, type RangeRef } from './refs';
import { Workbook, type CellFill, type CellWrite, type WriteResult } from './workbook';
import type { CellFormat } from './xlsx';

interface OpenTable {
  path: string;
  sheet?: string;
  highlight: string | null;
}

/** The workbook that lies beside each chat, and every change the assistant makes to it. */
export class TableDesk {
  private open = new Map<string, OpenTable>();
  private visibleChat = '';
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private workFolder: string,
    private backups: Backups,
    private publish: (view: TableView | null) => void,
  ) {}

  resolvePath(path: string): string {
    const text = path.trim().replace(/^~(?=[\\/])/, homedir());
    return isAbsolute(text) ? resolve(text) : join(this.workFolder, text);
  }

  /** Runs one thing at a time, so two changes can never overwrite each other. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => undefined);
    return result;
  }

  /** Shows the workbook of another chat. `path`, `sheet` and `highlight` are the ones remembered from an earlier run. */
  async showChat(
    chat: string,
    path?: string,
    sheet?: string,
    highlight: string | null = null,
  ): Promise<void> {
    this.visibleChat = chat;
    if (path && !this.open.has(chat) && existsSync(path)) this.open.set(chat, { path, sheet, highlight });
    await this.refresh();
  }

  private async place(chat: string, table: OpenTable): Promise<void> {
    this.open.set(chat, table);
    if (chat === this.visibleChat) await this.refresh();
  }

  private refresh(): Promise<void> {
    return this.inTurn(async () => {
      const chat = this.visibleChat;
      const table = this.open.get(chat);
      let view: TableView | null = null;
      if (table && existsSync(table.path)) {
        const workbook = await Workbook.open(table.path);
        const sheets = workbook.sheets().filter((sheet) => !sheet.hidden);
        const active = sheets.find((sheet) => sheet.name === table.sheet) ?? sheets[0] ?? workbook.sheet();
        view = {
          path: table.path,
          fileName: basename(table.path),
          sheetNames: sheets.map((sheet) => sheet.name),
          sheet: workbook.view(active),
          highlight: table.highlight,
        };
      }
      if (chat === this.visibleChat) this.publish(view);
    });
  }

  async read(chat: string, path: string, sheetName?: string, range?: string) {
    const file = this.resolvePath(path);
    const result = await this.inTurn(async () => {
      const workbook = await Workbook.open(file);
      const sheet = workbook.sheet(sheetName);
      const used = workbook.usedRange(sheet);
      const wanted = range ? parseRange(range) : used;
      return {
        file,
        sheets: workbook.sheets().map((other) => other.name),
        sheet: sheet.name,
        usedRange: used && rangeName(used),
        cells: wanted ? workbook.read(sheet, wanted) : [],
      };
    });
    if (this.open.get(chat)?.path !== file)
      await this.place(chat, { path: file, sheet: result.sheet, highlight: null });
    return result;
  }

  async write(
    chat: string,
    path: string,
    sheetName: string | undefined,
    writes: CellWrite[],
    fills: CellFill[],
  ): Promise<WriteResult & { file: string; sheet: string }> {
    const file = this.resolvePath(path);
    const result = await this.inTurn(() =>
      this.backups.around(file, async () => {
        let workbook: Workbook;
        if (existsSync(file)) {
          workbook = await Workbook.open(file);
        } else {
          await mkdir(dirname(file), { recursive: true });
          workbook = await Workbook.create(file, sheetName ?? 'Tabelle1');
        }
        const exists = workbook
          .sheets()
          .some((sheet) => sheet.name.toLowerCase() === sheetName?.toLowerCase());
        const sheet = sheetName && !exists ? workbook.addSheet(sheetName) : workbook.sheet(sheetName);
        return { file, sheet: sheet.name, ...(await workbook.write(sheet, writes, fills)) };
      }),
    );
    await this.place(chat, { path: file, sheet: result.sheet, highlight: boundingRange(result.ranges) });
    return result;
  }

  async format(
    chat: string,
    path: string,
    sheetName: string | undefined,
    ranges: string[],
    format: CellFormat,
    columnWidth?: number,
  ): Promise<void> {
    const file = this.resolvePath(path);
    const sheet = await this.inTurn(() =>
      this.backups.around(file, async () => {
        const workbook = await Workbook.open(file);
        const target = workbook.sheet(sheetName);
        await workbook.applyFormat(target, ranges.map(parseRange), format, columnWidth);
        return target.name;
      }),
    );
    await this.place(chat, { path: file, sheet, highlight: null });
  }

  async show(chat: string, path: string, sheetName?: string, range?: string): Promise<void> {
    const file = this.resolvePath(path);
    const sheet = await this.inTurn(async () => (await Workbook.open(file)).sheet(sheetName).name);
    await this.place(chat, { path: file, sheet, highlight: range ? rangeName(parseRange(range)) : null });
  }

  async undo(chat: string, path: string): Promise<void> {
    const file = this.resolvePath(path);
    await this.inTurn(() => this.backups.undo(file));
    await this.place(chat, { path: file, sheet: this.open.get(chat)?.sheet, highlight: null });
  }
}

function boundingRange(ranges: string[]): string | null {
  if (ranges.length === 0) return null;
  const all: RangeRef[] = ranges.map(parseRange);
  return rangeName({
    top: Math.min(...all.map((r) => r.top)),
    left: Math.min(...all.map((r) => r.left)),
    bottom: Math.max(...all.map((r) => r.bottom)),
    right: Math.max(...all.map((r) => r.right)),
  });
}
