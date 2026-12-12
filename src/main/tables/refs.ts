/** Cell addresses ("B4", "A1:C9") and relative formula shifting. Rows and columns start at 1. */

export interface CellRef {
  row: number;
  col: number;
}

export interface RangeRef {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export const MAX_ROWS = 1_048_576;
export const MAX_COLS = 16_384;

export function columnName(col: number): string {
  let name = '';
  for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

export function columnNumber(name: string): number {
  let number = 0;
  for (const char of name.toUpperCase()) number = number * 26 + char.charCodeAt(0) - 64;
  return number;
}

export function cellName({ row, col }: CellRef): string {
  return `${columnName(col)}${row}`;
}

export function rangeName({ top, left, bottom, right }: RangeRef): string {
  const start = cellName({ row: top, col: left });
  const end = cellName({ row: bottom, col: right });
  return start === end ? start : `${start}:${end}`;
}

export function parseCell(text: string): CellRef {
  const match = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})$/.exec(text.trim());
  const ref = match && { row: Number(match[2]), col: columnNumber(match[1]!) };
  if (!ref || ref.row < 1 || ref.row > MAX_ROWS || ref.col > MAX_COLS) {
    throw new Error(`"${text}" is not a cell address such as B4.`);
  }
  return ref;
}

export function parseRange(text: string): RangeRef {
  const [first, last, extra] = text.split(':');
  if (!first || extra !== undefined) throw new Error(`"${text}" is not a range such as A1:C9.`);
  const a = parseCell(first);
  const b = last === undefined ? a : parseCell(last);
  return {
    top: Math.min(a.row, b.row),
    left: Math.min(a.col, b.col),
    bottom: Math.max(a.row, b.row),
    right: Math.max(a.col, b.col),
  };
}

// Strings, quoted sheet names and table columns are matched first so their contents are never shifted.
const FORMULA_TOKEN =
  /"(?:[^"]|"")*"|'(?:[^']|'')*'|\[[^\]]*\]|(?<![\w.$])(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?![\w.(![])|(?<![\w.$])(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![\w.(![])|(?<![\w.$])(\$?)(\d{1,7}):(\$?)(\d{1,7})(?![\w.(![])/g;

/** Moves the relative references of a formula, as Excel does when a formula is filled down. */
export function shiftFormula(formula: string, rows: number, cols: number): string {
  const row = (fixed: string, value: string) => {
    const next = Number(value) + (fixed ? 0 : rows);
    return next < 1 || next > MAX_ROWS ? null : `${fixed}${next}`;
  };
  const col = (fixed: string, value: string) => {
    const next = columnNumber(value) + (fixed ? 0 : cols);
    return next < 1 || next > MAX_COLS ? null : `${fixed}${fixed ? value : columnName(next)}`;
  };
  return formula.replace(FORMULA_TOKEN, (token, ...groups: (string | undefined)[]) => {
    const [c1, cn, r1, rn, ca, can, cb, cbn, ra, ran, rb, rbn] = groups;
    if (cn !== undefined) {
      if (columnNumber(cn) > MAX_COLS) return token;
      const parts = [col(c1!, cn), row(r1!, rn!)];
      return parts.includes(null) ? '#REF!' : parts.join('');
    }
    if (can !== undefined) {
      const parts = [col(ca!, can), col(cb!, cbn!)];
      return parts.includes(null) ? '#REF!' : parts.join(':');
    }
    if (ran !== undefined) {
      const parts = [row(ra!, ran), row(rb!, rbn!)];
      return parts.includes(null) ? '#REF!' : parts.join(':');
    }
    return token;
  });
}
