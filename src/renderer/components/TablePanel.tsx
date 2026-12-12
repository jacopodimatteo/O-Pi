import { ExternalLink, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useState, type PointerEvent } from 'react';
import type { Result } from '../../shared/app';
import { cellName, parseRange } from '../../shared/refs';
import type { TableView } from '../../shared/tables';
import { Grid } from './Grid';

const ZOOM_STEPS = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];

interface Props {
  table: TableView;
  onSelect: (range: string | null) => void;
  onRun: (action: Promise<Result>) => void;
}

/** The workbook beside the chat, shown once and in full. */
export function TablePanel({ table, onSelect, onRun }: Props) {
  const [zoom, setZoom] = useStored('table-zoom', 2, 0, ZOOM_STEPS.length - 1);
  const [width, setWidth] = useStored('table-width', 50, 25, 75);
  const [selection, setSelection] = useState<string | null>(null);
  const { sheet } = table;

  const select = (range: string | null) => {
    setSelection(range);
    onSelect(range);
  };
  const first = selection ? parseRange(selection) : null;
  const cell = first
    ? sheet.cells.find((other) => other.row === first.top && other.col === first.left)
    : undefined;

  const resize = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const area = event.currentTarget.parentElement!.parentElement!.getBoundingClientRect();
    const handle = event.currentTarget;
    const move = ({ clientX }: globalThis.PointerEvent) =>
      setWidth(((area.right - clientX) / area.width) * 100);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', () => handle.removeEventListener('pointermove', move), {
      once: true,
    });
  };

  return (
    <section className="table-panel" style={{ width: `${width}%` }} aria-label={`Tabelle ${table.fileName}`}>
      <div className="resizer" onPointerDown={resize} />
      <header className="table-header">
        <h2 title={table.path}>{table.fileName}</h2>
        <button
          className="icon-button"
          onClick={() => onRun(window.oPi.closeTable())}
          aria-label="Tabelle schließen"
        >
          <X />
        </button>
        <div className="table-tools">
          <button className="button primary" onClick={() => onRun(window.oPi.openInExcel())}>
            <ExternalLink /> In Excel öffnen
          </button>
          <button className="button" disabled={!table.canUndo} onClick={() => onRun(window.oPi.undoTable())}>
            <Undo2 /> Rückgängig
          </button>
          <span className="table-zoom">
            <button
              className="icon-button"
              disabled={zoom === 0}
              onClick={() => setZoom(zoom - 1)}
              aria-label="Tabelle verkleinern"
            >
              <ZoomOut />
            </button>
            <button
              className="icon-button"
              disabled={zoom === ZOOM_STEPS.length - 1}
              onClick={() => setZoom(zoom + 1)}
              aria-label="Tabelle vergrößern"
            >
              <ZoomIn />
            </button>
          </span>
        </div>
      </header>
      <div className="formula-bar" aria-live="polite">
        <strong>{first ? cellName({ row: first.top, col: first.left }) : ''}</strong>
        <span>{cell?.source ?? ''}</span>
      </div>
      <Grid
        key={sheet.name}
        sheet={sheet}
        zoom={ZOOM_STEPS[zoom]!}
        highlight={table.highlight}
        selection={selection}
        onSelect={select}
        onType={(name, text) => onRun(window.oPi.typeCell(sheet.name, name, text))}
      />
      {sheet.isCut && (
        <p className="table-note">Diese Tabelle ist sehr groß. Hier sehen Sie nur den ersten Teil.</p>
      )}
      {table.sheetNames.length > 1 && (
        <nav className="sheet-tabs" aria-label="Blätter">
          {table.sheetNames.map((name) => (
            <button
              key={name}
              aria-current={name === sheet.name || undefined}
              onClick={() => {
                select(null);
                onRun(window.oPi.showSheet(name));
              }}
            >
              {name}
            </button>
          ))}
        </nav>
      )}
    </section>
  );
}

/** A number that O-Pi remembers on this computer. */
function useStored(name: string, initial: number, min: number, max: number) {
  const [value, setValue] = useState(() => {
    const stored = Number(localStorage.getItem(name) ?? initial);
    return stored >= min && stored <= max ? stored : initial;
  });
  const store = (next: number) => {
    const limited = Math.min(max, Math.max(min, next));
    localStorage.setItem(name, String(limited));
    setValue(limited);
  };
  return [value, store] as const;
}
