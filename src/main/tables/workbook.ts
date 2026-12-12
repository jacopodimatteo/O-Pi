import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import ironcalc, { type Model } from '@ironcalc/nodejs';
import type { CellKind, CellView, SheetView } from '../../shared/tables';
import {
  cellName,
  parseCell,
  parseRange,
  rangeName,
  shiftFormula,
  type CellRef,
  type RangeRef,
} from '../../shared/refs';
import { XlsxFile, type CellFormat, type CellInput, type SheetInfo } from './xlsx';

/** One workbook on disk: the file itself (XlsxFile) plus the calculated values (IronCalc). */

const MAX_VIEW_CELLS = 60_000;
const MAX_WRITE_CELLS = 100_000;
const GERMAN_DATE = 'dd.mm.yyyy';
// The built-in short date of Excel follows the language of Windows. IronCalc shows it the US way.
const BUILT_IN_DATES = new Set(['mm-dd-yy', 'm/d/yy', 'm/d/yyyy', 'mm/dd/yyyy']);
const FILE_ERRORS = new Set(['#VALUE!', '#DIV/0!', '#N/A', '#REF!', '#NAME?', '#NUM!', '#NULL!']);

// CellType is a const enum in the typings and cannot be imported with isolated modules.
const LOGICAL = 4;
const ERROR = 16;

export interface CellWrite {
  at: string;
  rows: CellInput[][];
}

export interface CellFill {
  range: string;
  formula: string;
}

export interface WriteResult {
  ranges: string[];
  /** Formula cells in the written ranges that calculate to an error. */
  errors: { cell: string; error: string }[];
  /** Cells whose formula only Excel can calculate. They keep their previous value until then. */
  onlyExcel: string[];
}

export class FileInUseError extends Error {
  constructor(path: string, cause: unknown) {
    super(`"${basename(path)}" is open in Excel and therefore locked. It has to be closed there first.`, {
      cause,
    });
  }
}

interface Calculated {
  value: CellInput | { error: string };
  shown: string;
  kind: CellKind;
}

export class Workbook {
  private constructor(
    readonly path: string,
    private file: XlsxFile,
    private model: Model,
    /** Formula cells that Excel calculated but IronCalc cannot, as "sheet!B4". */
    private onlyExcel: Set<string>,
  ) {}

  static async open(path: string): Promise<Workbook> {
    const extension = extname(path).toLowerCase();
    if (!['.xlsx', '.xlsm'].includes(extension)) {
      throw new Error(`Only .xlsx and .xlsm workbooks can be opened, not "${extension || basename(path)}".`);
    }
    return Workbook.load(path, await readFile(path));
  }

  static async create(path: string, sheetName: string): Promise<Workbook> {
    if (extname(path).toLowerCase() !== '.xlsx')
      throw new Error('A new workbook needs a name ending in .xlsx.');
    return Workbook.load(path, XlsxFile.create(sheetName).toBytes());
  }

  private static async load(path: string, bytes: Uint8Array): Promise<Workbook> {
    const file = XlsxFile.open(bytes);
    const model = await calculate(file);
    const workbook = new Workbook(path, file, model, new Set());
    for (const sheet of file.sheets()) {
      const index = workbook.sheetIndex(sheet);
      for (const { ref, element } of file.cells(sheet)) {
        if (file.formula(element) === null) continue;
        const stored = file.storedValue(element);
        const isGood = stored !== null && element.getAttribute('t') !== 'e';
        if (isGood && model.getCellType(index, ref.row, ref.col) === ERROR) {
          workbook.onlyExcel.add(`${sheet.name}!${cellName(ref)}`);
        }
      }
    }
    return workbook;
  }

  sheets(): SheetInfo[] {
    return this.file.sheets();
  }

  sheet(name?: string): SheetInfo {
    return this.file.sheet(name);
  }

  private sheetIndex(sheet: SheetInfo): number {
    const index = this.model.getWorksheetsProperties().findIndex((other) => other.name === sheet.name);
    if (index < 0) throw new Error(`The sheet "${sheet.name}" cannot be calculated.`);
    return index;
  }

