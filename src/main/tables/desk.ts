import { existsSync, unwatchFile, watchFile } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import type { TableSelection, TableView } from '../../shared/tables';
import type { Backups } from './backups';
import { parseCell, parseRange, rangeName, type RangeRef } from '../../shared/refs';
import { Workbook, type CellFill, type CellWrite, type WriteResult } from './workbook';
import type { CellFormat } from './xlsx';

interface OpenTable {
  path: string;
  sheet?: string;
  highlight: string | null;
}

/** The workbook that lies beside each chat, and every change made to it by the assistant or by him. */
export class TableDesk {
  private open = new Map<string, OpenTable>();
  private visibleChat = '';
  private watched: string | null = null;
  private selection: TableSelection | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private workFolder: string,
    private backups: Backups,
    private publish: (view: TableView | null) => void,
    private remember: (chat: string, path: string | null) => void,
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
    this.selection = null;
    if (path && !this.open.has(chat) && existsSync(path)) this.open.set(chat, { path, sheet, highlight });
    await this.refresh();
  }

  /** A new chat has no id until its first message. Its workbook moves over when it gets one. */
  moveChat(from: string, to: string): void {
    const table = this.open.get(from);
    this.open.delete(from);
    if (table) {
      this.open.set(to, table);
      this.remember(to, table.path);
    }
    if (this.visibleChat === from) this.visibleChat = to;
  }

  discard(chat: string): void {
    this.open.delete(chat);
  }

  private async place(chat: string, table: OpenTable): Promise<void> {
    this.open.set(chat, table);
    this.remember(chat, table.path);
    if (chat === this.visibleChat) await this.refresh();
  }

  close(): void {
    this.open.delete(this.visibleChat);
    this.remember(this.visibleChat, null);
    this.selection = null;
    void this.refresh();
  }

  private refresh(): Promise<void> {
    return this.inTurn(async () => {
      const chat = this.visibleChat;
      const table = this.open.get(chat);
      this.watch(table?.path ?? null);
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
          canUndo: await this.backups.canUndo(table.path),
        };
      }
      if (chat === this.visibleChat) this.publish(view);
    });
  }

  private watch(path: string | null): void {
    if (path === this.watched) return;
    if (this.watched) unwatchFile(this.watched);
    this.watched = path;
    // Polling also works on network drives and when Excel replaces the file while saving.
    if (path) {
      watchFile(path, { interval: 1000 }, () => {
        this.refresh().catch(() => undefined); // Excel may be in the middle of saving. The next change retries.
      });
    }
  }

  dispose(): void {
    this.watch(null);
  }

  // What the assistant does, in the chat it works for.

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

  // What he does in the panel.

  get visible(): OpenTable | undefined {
    return this.open.get(this.visibleChat);
  }

  openFile(path: string): Promise<void> {
    return this.show(this.visibleChat, path);
  }

  async showSheet(name: string): Promise<void> {
    const table = this.visible;
    if (table) await this.place(this.visibleChat, { ...table, sheet: name, highlight: null });
  }

  select(selection: TableSelection | null): void {
    this.selection = selection;
  }

  async typeCell(sheetName: string, cell: string, text: string): Promise<void> {
    const table = this.visible;
    if (!table) return;
    await this.inTurn(() =>
      this.backups.around(table.path, async () => {
        const workbook = await Workbook.open(table.path);
        await workbook.writeTyped(workbook.sheet(sheetName), parseCell(cell), text);
      }),
    );
    await this.place(this.visibleChat, { ...table, highlight: null });
  }

  async undoVisible(): Promise<void> {
    if (this.visible) await this.undo(this.visibleChat, this.visible.path);
  }

  /** Tells the assistant which workbook lies beside the chat and which cells he marked. */
  context(): string | null {
    const table = this.visible;
    if (!table) return null;
    const marked = this.selection
      ? ` He has selected ${this.selection.range} on the sheet "${this.selection.sheet}".`
      : '';
    return `The workbook beside the chat is "${table.path}".${marked}`;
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
