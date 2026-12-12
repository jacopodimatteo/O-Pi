/** What the spreadsheet panel shows. Rows and columns start at 1. */

export type CellKind = 'number' | 'text' | 'boolean' | 'error';

export interface CellView {
  row: number;
  col: number;
  /** The calculated value, formatted the way a German Excel shows it. */
  shown: string;
  kind: CellKind;
  /** What Excel shows in its formula bar, with German function names. */
  source: string;
  isFormula: boolean;
  bold?: boolean;
  italic?: boolean;
  textColor?: string;
  fillColor?: string;
  align?: 'left' | 'center' | 'right';
}

export interface SheetView {
  name: string;
  rowCount: number;
  columnCount: number;
  /** In characters, as Excel measures them. 0 means hidden. */
  columnWidths: number[];
  merges: string[];
  cells: CellView[];
  /** True when the sheet is larger than the part that is sent to the window. */
  isCut: boolean;
}

export interface TableView {
  path: string;
  fileName: string;
  sheets: SheetView[];
  activeSheet: string;
  highlight: string | null;
  canUndo: boolean;
}

export interface TableSelection {
  sheet: string;
  range: string;
}
