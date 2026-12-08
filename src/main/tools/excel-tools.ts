import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { defineTool } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import ExcelJS from "exceljs";
import { HyperFormula } from "hyperformula";
import type { ExcelCellPreview, ExcelPreview, ExcelSheetPreview } from "../../shared/types.js";

export interface InspectExcelOptions {
  sheetName?: string;
  maxRows?: number;
}

export interface ExcelEditOperation {
  type: "set_cell" | "set_formula" | "append_row" | "add_sheet" | "format_range" | "auto_fit";
  sheet?: string;
  cell?: string;
  value?: string | number | boolean | null;
  formula?: string;
  result?: string | number | boolean;
  row?: Array<string | number | boolean | null>;
  bold?: boolean;
  fillHex?: string;
  fontSize?: number;
  range?: string;
}

function resolveTargetPath(filePath: string, workspaceDir: string): string {
  return isAbsolute(filePath) ? filePath : resolve(workspaceDir, filePath);
}

function formatCellValue(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    if ("formula" in val) {
      const resultStr =
        "result" in val && val.result !== undefined ? ` = ${String(val.result)}` : "";
      return `=${val.formula}${resultStr}`;
    }
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join("");
    }
    if ("text" in val) {
      return String(val.text);
    }
    if (val instanceof Date) {
      return val.toISOString().split("T")[0] ?? val.toISOString();
    }
  }
  return String(val);
}

