import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  editExcelWorkbook,
  extractExcelPreview,
  inspectExcelWorkbook,
} from "../src/main/tools/excel-tools.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Excel tools", () => {
  it("creates, inspects, backs up, and updates an xlsx workbook with formulas", async () => {
    const dir = mkdtempSync(join(os.tmpdir(), "opi-excel-"));
    tempDirs.push(dir);

    const filePath = "research.xlsx";

    const createResult = await editExcelWorkbook(filePath, dir, [
      { type: "add_sheet", sheet: "Series" },
      { type: "append_row", sheet: "Series", row: ["n", "Value"], bold: true },
      { type: "append_row", sheet: "Series", row: [1, 1] },
      { type: "append_row", sheet: "Series", row: [2, 0.25] },
      { type: "set_cell", sheet: "Series", cell: "A4", value: "Total", bold: true },
      { type: "set_formula", sheet: "Series", cell: "B4", formula: "SUM(B2:B3)", result: 1.25, bold: true },
      { type: "auto_fit", sheet: "Series" },
    ]);

    expect(createResult.applied).toBe(7);
    expect(createResult.backupPath).toBeNull();
    expect(existsSync(join(dir, filePath))).toBe(true);

    const inspected = await inspectExcelWorkbook(filePath, dir);
    expect(inspected).toContain('Sheet: "Series"');
    expect(inspected).toContain("A1: n | B1: Value");
    expect(inspected).toContain("B4: =SUM(B2:B3)");

    // Second edit should create a backup in .opi-backups
    const editResult = await editExcelWorkbook(filePath, dir, [
      { type: "set_cell", sheet: "Series", cell: "B3", value: 0.5 },
    ]);
    expect(editResult.backupPath).not.toBeNull();
    const backups = readdirSync(join(dir, ".opi-backups"));
    expect(backups.length).toBe(1);

    const reInspected = await inspectExcelWorkbook(filePath, dir);
    expect(reInspected).toContain("B3: 0.5");

    const preview = await extractExcelPreview(filePath, dir);
    expect(preview.fileName).toBe("research.xlsx");
    expect(preview.sheets[0]?.name).toBe("Series");
    expect(preview.sheets[0]?.rows[0]).toEqual([
      { value: "n" },
      { value: "Value" },
    ]);
    expect(preview.sheets[0]?.rows[3]?.[1]).toEqual({
      value: "1.25",
      formula: "=SUM(B2:B3)",
    });
  });
});