  usedRange(sheet: SheetInfo): RangeRef | null {
    let used: RangeRef | null = null;
    for (const { ref, element } of this.file.cells(sheet)) {
      if (!element.firstChild) continue;
      used = used
        ? {
            top: Math.min(used.top, ref.row),
            left: Math.min(used.left, ref.col),
            bottom: Math.max(used.bottom, ref.row),
            right: Math.max(used.right, ref.col),
          }
        : { top: ref.row, left: ref.col, bottom: ref.row, right: ref.col };
    }
    return used;
  }

  /** Values and formulas (English notation) of the filled cells of a range. */
  read(sheet: SheetInfo, range: RangeRef): { cell: string; value: CellInput; formula?: string }[] {
    const index = this.sheetIndex(sheet);
    const found = [];
    for (const { ref, element } of this.file.cells(sheet)) {
      if (!contains(range, ref) || !element.firstChild) continue;
      const { value, shown } = this.calculated(sheet, index, ref, element);
      const formula = this.englishFormula(index, ref);
      found.push({
        cell: cellName(ref),
        value:
          value !== null && typeof value === 'object'
            ? value.error
            : isDate(this.format(index, ref))
              ? shown
              : value,
        ...(formula && { formula }),
      });
    }
    return found;
  }

  private format(index: number, ref: CellRef): string {
    return this.model.getCellStyle(index, ref.row, ref.col).num_fmt;
  }

  private englishFormula(index: number, ref: CellRef): string | null {
    return inEnglish(this.model, () => {
      const content = this.model.getCellContent(index, ref.row, ref.col);
      return this.model.getCellFormula(index, ref.row, ref.col) === null ? null : content;
    });
  }

  private calculated(
    sheet: SheetInfo,
    index: number,
    ref: CellRef,
    element: Parameters<XlsxFile['storedValue']>[0],
  ): Calculated {
    const { model } = this;
    if (this.onlyExcel.has(`${sheet.name}!${cellName(ref)}`)) {
      const value = this.file.storedValue(element);
      const shown =
        typeof value === 'number' ? value.toLocaleString('de-DE', { useGrouping: false }) : String(value);
      return { value, shown, kind: kindOf(value) };
    }
    const type = model.getCellType(index, ref.row, ref.col);
    const shown = model.getFormattedCellValue(index, ref.row, ref.col);
    if (type === ERROR) {
      const error = inEnglish(model, () => String(model.getCellValue(index, ref.row, ref.col)));
      return { value: { error }, shown, kind: 'error' };
    }
    const value = model.getCellValue(index, ref.row, ref.col) as CellInput;
    if (type === LOGICAL)
      return { value: value === true || value === 'TRUE' || value === 'WAHR', shown, kind: 'boolean' };
    if (typeof value === 'number' && BUILT_IN_DATES.has(this.format(index, ref).toLowerCase())) {
      return { value, shown: germanDate(value), kind: 'number' };
    }
    return { value, shown, kind: kindOf(value) };
  }

  view(sheet: SheetInfo): SheetView {
    const index = this.sheetIndex(sheet);
    const colors = new ironcalc.UserModel('colors');
    colors.setTheme(this.model.getTheme());
    const cells: CellView[] = [];
    let isCut = false;
    let rowCount = 0;
    let columnCount = 0;
    for (const { ref, element } of this.file.cells(sheet)) {
      const style = this.model.getCellStyle(index, ref.row, ref.col);
      const fillColor = colors.resolveColor(style.fill.color);
      if (!element.firstChild && !fillColor) continue;
      if (cells.length >= MAX_VIEW_CELLS) {
        isCut = true;
        break;
      }
      const { shown, kind, value } = element.firstChild
        ? this.calculated(sheet, index, ref, element)
        : { shown: '', kind: 'text' as const, value: null };
      const isFormula = this.file.formula(element) !== null;
      const textColor = colors.resolveColor(style.font.color);
      const align = style.alignment?.horizontal;
      rowCount = Math.max(rowCount, ref.row);
      columnCount = Math.max(columnCount, ref.col);
      cells.push({
        row: ref.row,
        col: ref.col,
        shown,
        kind,
        source: isFormula
          ? this.model.getCellContent(index, ref.row, ref.col)
          : typeof value === 'number' && !isDate(style.num_fmt)
            ? this.model.getCellContent(index, ref.row, ref.col)
            : shown,
        isFormula,
        ...(style.font.b && { bold: true }),
        ...(style.font.i && { italic: true }),
        ...(textColor && textColor !== '#000000' && { textColor }),
        ...(fillColor && { fillColor }),
        ...((align === 'left' || align === 'center' || align === 'right') && { align }),
      });
    }
    return {
      name: sheet.name,
      rowCount,
      columnCount,
      columnWidths: this.file.columnWidths(sheet, columnCount),
      merges: this.file.merges(sheet),
      cells,
      isCut,
    };
  }