export async function inspectExcelWorkbook(
  filePath: string,
  workspaceDir: string,
  options: InspectExcelOptions = {}
): Promise<string> {
  const absPath = resolveTargetPath(filePath, workspaceDir);
  if (!existsSync(absPath)) {
    throw new Error(`Excel file not found: ${absPath}`);
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(absPath);

  const maxRows = Math.min(200, Math.max(5, options.maxRows ?? 40));
  const sheets = options.sheetName
    ? workbook.worksheets.filter((ws) => ws.name === options.sheetName)
    : workbook.worksheets;

  if (sheets.length === 0) {
    const available = workbook.worksheets.map((w) => w.name).join(", ");
    throw new Error(
      `Sheet "${options.sheetName}" not found. Available sheets: ${available || "(none)"}`
    );
  }

  const lines: string[] = [
    `Workbook: ${absPath}`,
    `Sheets (${workbook.worksheets.length}): ${workbook.worksheets.map((w) => w.name).join(", ")}`,
  ];

  for (const sheet of sheets) {
    lines.push(
      `\n--- Sheet: "${sheet.name}" (${sheet.rowCount} rows x ${sheet.columnCount} cols) ---`
    );
    const limit = Math.min(sheet.rowCount, maxRows);
    for (let r = 1; r <= limit; r++) {
      const row = sheet.getRow(r);
      const cells: string[] = [];
      for (let c = 1; c <= sheet.columnCount; c++) {
        const cell = row.getCell(c);
        const formatted = formatCellValue(cell);
        if (formatted !== "") {
          cells.push(`${cell.address}: ${formatted}`);
        }
      }
      if (cells.length > 0) {
        lines.push(`Row ${r}: ${cells.join(" | ")}`);
      }
    }
    if (sheet.rowCount > limit) {
      lines.push(`... (${sheet.rowCount - limit} more rows omitted)`);
    }
  }

  return lines.join("\n");
}

export function createWorkbookBackup(absPath: string): string | null {
  if (!existsSync(absPath)) return null;
  const dir = dirname(absPath);
  const backupDir = join(dir, ".opi-backups");
  if (!existsSync(backupDir)) {
    mkdirSync(backupDir, { recursive: true });
  }
  const ext = extname(absPath) || ".xlsx";
  const base = basename(absPath, ext);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = join(backupDir, `${base}.${stamp}${ext}`);
  copyFileSync(absPath, backupPath);
  return backupPath;
}

function getOrCreateSheet(workbook: ExcelJS.Workbook, name?: string): ExcelJS.Worksheet {
  if (name) {
    const existing = workbook.getWorksheet(name);
    if (existing) return existing;
    return workbook.addWorksheet(name);
  }
  return workbook.worksheets[0] ?? workbook.addWorksheet("Sheet1");
}

function autoFitSheetColumns(sheet: ExcelJS.Worksheet): void {
  sheet.columns.forEach((column) => {
    let maxLen = 10;
    column.eachCell?.({ includeEmpty: false }, (cell) => {
      const text = formatCellValue(cell);
      maxLen = Math.max(maxLen, Math.min(48, text.length + 3));
    });
    column.width = maxLen;
  });
}

export async function editExcelWorkbook(
  filePath: string,
  workspaceDir: string,
  operations: ExcelEditOperation[]
): Promise<{ path: string; backupPath: string | null; applied: number }> {
  const absPath = resolveTargetPath(filePath, workspaceDir);
  const dir = dirname(absPath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  const backupPath = createWorkbookBackup(absPath);
  const workbook = new ExcelJS.Workbook();
  if (existsSync(absPath)) {
    await workbook.xlsx.readFile(absPath);
  }

  let applied = 0;

  for (const op of operations) {
    if (op.type === "add_sheet") {
      getOrCreateSheet(workbook, op.sheet ?? `Sheet${workbook.worksheets.length + 1}`);
      applied++;
      continue;
    }

    const sheet = getOrCreateSheet(workbook, op.sheet);

    if (op.type === "set_cell" && op.cell) {
      const cell = sheet.getCell(op.cell);
      cell.value = op.value ?? null;
      if (op.bold !== undefined || op.fontSize !== undefined) {
        cell.font = {
          ...(cell.font ?? {}),
          ...(op.bold !== undefined ? { bold: op.bold } : {}),
          ...(op.fontSize !== undefined ? { size: op.fontSize } : {}),
        };
      }
      if (op.fillHex) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: op.fillHex.replace(/^#/, "").padStart(8, "FF") },
        };
      }
      applied++;
    } else if (op.type === "set_formula" && op.cell && op.formula) {
      const formulaText = op.formula.startsWith("=") ? op.formula.slice(1) : op.formula;
      const cell = sheet.getCell(op.cell);
      cell.value =
        op.result !== undefined
          ? { formula: formulaText, result: op.result }
          : { formula: formulaText };
      if (op.bold !== undefined) {
        cell.font = { ...(cell.font ?? {}), bold: op.bold };
      }
      applied++;
    } else if (op.type === "append_row" && Array.isArray(op.row)) {
      const added = sheet.addRow(op.row);
      if (op.bold !== undefined) {
        added.font = { ...(added.font ?? {}), bold: op.bold };
      }
      applied++;
    } else if (op.type === "format_range" && op.range) {
      const [startRef, endRef] = op.range.split(":");
      if (startRef && endRef) {
        const startCell = sheet.getCell(startRef);
        const endCell = sheet.getCell(endRef);
        const r1 = Number(startCell.row);
        const c1 = Number(startCell.col);
        const r2 = Number(endCell.row);
        const c2 = Number(endCell.col);
        for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
          for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
            const target = sheet.getRow(r).getCell(c);
            if (op.bold !== undefined || op.fontSize !== undefined) {
              target.font = {
                ...(target.font ?? {}),
                ...(op.bold !== undefined ? { bold: op.bold } : {}),
                ...(op.fontSize !== undefined ? { size: op.fontSize } : {}),
              };
            }
            if (op.fillHex) {
              target.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: op.fillHex.replace(/^#/, "").padStart(8, "FF") },
              };
            }
          }
        }
        applied++;
      }
    } else if (op.type === "auto_fit") {
      autoFitSheetColumns(sheet);
      applied++;
    }
  }

  // Evaluate formula cells before writing so Excel and previews have cached results
  const evaluated = evaluateWorkbookFormulas(workbook);
  for (const sheet of workbook.worksheets) {
    const sheetEval = evaluated.get(sheet.name);
    if (!sheetEval) continue;
    for (let r = 1; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      for (let c = 1; c <= sheet.columnCount; c++) {
        const cell = row.getCell(c);
        if (
          cell.value &&
          typeof cell.value === "object" &&
          "formula" in cell.value &&
          typeof cell.value.formula === "string"
        ) {
          const val = sheetEval.get(cell.address);
          if (
            val !== undefined &&
            val !== null &&
            (typeof val === "number" || typeof val === "string" || typeof val === "boolean")
          ) {
            cell.value = { formula: cell.value.formula, result: val };
          }
        }
      }
    }
  }

  await workbook.xlsx.writeFile(absPath);
  return { path: absPath, backupPath, applied };
}

function formatComputedValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return String(val);
    const rounded = Math.round(val * 1e10) / 1e10;
    return String(rounded);
  }
  if (typeof val === "boolean") return val ? "WAHR" : "FALSCH";
  if (typeof val === "object" && val !== null && "type" in val && "value" in val) {
    // HyperFormula DetailedCellError
    return String((val as { value?: unknown }).value ?? "#ERR!");
  }
  return String(val);
}

/**
 * Evaluates all formulas across all worksheets using HyperFormula so that
 * both Excel workbooks and in-app previews always show real computed values.
 */
