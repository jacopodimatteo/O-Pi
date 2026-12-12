import { DOMParser, XMLSerializer, type Document, type Element } from '@xmldom/xmldom';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { cellName, parseCell, parseRange, shiftFormula, type CellRef } from '../../shared/refs';

/**
 * Edits an .xlsx file in place: only the touched cells and styles change, and every other part
 * (charts, pictures, pivot tables, macros, comments) is written back byte for byte.
 */

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CONTENT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const MAX_UNPACKED_BYTES = 400 * 1024 * 1024;

export type CellInput = string | number | boolean | null;

export interface CellFormat {
  bold?: boolean;
  italic?: boolean;
  /** RRGGBB */
  textColor?: string;
  /** RRGGBB */
  fillColor?: string;
  numberFormat?: string;
  align?: 'left' | 'center' | 'right';
  wrap?: boolean;
}

export interface SheetInfo {
  name: string;
  path: string;
  hidden: boolean;
}

// Excel stores functions added after 2007 with a prefix and shows #NAME? without it.
const PREFIXED_FUNCTIONS = new Set(
  (
    'ACOT ACOTH AGGREGATE ARABIC BASE BETA.DIST BETA.INV BINOM.DIST BINOM.DIST.RANGE BINOM.INV BITAND BITLSHIFT BITOR ' +
    'BITRSHIFT BITXOR CEILING.MATH CEILING.PRECISE CHISQ.DIST CHISQ.DIST.RT CHISQ.INV CHISQ.INV.RT CHISQ.TEST COMBINA ' +
    'CONCAT CONFIDENCE.NORM CONFIDENCE.T COT COTH COVARIANCE.P COVARIANCE.S CSC CSCH DAYS DECIMAL ERF.PRECISE ERFC.PRECISE ' +
    'EXPON.DIST F.DIST F.DIST.RT F.INV F.INV.RT F.TEST FLOOR.MATH FLOOR.PRECISE FORMULATEXT GAMMA GAMMA.DIST GAMMA.INV ' +
    'GAMMALN.PRECISE GAUSS HYPGEOM.DIST IFNA IFS ISFORMULA ISOWEEKNUM LOGNORM.DIST LOGNORM.INV MAXIFS MINIFS MODE.MULT ' +
    'MODE.SNGL MUNIT NEGBINOM.DIST NETWORKDAYS.INTL NORM.DIST NORM.INV NORM.S.DIST NORM.S.INV NUMBERVALUE PERCENTILE.EXC ' +
    'PERCENTILE.INC PERCENTRANK.EXC PERCENTRANK.INC PERMUTATIONA PHI POISSON.DIST QUARTILE.EXC QUARTILE.INC RANK.AVG RANK.EQ ' +
    'SEC SECH SHEET SHEETS SKEW.P STDEV.P STDEV.S SWITCH T.DIST T.DIST.2T T.DIST.RT T.INV T.INV.2T T.TEST TEXTJOIN UNICHAR ' +
    'UNICODE VAR.P VAR.S WEIBULL.DIST WORKDAY.INTL XLOOKUP XMATCH XOR Z.TEST'
  ).split(' '),
);

export function storedFormula(formula: string): string {
  return formula
    .trim()
    .replace(/^=/, '')
    .replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'|(?<![\w.])([A-Za-z][A-Za-z0-9.]*)(?=\()/g, (token, name) =>
      name && PREFIXED_FUNCTIONS.has(name.toUpperCase()) ? `_xlfn.${name.toUpperCase()}` : token,
    );
}

function children(parent: Element, name?: string): Element[] {
  const found: Element[] = [];
  for (let node = parent.firstChild; node; node = node.nextSibling) {
    if (node.nodeType === 1 && (!name || (node as Element).localName === name)) found.push(node as Element);
  }
  return found;
}

function child(parent: Element, name: string): Element | undefined {
  return children(parent, name)[0];
}

