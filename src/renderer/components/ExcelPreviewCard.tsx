import { ExternalLink, FileSpreadsheet } from "lucide-react";
import { useState } from "react";
import type { ExcelPreview } from "../../shared/types.js";

export interface ExcelPreviewCardProps {
  preview: ExcelPreview;
  initialMode?: "values" | "formulas";
  sheetName?: string;
  fromRow?: number;
  toRow?: number;
  title?: string;
}

function colLetter(index: number): string {
  let n = index;
  let label = "";
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export function ExcelPreviewCard({
  preview,
  initialMode = "values",
  sheetName,
  fromRow,
  toRow,
  title,
}: ExcelPreviewCardProps) {
  const initialSheetIdx = sheetName
    ? Math.max(
        0,
        preview.sheets.findIndex((s) => s.name.toLowerCase() === sheetName.toLowerCase())
      )
    : 0;
  const [sheetIndex, setSheetIndex] = useState(initialSheetIdx);
  const [mode, setMode] = useState<"values" | "formulas">(initialMode);

  const sheet = preview.sheets[sheetIndex] ?? preview.sheets[0];
  if (!sheet) return null;

  const hasFormulas = sheet.rows.some((row) => row.some((cell) => Boolean(cell.formula)));

  const startIdx = fromRow && fromRow > 0 ? fromRow - 1 : 0;
  const endIdx = toRow && toRow >= startIdx + 1 ? toRow : sheet.rows.length;
  const slicedRows = sheet.rows.slice(startIdx, endIdx);
  const colCount = Math.max(1, ...slicedRows.map((r) => r.length));

  const renderCell = (cell: { value: string; formula?: string }) => {
    if (mode === "formulas" && cell.formula) {
      return cell.formula;
    }
    return cell.value;
  };

  return (
    <div className="excel-preview">
      <div className="excel-preview__header">
        <span className="excel-preview__title">
          <FileSpreadsheet size={15} aria-hidden="true" />
          <span>{title ? `${title} · ${preview.fileName}` : preview.fileName}</span>
        </span>
        <div className="excel-preview__header-actions">
          {hasFormulas && (
            <div className="excel-preview__mode-group" role="group" aria-label="Anzeigemodus">
              <button
                type="button"
                className={`excel-preview__mode-btn ${mode === "values" ? "is-active" : ""}`}
                onClick={() => setMode("values")}
              >
                Werte
              </button>
              <button
                type="button"
                className={`excel-preview__mode-btn ${mode === "formulas" ? "is-active" : ""}`}
                onClick={() => setMode("formulas")}
              >
                Formeln
              </button>
            </div>
          )}
          <button
            type="button"
            className="excel-preview__open-btn"
            onClick={() => void window.opi.openPath(preview.filePath)}
          >
            <ExternalLink size={13} aria-hidden="true" />
            <span>In Excel öffnen</span>
          </button>
        </div>
      </div>

      {!sheetName && preview.sheets.length > 1 && (
        <div className="excel-preview__sheets" role="tablist">
          {preview.sheets.map((s, idx) => (
            <button
              key={s.name}
              type="button"
              role="tab"
              aria-selected={idx === sheetIndex}
              className={`excel-preview__sheet-tab ${idx === sheetIndex ? "is-active" : ""}`}
              onClick={() => setSheetIndex(idx)}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {slicedRows.length > 0 ? (
        <div className="excel-preview__table-wrap">
          <table className="excel-preview__table">
            <thead>
              <tr className="excel-preview__col-letters">
                <th className="excel-preview__row-num" aria-hidden="true" />
                {Array.from({ length: colCount }, (_, ci) => (
                  <th key={ci}>{colLetter(ci)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slicedRows.map((row, ri) => {
                const actualRowNum = startIdx + ri + 1;
                const isFirstSheetRow = actualRowNum === 1;
                return (
                  <tr key={ri} className={isFirstSheetRow ? "is-sheet-header" : ""}>
                    <td className="excel-preview__row-num">{actualRowNum}</td>
                    {Array.from({ length: colCount }, (_, ci) => {
                      const cell = row[ci] ?? { value: "" };
                      const text = renderCell(cell);
                      const isFormula = mode === "formulas" && Boolean(cell.formula);
                      const isNumeric = !isFormula && text !== "" && !Number.isNaN(Number(text));
                      return (
                        <td
                          key={ci}
                          className={`${isFormula ? "is-formula" : ""} ${
                            isNumeric ? "is-numeric" : ""
                          }`}
                        >
                          {text}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="excel-preview__footer">Keine Daten in diesem Bereich.</div>
      )}

      {(sheet.totalRows > sheet.rows.length || fromRow || toRow) && (
        <div className="excel-preview__footer">
          {fromRow || toRow
            ? `Ausschnitt: Zeilen ${startIdx + 1}–${Math.min(endIdx, sheet.rows.length)} von ${sheet.totalRows}`
            : `Vorschau zeigt ${sheet.rows.length} von ${sheet.totalRows} Zeilen · vollständige Tabelle über „In Excel öffnen“.`}
        </div>
      )}
    </div>
  );
}