function evaluateWorkbookFormulas(
  workbook: ExcelJS.Workbook
): Map<string, Map<string, unknown>> {
  const resultsBySheet = new Map<string, Map<string, unknown>>();
  if (workbook.worksheets.length === 0) return resultsBySheet;

  const sheetsInput: Record<string, (string | number | boolean | null)[][]> = {};

  for (const sheet of workbook.worksheets) {
    const rowsCount = Math.max(1, sheet.rowCount);
    const colsCount = Math.max(1, sheet.columnCount);
    const grid: (string | number | boolean | null)[][] = [];

    for (let r = 1; r <= rowsCount; r++) {
      const row = sheet.getRow(r);
      const rowArr: (string | number | boolean | null)[] = [];
      for (let c = 1; c <= colsCount; c++) {
        const val = row.getCell(c).value;
        if (val === null || val === undefined) {
          rowArr.push(null);
        } else if (typeof val === "object" && "formula" in val && typeof val.formula === "string") {
          rowArr.push(val.formula.startsWith("=") ? val.formula : `=${val.formula}`);
        } else if (typeof val === "number" || typeof val === "boolean" || typeof val === "string") {
          rowArr.push(val);
        } else if (val instanceof Date) {
          rowArr.push(val.toISOString().split("T")[0] ?? val.toISOString());
        } else if (typeof val === "object" && "richText" in val && Array.isArray(val.richText)) {
          rowArr.push(val.richText.map((rt) => rt.text).join(""));
        } else if (typeof val === "object" && "text" in val) {
          rowArr.push(String(val.text));
        } else {
          rowArr.push(String(val));
        }
      }
      grid.push(rowArr);
    }

    sheetsInput[sheet.name] = grid;
  }

  let hf: HyperFormula | null = null;
  try {
    hf = HyperFormula.buildFromSheets(sheetsInput, { licenseKey: "gpl-v3" });
    for (const sheet of workbook.worksheets) {
      const sheetId = hf.getSheetId(sheet.name);
      if (sheetId === undefined) continue;
      const cellMap = new Map<string, unknown>();
      const rowsCount = sheet.rowCount;
      const colsCount = sheet.columnCount;
      for (let r = 1; r <= rowsCount; r++) {
        const row = sheet.getRow(r);
        for (let c = 1; c <= colsCount; c++) {
          const cell = row.getCell(c);
          if (cell.value && typeof cell.value === "object" && "formula" in cell.value) {
            const evaluated = hf.getCellValue({ sheet: sheetId, row: r - 1, col: c - 1 });
            cellMap.set(cell.address, evaluated);
          }
        }
      }
      resultsBySheet.set(sheet.name, cellMap);
    }
  } catch {
    // If formula evaluation fails on an exotic function, fall back to cached values
  } finally {
    hf?.destroy();
  }

  return resultsBySheet;
}

function extractPreviewCell(
  cell: ExcelJS.Cell,
  evaluatedValue: unknown
): ExcelCellPreview {
  const val = cell.value;
  if (val === null || val === undefined) {
    return { value: "" };
  }
  if (typeof val === "object" && "formula" in val && typeof val.formula === "string") {
    const formulaText = val.formula.startsWith("=") ? val.formula : `=${val.formula}`;
    if (evaluatedValue !== undefined && evaluatedValue !== null) {
      return {
        value: formatComputedValue(evaluatedValue),
        formula: formulaText,
      };
    }
    const hasCached = "result" in val && val.result !== undefined && val.result !== null;
    return {
      value: hasCached ? formatComputedValue(val.result) : formulaText,
      formula: formulaText,
    };
  }
  return { value: formatCellValue(cell) };
}

export async function extractExcelPreview(
  filePath: string,
  workspaceDir: string,
  maxRows = 30,
  maxCols = 10
): Promise<ExcelPreview> {
  const absPath = resolveTargetPath(filePath, workspaceDir);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(absPath);

  const evaluated = evaluateWorkbookFormulas(workbook);

  const sheets: ExcelSheetPreview[] = workbook.worksheets.map((sheet) => {
    const totalRows = sheet.rowCount;
    const totalCols = sheet.columnCount;
    const rowLimit = Math.min(totalRows, maxRows);
    const colLimit = Math.max(1, Math.min(totalCols, maxCols));
    const sheetEval = evaluated.get(sheet.name);
    const rows: ExcelCellPreview[][] = [];

    for (let r = 1; r <= rowLimit; r++) {
      const row = sheet.getRow(r);
      const cells: ExcelCellPreview[] = [];
      for (let c = 1; c <= colLimit; c++) {
        const cell = row.getCell(c);
        cells.push(extractPreviewCell(cell, sheetEval?.get(cell.address)));
      }
      if (cells.some((v) => v.value !== "" || v.formula !== undefined)) {
        rows.push(cells);
      }
    }

    return {
      name: sheet.name,
      rows,
      totalRows,
      totalCols,
    };
  });

  return {
    filePath: absPath,
    fileName: basename(absPath),
    sheets,
  };
}