  addSheet(name: string): SheetInfo {
    return this.file.addSheet(name);
  }

  /** Changes cells and saves the file. Nothing is saved when one of the changes is not possible. */
  async write(sheet: SheetInfo, writes: CellWrite[], fills: CellFill[]): Promise<WriteResult> {
    const touched: RangeRef[] = [];
    let count = 0;
    const claim = (range: RangeRef) => {
      count += (range.bottom - range.top + 1) * (range.right - range.left + 1);
      if (count > MAX_WRITE_CELLS)
        throw new Error(`At most ${MAX_WRITE_CELLS} cells can be written at once.`);
      touched.push(range);
    };
    for (const { at, rows } of writes) {
      const start = parseCell(at);
      const width = Math.max(0, ...rows.map((row) => row.length));
      if (width === 0) continue;
      const range = {
        top: start.row,
        left: start.col,
        bottom: start.row + rows.length - 1,
        right: start.col + width - 1,
      };
      parseRange(rangeName(range));
      claim(range);
      rows.forEach((row, y) =>
        row.forEach((value, x) => this.put(sheet, { row: start.row + y, col: start.col + x }, value)),
      );
    }
    for (const { range: text, formula } of fills) {
      const range = parseRange(text);
      claim(range);
      if (!formula.startsWith('='))
        throw new Error(`"${formula}" is not a formula. A fill formula starts with "=".`);
      forEachCell(range, (ref) =>
        this.put(sheet, ref, shiftFormula(formula, ref.row - range.top, ref.col - range.left)),
      );
    }
    if (touched.length === 0) throw new Error('There is nothing to write.');
    await this.recalculate();
    for (const range of touched) this.fitColumns(sheet, range);
    await this.save();

    const index = this.sheetIndex(sheet);
    const errors: WriteResult['errors'] = [];
    for (const { ref } of this.file.cells(sheet)) {
      if (!touched.some((range) => contains(range, ref))) continue;
      if (this.model.getCellType(index, ref.row, ref.col) !== ERROR) continue;
      const error = inEnglish(this.model, () => String(this.model.getCellValue(index, ref.row, ref.col)));
      errors.push({ cell: cellName(ref), error });
    }
    return { ranges: touched.map(rangeName), errors, onlyExcel: [...this.onlyExcel] };
  }

  private put(sheet: SheetInfo, ref: CellRef, value: CellInput): void {
    this.onlyExcel.delete(`${sheet.name}!${cellName(ref)}`);
    const date = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const serial = date && dateSerial(Number(date[1]), Number(date[2]), Number(date[3]));
    this.file.setCell(sheet, ref, serial || value);
    if (serial) this.file.formatCell(sheet, ref, { numberFormat: GERMAN_DATE });
  }

  /** What he types into a cell of the panel, in German notation: "1,5", "24.12.2026", "=SUMME(A1:A3)". */
  async writeTyped(sheet: SheetInfo, ref: CellRef, typed: string): Promise<WriteResult> {
    const index = this.sheetIndex(sheet);
    const before = this.format(index, ref);
    const text = typed.trim();
    let value: CellInput = text === '' ? null : text;
    if (/^(wahr|falsch)$/i.test(text)) {
      value = text.toLowerCase() === 'wahr';
    } else if (text !== '') {
      this.model.setUserInput(index, ref.row, ref.col, text);
      this.model.evaluate();
      value =
        this.englishFormula(index, ref) ?? (this.model.getCellValue(index, ref.row, ref.col) as CellInput);
      const format = this.format(index, ref);
      if (typeof value === 'number' && format !== before && before === 'general') {
        this.file.formatCell(sheet, ref, { numberFormat: isDate(format) ? GERMAN_DATE : format });
      }
    }
    return this.write(sheet, [{ at: cellName(ref), rows: [[value]] }], []);
  }