function text(element: Element | undefined): string {
  return element?.textContent ?? '';
}

function resolvePath(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const part of target.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  return parts.join('/');
}

function relsPath(part: string): string {
  const slash = part.lastIndexOf('/');
  return `${part.slice(0, slash + 1)}_rels/${part.slice(slash + 1)}.rels`;
}

export class XlsxFile {
  private documents = new Map<string, Document>();
  private changed = new Set<string>();
  private strings?: string[];
  private rowIndex = new Map<string, Map<number, Element>>();
  private workbookPath: string;

  private constructor(private parts: Record<string, Uint8Array>) {
    const root = this.document('_rels/.rels').documentElement!;
    const relation = children(root).find((r) => r.getAttribute('Type')?.endsWith('/officeDocument'));
    const target = relation?.getAttribute('Target');
    if (!target) throw new Error('This file is not an Excel workbook (.xlsx).');
    this.workbookPath = resolvePath('', target);
  }

  static open(bytes: Uint8Array): XlsxFile {
    let unpacked = 0;
    let parts: Record<string, Uint8Array>;
    try {
      parts = unzipSync(bytes, {
        filter: (file) => {
          unpacked += file.originalSize;
          if (unpacked > MAX_UNPACKED_BYTES) throw new Error('too large');
          return true;
        },
      });
    } catch (error) {
      if (unpacked > MAX_UNPACKED_BYTES) throw new Error('This workbook is too large to open here.');
      throw new Error('This file is not a readable .xlsx workbook. It may be protected with a password.', {
        cause: error,
      });
    }
    if (!parts['_rels/.rels']) throw new Error('This file is not an Excel workbook (.xlsx).');
    return new XlsxFile(parts);
  }

