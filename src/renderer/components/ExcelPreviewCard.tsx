import { ExternalLink, FileSpreadsheet } from "lucide-react";
import { useState } from "react";
import type { ExcelPreview } from "../../shared/types.js";

interface ExcelPreviewCardProps {
  preview: ExcelPreview;
}

export function ExcelPreviewCard({ preview }: ExcelPreviewCardProps) {
  const [sheetIndex, setSheetIndex] = useState(0);
  const sheet = preview.sheets[sheetIndex] ?? preview.sheets[0];
  if (!sheet) return null;

  const headerRow = sheet.rows[0] ?? [];
  const bodyRows = sheet.rows.slice(1);

  return (
    <div className="excel-preview">
      <div className="excel-preview__header">
        <span className="excel-preview__title">
          <FileSpreadsheet size={15} aria-hidden="true" />
          <span>{preview.fileName}</span>
        </span>
        <button
          type="button"
          className="excel-preview__open-btn"
          onClick={() => void window.opi.openPath(preview.filePath)}
        >
          <ExternalLink size={13} aria-hidden="true" />
          <span>In Excel öffnen</span>
        </button>
      </div>

      {preview.sheets.length > 1 && (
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

      {sheet.rows.length > 0 ? (
        <div className="excel-preview__table-wrap">
          <table className="excel-preview__table">
            <thead>
              <tr>
                {headerRow.map((cell, ci) => (
                  <th key={ci}>{cell}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="excel-preview__footer">Dieses Tabellenblatt ist leer.</div>
      )}

      {(sheet.totalRows > sheet.rows.length || sheet.totalCols > headerRow.length) && (
        <div className="excel-preview__footer">
          Vorschau zeigt {sheet.rows.length} von {sheet.totalRows} Zeilen · vollständige Tabelle über „In Excel öffnen“.
        </div>
      )}
    </div>
  );
}