  async applyFormat(
    sheet: SheetInfo,
    ranges: RangeRef[],
    format: CellFormat,
    columnWidth?: number,
  ): Promise<void> {
    for (const range of ranges) {
      if ((range.bottom - range.top + 1) * (range.right - range.left + 1) > MAX_WRITE_CELLS) {
        throw new Error(`At most ${MAX_WRITE_CELLS} cells can be formatted at once.`);
      }
      if (Object.keys(format).length > 0)
        forEachCell(range, (ref) => this.file.formatCell(sheet, ref, format));
      for (let col = range.left; columnWidth && col <= range.right; col += 1) {
        this.file.setColumnWidth(sheet, col, columnWidth);
      }
    }
    await this.recalculate();
    await this.save();
  }

  /** Calculates the changed file again and stores the results in it, for programs that only read values. */
  private async recalculate(): Promise<void> {
    this.model = await calculate(this.file);
    for (const sheet of this.file.sheets()) {
      const index = this.sheetIndex(sheet);
      for (const { ref, element } of this.file.cells(sheet)) {
        if (this.file.formula(element) === null) continue;
        if (this.onlyExcel.has(`${sheet.name}!${cellName(ref)}`)) continue;
        const { value } = this.calculated(sheet, index, ref, element);
        const isUnknownError = value !== null && typeof value === 'object' && !FILE_ERRORS.has(value.error);
        this.file.setResult(sheet, element, isUnknownError ? null : value);
      }
    }
  }

  private fitColumns(sheet: SheetInfo, range: RangeRef): void {
    const index = this.sheetIndex(sheet);
    const longest = new Map<number, number>();
    for (const { ref } of this.file.cells(sheet)) {
      if (!contains(range, ref)) continue;
      const { length } = this.model.getFormattedCellValue(index, ref.row, ref.col);
      longest.set(ref.col, Math.max(longest.get(ref.col) ?? 0, length));
    }
    for (const [col, length] of longest) {
      if (length > 9 && !this.file.hasColumnWidth(sheet, col)) {
        this.file.setColumnWidth(sheet, col, Math.min(length + 3, 60));
      }
    }
  }

  /** Writes next to the file first, so a crash or a full disk never leaves half a workbook. */
  private async save(): Promise<void> {
    const temporary = join(dirname(this.path), `.o-pi-${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, this.file.toBytes());
      await rename(temporary, this.path);
    } catch (error) {
      await rm(temporary, { force: true });
      throw isLocked(error) ? new FileInUseError(this.path, error) : error;
    }
  }
}

export function isLocked(error: unknown): boolean {
  return ['EBUSY', 'EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException)?.code ?? '');
}

async function calculate(file: XlsxFile): Promise<Model> {
  const temporary = join(tmpdir(), `o-pi-${randomUUID()}.xlsx`);
  try {
    await writeFile(temporary, file.calculationCopy(), { mode: 0o600 });
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const model = ironcalc.Model.fromXlsx(temporary, 'de', zone, 'de');
    model.evaluate();
    return model;
  } finally {
    await rm(temporary, { force: true });
  }
}

function inEnglish<T>(model: Model, read: () => T): T {
  model.setLanguage('en');
  model.setLocale('en');
  try {
    return read();
  } finally {
    model.setLanguage('de');
    model.setLocale('de');
  }
}

function kindOf(value: CellInput): CellKind {
  return typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'text';
}

function isDate(format: string): boolean {
  return /[dy]/i.test(format.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')) && !/general/i.test(format);
}

function dateSerial(year: number, month: number, day: number): number | null {
  const time = Date.UTC(year, month - 1, day);
  const isReal = new Date(time).getUTCDate() === day && month <= 12 && year >= 1901;
  return isReal ? Math.round(time / 86_400_000) + 25_569 : null;
}

function germanDate(serial: number): string {
  return new Date((serial - 25_569) * 86_400_000).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function contains(range: RangeRef, { row, col }: CellRef): boolean {
  return row >= range.top && row <= range.bottom && col >= range.left && col <= range.right;
}

function forEachCell(range: RangeRef, visit: (ref: CellRef) => void): void {
  for (let row = range.top; row <= range.bottom; row += 1) {
    for (let col = range.left; col <= range.right; col += 1) visit({ row, col });
  }
}