export function createOpiCustomTools(
  workspaceDir: string,
  openPathFn: (targetPath: string) => Promise<string>
) {
  const inspectExcelTool = defineTool({
    name: "inspect_excel",
    label: "Inspect Excel Workbook",
    description:
      "Read an Excel (.xlsx) workbook to inspect its sheets, headers, cell values, and formulas.",
    promptSnippet: "inspect_excel: Inspect sheets, cell values, and formulas in an .xlsx file",
    parameters: Type.Object({
      filePath: Type.String({ description: "Absolute or workspace-relative path to the .xlsx file" }),
      sheetName: Type.Optional(Type.String({ description: "Optional specific sheet name to inspect" })),
      maxRows: Type.Optional(Type.Number({ description: "Maximum rows per sheet to show (default 40)" })),
    }),
    async execute(_toolCallId, params) {
      const summary = await inspectExcelWorkbook(params.filePath, workspaceDir, {
        sheetName: params.sheetName,
        maxRows: params.maxRows,
      });
      const excelPreview = await extractExcelPreview(params.filePath, workspaceDir).catch(
        () => undefined
      );
      return {
        content: [{ type: "text", text: summary }],
        details: { excelPreview },
      };
    },
  });

  const editExcelTool = defineTool({
    name: "edit_excel",
    label: "Edit Excel Workbook",
    description:
      "Create or edit an Excel (.xlsx) workbook: set cell values, add Excel formulas, append rows, add sheets, format ranges, and auto-fit columns. Automatically saves a backup of any existing file before editing.",
    promptSnippet:
      "edit_excel: Create or modify .xlsx spreadsheets with values, formulas, formatting, and automatic backups",
    parameters: Type.Object({
      filePath: Type.String({ description: "Absolute or workspace-relative path to the .xlsx file" }),
      operations: Type.Array(
        Type.Object({
          type: Type.Union([
            Type.Literal("set_cell"),
            Type.Literal("set_formula"),
            Type.Literal("append_row"),
            Type.Literal("add_sheet"),
            Type.Literal("format_range"),
            Type.Literal("auto_fit"),
          ]),
          sheet: Type.Optional(Type.String({ description: "Target sheet name (defaults to first sheet)" })),
          cell: Type.Optional(Type.String({ description: "Cell address like A1, B4" })),
          value: Type.Optional(
            Type.Union([Type.String(), Type.Number(), Type.Boolean(), Type.Null()])
          ),
          formula: Type.Optional(Type.String({ description: "Excel formula, e.g. SUM(B2:B10)" })),
          result: Type.Optional(
            Type.Union([Type.String(), Type.Number(), Type.Boolean()])
          ),
          row: Type.Optional(
            Type.Array(Type.Union([Type.String(), Type.Number(), Type.Boolean(), Type.Null()]))
          ),
          range: Type.Optional(Type.String({ description: "Cell range like A1:D1 for format_range" })),
          bold: Type.Optional(Type.Boolean()),
          fillHex: Type.Optional(Type.String({ description: "Background fill hex color, e.g. #FFF2CC" })),
          fontSize: Type.Optional(Type.Number()),
        })
      ),
    }),
    async execute(_toolCallId, params) {
      const result = await editExcelWorkbook(params.filePath, workspaceDir, params.operations);
      const excelPreview = await extractExcelPreview(result.path, workspaceDir).catch(
        () => undefined
      );
      const backupNote = result.backupPath ? `\nBackup saved: ${result.backupPath}` : "";
      return {
        content: [
          {
            type: "text",
            text: `Updated ${result.path} (${result.applied} operations applied).${backupNote}`,
          },
        ],
        details: { ...result, excelPreview },
      };
    },
  });

  const openFileOnScreenTool = defineTool({
    name: "open_file_on_screen",
    label: "Open File on Screen",
    description:
      "Open a file (such as an updated Excel spreadsheet or PDF) in the user's default desktop application so they can see it immediately.",
    promptSnippet: "open_file_on_screen: Open a file in its native desktop app (e.g. Excel)",
    parameters: Type.Object({
      filePath: Type.String({ description: "Absolute or workspace-relative path to open" }),
    }),
    async execute(_toolCallId, params) {
      const absPath = resolveTargetPath(params.filePath, workspaceDir);
      const err = await openPathFn(absPath);
      if (err) {
        throw new Error(`Could not open ${absPath}: ${err}`);
      }
      return {
        content: [{ type: "text", text: `Opened ${absPath} on screen.` }],
        details: { path: absPath },
      };
    },
  });

  return [inspectExcelTool, editExcelTool, openFileOnScreenTool];
}