  static create(sheetName: string): XlsxFile {
    const xml = (body: string) => strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${body}`);
    const file = new XlsxFile({
      '[Content_Types].xml': xml(
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
          `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
          `<Default Extension="xml" ContentType="application/xml"/>` +
          `<Override PartName="/xl/workbook.xml" ContentType="${CONTENT}.sheet.main+xml"/>` +
          `<Override PartName="/xl/styles.xml" ContentType="${CONTENT}.styles+xml"/></Types>`,
      ),
      '_rels/.rels': xml(
        `<Relationships xmlns="${PACKAGE_REL}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ),
      'xl/workbook.xml': xml(`<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets/></workbook>`),
      'xl/_rels/workbook.xml.rels': xml(
        `<Relationships xmlns="${PACKAGE_REL}"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
      ),
      'xl/styles.xml': xml(
        `<styleSheet xmlns="${MAIN}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>` +
          `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
          `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
          `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
          `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>` +
          `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      ),
    });
    file.addSheet(sheetName);
    return file;
  }

  private document(path: string): Document {
    const cached = this.documents.get(path);
    if (cached) return cached;
    const bytes = this.parts[path];
    if (!bytes) throw new Error(`The workbook is damaged: ${path} is missing.`);
    const parsed = new DOMParser().parseFromString(strFromU8(bytes).replace(/^﻿/, ''), 'text/xml');
    this.documents.set(path, parsed);
    return parsed;
  }

  private edit(path: string): Document {
    this.changed.add(path);
    return this.document(path);
  }

  private relations(part: string): { id: string; type: string; path: string }[] {
    const path = relsPath(part);
    if (!this.parts[path]) return [];
    return children(this.document(path).documentElement!)
      .filter((r) => r.getAttribute('TargetMode') !== 'External')
      .map((r) => ({
        id: r.getAttribute('Id') ?? '',
        type: r.getAttribute('Type') ?? '',
        path: resolvePath(part, r.getAttribute('Target') ?? ''),
      }));
  }

  sheets(): SheetInfo[] {
    const relations = new Map(this.relations(this.workbookPath).map((r) => [r.id, r]));
    const list = child(this.document(this.workbookPath).documentElement!, 'sheets');
    return children(list!)
      .map((sheet) => ({
        name: sheet.getAttribute('name') ?? '',
        path: relations.get(sheet.getAttributeNS(REL, 'id') ?? '')?.path ?? '',
        hidden: ['hidden', 'veryHidden'].includes(sheet.getAttribute('state') ?? ''),
      }))
      .filter((sheet) => sheet.path.includes('worksheets/'));
  }

  sheet(name?: string): SheetInfo {
    const all = this.sheets();
    const found = name
      ? all.find((sheet) => sheet.name.toLowerCase() === name.toLowerCase())
      : (all.find((sheet) => !sheet.hidden) ?? all[0]);
    if (!found) {
      throw new Error(`There is no sheet "${name}". Sheets: ${all.map((sheet) => sheet.name).join(', ')}.`);
    }
    return found;
  }

  addSheet(name: string): SheetInfo {
    if (!name.trim() || name.length > 31 || /[\\/?*[\]:]|^'|'$/.test(name)) {
      throw new Error(`"${name}" is not a valid sheet name (at most 31 characters, none of \\ / ? * [ ] :).`);
    }
    if (this.sheets().some((sheet) => sheet.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`The sheet "${name}" already exists.`);
    }
    const folder = this.workbookPath.slice(0, this.workbookPath.lastIndexOf('/') + 1);
    let number = 1;
    while (this.parts[`${folder}worksheets/sheet${number}.xml`]) number += 1;
    const path = `${folder}worksheets/sheet${number}.xml`;
    this.parts[path] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${MAIN}"><sheetData/></worksheet>`,
    );

    const types = this.edit('[Content_Types].xml');
    const override = types.createElementNS(types.documentElement!.namespaceURI, 'Override');
    override.setAttribute('PartName', `/${path}`);
    override.setAttribute('ContentType', `${CONTENT}.worksheet+xml`);
    types.documentElement!.appendChild(override);

    const rels = this.edit(relsPath(this.workbookPath));
    const ids = new Set(children(rels.documentElement!).map((r) => r.getAttribute('Id')));
    let id = 1;
    while (ids.has(`rId${id}`)) id += 1;
    const relation = rels.createElementNS(PACKAGE_REL, 'Relationship');
    relation.setAttribute('Id', `rId${id}`);
    relation.setAttribute('Type', `${REL}/worksheet`);
    relation.setAttribute('Target', `worksheets/sheet${number}.xml`);
    rels.documentElement!.appendChild(relation);

    const workbook = this.edit(this.workbookPath);
    const list = child(workbook.documentElement!, 'sheets')!;
    const sheetIds = children(list).map((sheet) => Number(sheet.getAttribute('sheetId')) || 0);
    const sheet = workbook.createElementNS(MAIN, 'sheet');
    sheet.setAttribute('name', name);
    sheet.setAttribute('sheetId', String(Math.max(0, ...sheetIds) + 1));
    sheet.setAttributeNS(REL, 'r:id', `rId${id}`);
    list.appendChild(sheet);
    return { name, path, hidden: false };
  }

  private rows(sheet: SheetInfo): Map<number, Element> {
    const cached = this.rowIndex.get(sheet.path);
    if (cached) return cached;
    const rows = new Map<number, Element>();
    let next = 1;
    for (const row of children(child(this.document(sheet.path).documentElement!, 'sheetData')!, 'row')) {
      const number = Number(row.getAttribute('r')) || next;
      if (!row.getAttribute('r')) row.setAttribute('r', String(number));
      let nextCol = 1;
      for (const cell of children(row, 'c')) {
        const ref = cell.getAttribute('r');
        const col = ref ? parseCell(ref).col : nextCol;
        if (!ref) cell.setAttribute('r', cellName({ row: number, col }));
        nextCol = col + 1;
      }
      rows.set(number, row);
      next = number + 1;
    }
    this.rowIndex.set(sheet.path, rows);
    return rows;
  }

  *cells(sheet: SheetInfo): Generator<{ ref: CellRef; element: Element }> {
    for (const [row, element] of this.rows(sheet)) {
      for (const cell of children(element, 'c')) {
        yield { ref: { row, col: parseCell(cell.getAttribute('r')!).col }, element: cell };
      }
    }
  }

  private findCell(sheet: SheetInfo, ref: CellRef): Element | undefined {
    const row = this.rows(sheet).get(ref.row);
    return row && children(row, 'c').find((cell) => cell.getAttribute('r') === cellName(ref));
  }

  private ensureCell(sheet: SheetInfo, ref: CellRef): Element {
    const rows = this.rows(sheet);
    const document = this.edit(sheet.path);
    let row = rows.get(ref.row);
    if (!row) {
      row = document.createElementNS(MAIN, 'row');
      row.setAttribute('r', String(ref.row));
      const data = child(document.documentElement!, 'sheetData')!;
      const last = data.lastChild as Element | null;
      const following =
        last?.nodeType === 1 && Number(last.getAttribute('r')) < ref.row
          ? null
          : children(data, 'row').find((other) => Number(other.getAttribute('r')) > ref.row);
      data.insertBefore(row, following ?? null);
      rows.set(ref.row, row);
    }
    let before: Element | null = null;
    for (const cell of children(row, 'c')) {
      const col = parseCell(cell.getAttribute('r')!).col;
      if (col === ref.col) return cell;
      if (col > ref.col) {
        before = cell;
        break;
      }
    }
    const cell = document.createElementNS(MAIN, 'c');
    cell.setAttribute('r', cellName(ref));
    const rowStyle = row.getAttribute('customFormat') === '1' ? row.getAttribute('s') : null;
    const style = rowStyle ?? this.column(sheet, ref.col)?.getAttribute('style');
    if (style) cell.setAttribute('s', style);
    row.insertBefore(cell, before);
    row.removeAttribute('spans');
    return cell;
  }

  private sharedStrings(): string[] {
    if (!this.strings) {
      const part = this.relations(this.workbookPath).find((r) => r.type.endsWith('/sharedStrings'))?.path;
      this.strings =
        part && this.parts[part] ? children(this.document(part).documentElement!, 'si').map(richText) : [];
    }
    return this.strings;
  }

  /** The value stored in the file, without calculating anything. */
  storedValue(cell: Element): CellInput {
    const raw = text(child(cell, 'v'));
    switch (cell.getAttribute('t')) {
      case 's':
        return this.sharedStrings()[Number(raw)] ?? '';
      case 'inlineStr': {
        const inline = child(cell, 'is');
        return inline ? richText(inline) : '';
      }
      case 'b':
        return raw === '1';
      case 'str':
      case 'e':
      case 'd':
        return raw;
      default:
        return raw === '' ? null : Number(raw);
    }
  }

  formula(cell: Element): string | null {
    const formula = child(cell, 'f');
    return formula ? text(formula) : null;
  }

  /** Turns shared formulas into plain ones, so that replacing one cell cannot break the others. */
  private unshareFormulas(sheet: SheetInfo): void {
    const masters = new Map<string, { formula: string; ref: CellRef }>();
    for (const { ref, element } of this.cells(sheet)) {
      const formula = child(element, 'f');
      if (formula?.getAttribute('t') !== 'shared') continue;
      const id = formula.getAttribute('si') ?? '';
      const own = text(formula);
      if (own) masters.set(id, { formula: own, ref });
      const master = masters.get(id);
      if (!master) continue;
      this.changed.add(sheet.path);
      formula.textContent = shiftFormula(master.formula, ref.row - master.ref.row, ref.col - master.ref.col);
      for (const name of ['t', 'si', 'ref']) formula.removeAttribute(name);
    }
  }

  private unshared = new Set<string>();

  setCell(sheet: SheetInfo, ref: CellRef, value: CellInput): void {
    if (!this.unshared.has(sheet.path)) {
      this.unshareFormulas(sheet);
      this.unshared.add(sheet.path);
    }
    if (value === null && !this.findCell(sheet, ref)) return;
    const cell = this.ensureCell(sheet, ref);
    const formula = child(cell, 'f');
    if (formula?.getAttribute('t') === 'array' && (formula.getAttribute('ref') ?? '').includes(':')) {
      throw new Error(`${cellName(ref)} belongs to an array formula and cannot be changed on its own.`);
    }
    if (formula) this.dropCalculationChain();
    for (const node of children(cell)) cell.removeChild(node);
    for (const name of ['t', 'cm', 'vm']) cell.removeAttribute(name);
    const document = this.edit(sheet.path);
    const append = (name: string, content: string, parent: Element = cell) => {
      const element = document.createElementNS(MAIN, name);
      element.textContent = content;
      parent.appendChild(element);
      return element;
    };
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new Error(`${cellName(ref)} needs a finite number.`);
      append('v', String(value));
    } else if (typeof value === 'boolean') {
      cell.setAttribute('t', 'b');
      append('v', value ? '1' : '0');
    } else if (value?.startsWith('=') && value.length > 1) {
      append('f', storedFormula(value));
      append('v', '0'); // Replaced by the calculated result before the file is saved.
      this.dropCalculationChain();
    } else if (value !== null) {
      cell.setAttribute('t', 'inlineStr');
      const content = append(
        't',
        value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''),
        append('is', ''),
      );
      content.setAttribute('xml:space', 'preserve');
    }
    this.renameTableColumn(sheet, ref, value);
  }

  /** Stores a calculated result next to its formula, as Excel does when it saves. */
  setResult(sheet: SheetInfo, cell: Element, result: CellInput | { error: string }): void {
    const old = child(cell, 'v');
    if (old) cell.removeChild(old);
    cell.removeAttribute('t');
    const document = this.edit(sheet.path);
    if (result === null) return;
    const value = document.createElementNS(MAIN, 'v');
    if (typeof result === 'object') {
      cell.setAttribute('t', 'e');
      value.textContent = result.error;
    } else if (typeof result === 'boolean') {
      cell.setAttribute('t', 'b');
      value.textContent = result ? '1' : '0';
    } else {
      if (typeof result === 'string') cell.setAttribute('t', 'str');
      value.textContent = String(result);
    }
    cell.appendChild(value);
  }

  /** Excel repairs a file whose table header text differs from the table definition. */
  private renameTableColumn(sheet: SheetInfo, ref: CellRef, value: CellInput): void {
    for (const relation of this.relations(sheet.path).filter((r) => r.type.endsWith('/table'))) {
      const table = this.document(relation.path).documentElement!;
      const area = parseRange(table.getAttribute('ref') ?? 'A1');
      if (table.getAttribute('headerRowCount') === '0') continue;
      if (ref.row !== area.top || ref.col < area.left || ref.col > area.right) continue;
      if (typeof value !== 'string' || !value || value.startsWith('=')) {
        throw new Error(`${cellName(ref)} is a column heading of an Excel table and needs a text.`);
      }
      this.edit(relation.path);
      children(child(table, 'tableColumns')!, 'tableColumn')[ref.col - area.left]?.setAttribute(
        'name',
        value,
      );
    }
  }

  private dropCalculationChain(): void {
    const chain = this.relations(this.workbookPath).find((r) => r.type.endsWith('/calcChain'));
    if (!chain) return;
    const rels = this.edit(relsPath(this.workbookPath)).documentElement!;
    for (const relation of children(rels)) {
      if (relation.getAttribute('Id') === chain.id) rels.removeChild(relation);
    }
    const types = this.edit('[Content_Types].xml').documentElement!;
    for (const type of children(types)) {
      if (type.getAttribute('PartName') === `/${chain.path}`) types.removeChild(type);
    }
    delete this.parts[chain.path];
  }

  private stylesPath(): string {
    const path = this.relations(this.workbookPath).find((r) => r.type.endsWith('/styles'))?.path;
    if (!path) throw new Error('This workbook has no styles and cannot be formatted.');
    return path;
  }

  private formatCache = new Map<string, string>();

  formatCell(sheet: SheetInfo, ref: CellRef, format: CellFormat): void {
    const cell = this.ensureCell(sheet, ref);
    const base = cell.getAttribute('s') ?? '0';
    const key = `${base}|${JSON.stringify(format)}`;
    let style = this.formatCache.get(key);
    if (style === undefined) {
      style = String(this.addStyle(Number(base), format));
      this.formatCache.set(key, style);
    }
    cell.setAttribute('s', style);
  }

  private addStyle(base: number, format: CellFormat): number {
    const document = this.edit(this.stylesPath());
    const root = document.documentElement!;
    const add = (list: Element, item: Element) => {
      list.appendChild(item);
      const count = children(list).length;
      list.setAttribute('count', String(count));
      return count - 1;
    };
    const make = (name: string, attributes: Record<string, string>) => {
      const element = document.createElementNS(MAIN, name);
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
      return element;
    };
    const formats = child(root, 'cellXfs')!;
    const xf = (children(formats, 'xf')[base] ?? children(formats, 'xf')[0]!).cloneNode(true) as Element;

    if (format.bold !== undefined || format.italic !== undefined || format.textColor) {
      const fonts = child(root, 'fonts')!;
      const font = children(fonts, 'font')[Number(xf.getAttribute('fontId')) || 0]!.cloneNode(
        true,
      ) as Element;
      const set = (name: string, on: boolean | undefined) => {
        if (on === undefined) return;
        for (const old of children(font, name)) font.removeChild(old);
        if (on) font.insertBefore(make(name, {}), font.firstChild);
      };
      set('i', format.italic);
      set('b', format.bold);
      if (format.textColor) {
        const color = make('color', { rgb: `FF${format.textColor.toUpperCase()}` });
        const old = child(font, 'color');
        if (old) font.replaceChild(color, old);
        else font.insertBefore(color, child(font, 'sz') ?? child(font, 'name') ?? null);
      }
      xf.setAttribute('fontId', String(add(fonts, font)));
      xf.setAttribute('applyFont', '1');
    }
    if (format.fillColor) {
      const fill = make('fill', {});
      const pattern = make('patternFill', { patternType: 'solid' });
      pattern.appendChild(make('fgColor', { rgb: `FF${format.fillColor.toUpperCase()}` }));
      pattern.appendChild(make('bgColor', { indexed: '64' }));
      fill.appendChild(pattern);
      xf.setAttribute('fillId', String(add(child(root, 'fills')!, fill)));
      xf.setAttribute('applyFill', '1');
    }
    if (format.numberFormat) {
      let list = child(root, 'numFmts');
      if (!list) {
        list = make('numFmts', { count: '0' });
        root.insertBefore(list, root.firstChild);
      }
      const known = children(list).find((f) => f.getAttribute('formatCode') === format.numberFormat);
      const ids = children(list).map((f) => Number(f.getAttribute('numFmtId')));
      const id = known?.getAttribute('numFmtId') ?? String(Math.max(163, ...ids) + 1);
      if (!known) add(list, make('numFmt', { numFmtId: id, formatCode: format.numberFormat }));
      xf.setAttribute('numFmtId', id);
      xf.setAttribute('applyNumberFormat', '1');
    }
    if (format.align || format.wrap !== undefined) {
      let alignment = child(xf, 'alignment');
      if (!alignment) {
        alignment = make('alignment', {});
        xf.insertBefore(alignment, xf.firstChild);
      }
      if (format.align) alignment.setAttribute('horizontal', format.align);
      if (format.wrap !== undefined) alignment.setAttribute('wrapText', format.wrap ? '1' : '0');
      xf.setAttribute('applyAlignment', '1');
    }
    return add(formats, xf);
  }

  private column(sheet: SheetInfo, col: number): Element | undefined {
    const cols = child(this.document(sheet.path).documentElement!, 'cols');
    return (
      cols &&
      children(cols).find((c) => Number(c.getAttribute('min')) <= col && Number(c.getAttribute('max')) >= col)
    );
  }

  hasColumnWidth(sheet: SheetInfo, col: number): boolean {
    return this.column(sheet, col)?.hasAttribute('width') ?? false;
  }

  setColumnWidth(sheet: SheetInfo, col: number, width: number): void {
    const document = this.edit(sheet.path);
    const root = document.documentElement!;
    let cols = child(root, 'cols');
    if (!cols) {
      cols = document.createElementNS(MAIN, 'cols');
      root.insertBefore(cols, child(root, 'sheetData')!);
    }
    const existing = this.column(sheet, col);
    const entry = existing ? (existing.cloneNode(true) as Element) : document.createElementNS(MAIN, 'col');
    if (existing) {
      // One entry can cover many columns. Split it so the neighbours keep their width.
      const min = Number(existing.getAttribute('min'));
      const max = Number(existing.getAttribute('max'));
      for (const [from, to] of [
        [min, col - 1],
        [col + 1, max],
      ] as const) {
        if (from > to) continue;
        const part = existing.cloneNode(true) as Element;
        part.setAttribute('min', String(from));
        part.setAttribute('max', String(to));
        cols.insertBefore(part, existing);
      }
      cols.removeChild(existing);
    }
    entry.setAttribute('min', String(col));
    entry.setAttribute('max', String(col));
    entry.setAttribute('width', String(width));
    entry.setAttribute('customWidth', '1');
    const following = children(cols).find((c) => Number(c.getAttribute('min')) > col);
    cols.insertBefore(entry, following ?? null);
  }

  merges(sheet: SheetInfo): string[] {
    const list = child(this.document(sheet.path).documentElement!, 'mergeCells');
    return list ? children(list).map((merge) => merge.getAttribute('ref') ?? '') : [];
  }

  columnWidths(sheet: SheetInfo, count: number): number[] {
    const format = child(this.document(sheet.path).documentElement!, 'sheetFormatPr');
    const standard = Number(format?.getAttribute('defaultColWidth')) || 10;
    return Array.from({ length: count }, (_, index) => {
      const column = this.column(sheet, index + 1);
      if (column?.getAttribute('hidden') === '1') return 0;
      return Number(column?.getAttribute('width')) || standard;
    });
  }

  /** Makes Excel recalculate everything the next time it opens the file. */
  private requestRecalculation(): void {
    const document = this.edit(this.workbookPath);
    const root = document.documentElement!;
    let calculation = child(root, 'calcPr');
    if (!calculation) {
      calculation = document.createElementNS(MAIN, 'calcPr');
      const before = ['definedNames', 'externalReferences', 'functionGroups', 'sheets']
        .map((name) => child(root, name))
        .find(Boolean);
      root.insertBefore(calculation, before!.nextSibling);
    }
    calculation.setAttribute('fullCalcOnLoad', '1');
  }

  /**
   * A reduced copy with only the parts that calculation and display need. The calculation engine refuses
   * some ordinary workbooks, for example because of comments, pictures or the way their parts are named.
   */
  calculationCopy(): Uint8Array {
    const serializer = new XMLSerializer();
    const keep = (root: Element, names: string[]) =>
      children(root)
        .filter((element) => names.includes(element.localName!))
        .map((element) => serializer.serializeToString(element))
        .join('');
    const parts: Record<string, Uint8Array> = {};
    const add = (path: string, xml: string) => {
      parts[path] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}`);
    };
    const relation = (id: string, type: string, target: string) =>
      `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`;
    const relations = (entries: string[]) =>
      `<Relationships xmlns="${PACKAGE_REL}">${entries.join('')}</Relationships>`;

    const workbook = this.document(this.workbookPath).documentElement!;
    const workbookRelations: string[] = [];
    const sheets: string[] = [];
    let tableCount = 0;
    this.sheets().forEach((sheet, index) => {
      const number = index + 1;
      const name = serializer
        .serializeToString(workbook.ownerDocument!.createTextNode(sheet.name))
        .replace(/"/g, '&quot;');
      sheets.push(`<sheet name="${name}" sheetId="${number}" r:id="rId${number}"/>`);
      workbookRelations.push(relation(`rId${number}`, 'worksheet', `worksheets/sheet${number}.xml`));
      const root = this.document(sheet.path).documentElement!;
      const body = keep(root, ['sheetFormatPr', 'cols', 'sheetData', 'mergeCells']);
      add(
        `xl/worksheets/sheet${number}.xml`,
        `<worksheet xmlns="${MAIN}" xmlns:r="${REL}">${body}</worksheet>`,
      );
      const tables = this.relations(sheet.path).filter((r) => r.type.endsWith('/table'));
      if (tables.length === 0) return;
      add(
        `xl/worksheets/_rels/sheet${number}.xml.rels`,
        relations(
          tables.map((table) => {
            tableCount += 1;
            add(
              `xl/tables/table${tableCount}.xml`,
              serializer.serializeToString(this.document(table.path).documentElement!),
            );
            return relation(`rId${tableCount}`, 'table', `../tables/table${tableCount}.xml`);
          }),
        ),
      );
    });
    for (const [type, target] of [
      ['styles', 'styles.xml'],
      ['sharedStrings', 'sharedStrings.xml'],
      ['theme', 'theme/theme1.xml'],
    ] as const) {
      const path = this.relations(this.workbookPath).find((r) => r.type.endsWith(`/${type}`))?.path;
      if (!path || !this.parts[path]) continue;
      add(`xl/${target}`, serializer.serializeToString(this.document(path).documentElement!));
      workbookRelations.push(relation(`rId_${type}`, type, target));
    }
    const names = keep(workbook, ['workbookPr', 'definedNames']).split('<definedNames');
    add(
      'xl/workbook.xml',
      `<workbook xmlns="${MAIN}" xmlns:r="${REL}">${names[0]}<sheets>${sheets.join('')}</sheets>` +
        `${names[1] ? `<definedNames${names[1]}` : ''}</workbook>`,
    );
    add('xl/_rels/workbook.xml.rels', relations(workbookRelations));
    add('_rels/.rels', relations([relation('rId1', 'officeDocument', 'xl/workbook.xml')]));
    add(
      '[Content_Types].xml',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/></Types>',
    );
    return zipSync(parts, { level: 0 });
  }

  toBytes(): Uint8Array {
    if (this.changed.size > 0) this.requestRecalculation();
    for (const path of this.changed) {
      const root = this.document(path).documentElement!;
      const dimension = path.includes('worksheets/') && child(root, 'dimension');
      if (dimension) root.removeChild(dimension); // Optional, and Excel writes it again when it saves.
      let xml = new XMLSerializer().serializeToString(this.document(path));
      if (!xml.startsWith('<?xml')) xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}`;
      this.parts[path] = strToU8(xml);
    }
    this.changed.clear();
    // Excel expects the content types first.
    const { '[Content_Types].xml': types, ...rest } = this.parts;
    return zipSync({ '[Content_Types].xml': types!, ...rest }, { level: 6 });
  }
}

function richText(element: Element): string {
  return children(element)
    .map((node) =>
      node.localName === 't' ? text(node) : node.localName === 'r' ? text(child(node, 't')) : '',
    )
    .join('');
}
