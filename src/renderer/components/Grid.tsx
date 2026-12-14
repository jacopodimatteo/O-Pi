import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { cellName, columnName, parseRange, rangeName, type CellRef, type RangeRef } from '../../shared/refs';
import type { CellView, SheetView } from '../../shared/tables';

const SPARE_ROWS = 20;
const SPARE_COLUMNS = 3;
const MIN_COLUMNS = 8;
const MAX_WIDTH = 44;

interface Props {
  sheet: SheetView;
  zoom: number;
  highlight: string | null;
  selection: string | null;
  onSelect: (range: string | null) => void;
  onType?: (cell: string, text: string) => void;
}

interface Editing {
  ref: CellRef;
  text: string;
}

/** Shows a sheet like Excel does. Only the visible rows exist in the page, so large sheets scroll smoothly. */
export function Grid({ sheet, zoom, highlight, selection, onSelect, onType }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ top: 0, left: 0, width: 800, height: 600 });
  const [editing, setEditing] = useState<Editing | null>(null);
  const isCommitted = useRef(false);
  const anchor = useRef<CellRef | null>(null);

  const fontSize = 17 * zoom;
  const rowHeight = Math.round(fontSize * 1.75);
  const headWidth = Math.round(fontSize * 3.2);
  const rowCount = sheet.rowCount + SPARE_ROWS;
  const columnCount = Math.max(sheet.columnCount + SPARE_COLUMNS, MIN_COLUMNS);

  const rows = useMemo(() => {
    const byRow = new Map<number, CellView[]>();
    for (const cell of sheet.cells) {
      const row = byRow.get(cell.row);
      if (row) row.push(cell);
      else byRow.set(cell.row, [cell]);
    }
    return byRow;
  }, [sheet]);

  /** Left edge of every column, plus the right edge of the last one. */
  const edges = useMemo(() => {
    const needed: number[] = [];
    for (const { col, shown, kind } of sheet.cells) {
      // Numbers must fit. Long text may run into the empty cells beside it.
      const length = kind === 'text' ? Math.min(shown.length, 24) : shown.length;
      needed[col] = Math.max(needed[col] ?? 0, length + 2);
    }
    const result = [0];
    for (let col = 1; col <= columnCount; col += 1) {
      const own = sheet.columnWidths[col - 1];
      const characters = own === 0 ? 0 : Math.min(MAX_WIDTH, Math.max(own ?? 9, needed[col] ?? 0, 7));
      result.push(result[col - 1]! + Math.round(characters * fontSize * 0.58));
    }
    return result;
  }, [sheet, columnCount, fontSize]);

  const boxOf = (range: RangeRef) => {
    const right = Math.min(range.right, columnCount);
    const bottom = Math.min(range.bottom, rowCount);
    const left = edges[range.left - 1] ?? 0;
    return {
      left: headWidth + left,
      top: range.top * rowHeight,
      width: (edges[right] ?? left) - left,
      height: (bottom - range.top + 1) * rowHeight,
    };
  };

  useLayoutEffect(() => {
    const element = scroller.current!;
    const measure = () =>
      setViewport({
        top: element.scrollTop,
        left: element.scrollLeft,
        width: element.clientWidth,
        height: element.clientHeight,
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', measure);
    };
  }, []);

  const reveal = (range: RangeRef, smooth: boolean) => {
    const element = scroller.current!;
    const box = boxOf(range);
    const bottom = Math.min(box.top + box.height, box.top + element.clientHeight - 2 * rowHeight);
    const right = Math.min(box.left + box.width, box.left + element.clientWidth - headWidth);
    const top =
      box.top - rowHeight < element.scrollTop
        ? box.top - rowHeight
        : Math.max(element.scrollTop, bottom - element.clientHeight + (smooth ? rowHeight : 0));
    const left =
      box.left - headWidth < element.scrollLeft
        ? box.left - headWidth
        : Math.max(element.scrollLeft, right - element.clientWidth);
    element.scrollTo({ top, left, behavior: smooth ? 'smooth' : 'instant' });
  };

  useEffect(() => {
    if (highlight) reveal(parseRange(highlight), true);
    // Only a new highlight moves the sheet, not a change of zoom or content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlight]);

  const refAt = (event: PointerEvent): CellRef => {
    const box = scroller.current!.getBoundingClientRect();
    const x = event.clientX - box.left + scroller.current!.scrollLeft - headWidth;
    const y = event.clientY - box.top + scroller.current!.scrollTop - rowHeight;
    const col = edges.findIndex((edge, index) => index > 0 && x < edge);
    return {
      row: Math.min(rowCount, Math.max(1, Math.floor(y / rowHeight) + 1)),
      col: col === -1 ? columnCount : col,
    };
  };

  const selectTo = (from: CellRef, to: CellRef) =>
    onSelect(
      rangeName({
        top: Math.min(from.row, to.row),
        left: Math.min(from.col, to.col),
        bottom: Math.max(from.row, to.row),
        right: Math.max(from.col, to.col),
      }),
    );

  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('input')) return;
    const box = scroller.current!.getBoundingClientRect();
    if (event.clientX - box.left > scroller.current!.clientWidth) return; // The scroll bar.
    if (event.clientY - box.top > scroller.current!.clientHeight) return;
    const ref = refAt(event);
    const isRowHead = event.clientX - box.left < headWidth;
    const isColumnHead = event.clientY - box.top < rowHeight;
    const lastRow = Math.max(1, sheet.rowCount);
    const lastColumn = Math.max(1, sheet.columnCount);
    if (isRowHead && isColumnHead) selectTo({ row: 1, col: 1 }, { row: lastRow, col: lastColumn });
    else if (isRowHead) selectTo({ row: ref.row, col: 1 }, { row: ref.row, col: lastColumn });
    else if (isColumnHead) selectTo({ row: 1, col: ref.col }, { row: lastRow, col: ref.col });
    else {
      const from = event.shiftKey && anchor.current ? anchor.current : ref;
      anchor.current = from;
      selectTo(from, ref);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };
  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId) && anchor.current)
      selectTo(anchor.current, refAt(event));
  };

  const edit = (ref: CellRef, text?: string) => {
    if (!onType) return;
    const cell = rows.get(ref.row)?.find((other) => other.col === ref.col);
    isCommitted.current = false;
    setEditing({ ref, text: text ?? cell?.source ?? '' });
  };
  const commit = (move: boolean) => {
    if (!editing || isCommitted.current) return;
    isCommitted.current = true; // Removing the field also takes the focus away, which would commit again.
    const { ref, text } = editing;
    const before = rows.get(ref.row)?.find((other) => other.col === ref.col)?.source ?? '';
    setEditing(null);
    if (text !== before) onType?.(cellName(ref), text);
    if (move) goTo({ row: Math.min(rowCount, ref.row + 1), col: ref.col });
    scroller.current?.focus();
  };
  const goTo = (ref: CellRef) => {
    anchor.current = ref;
    selectTo(ref, ref);
    reveal({ top: ref.row, bottom: ref.row, left: ref.col, right: ref.col }, false);
  };

  const keyDown = (event: KeyboardEvent) => {
    if (editing || !selection) return;
    const range = parseRange(selection);
    const ref = { row: range.top, col: range.left };
    const steps: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      Enter: [1, 0],
      Tab: [0, 1],
    };
    const step = steps[event.key];
    if (step) {
      goTo({
        row: Math.min(rowCount, Math.max(1, ref.row + step[0])),
        col: Math.min(columnCount, Math.max(1, ref.col + step[1])),
      });
    } else if (event.key === 'Escape') onSelect(null);
    else if (event.key === 'F2') edit(ref);
    else if (event.key === 'Delete' || event.key === 'Backspace') onType?.(cellName(ref), '');
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) edit(ref, event.key);
    else return;
    event.preventDefault();
  };

  const firstRow = Math.max(1, Math.floor(viewport.top / rowHeight) - 3);
  const lastRow = Math.min(rowCount, Math.ceil((viewport.top + viewport.height) / rowHeight) + 3);
  const visibleRows = Array.from({ length: Math.max(0, lastRow - firstRow + 1) }, (_, i) => firstRow + i);
  const columns = Array.from({ length: columnCount }, (_, i) => i + 1).filter((col) => {
    const left = edges[col - 1]!;
    const right = edges[col]!;
    return right > left && right >= viewport.left - 400 && left <= viewport.left + viewport.width;
  });
  const merges = useMemo(() => sheet.merges.filter(Boolean).map(parseRange), [sheet]);
  const selected = selection ? parseRange(selection) : null;

  const renderCell = (cell: CellView, range: RangeRef, next?: CellView) => {
    const box = boxOf(range);
    const runsOver = cell.kind === 'text' && !cell.align && next?.col !== range.right + 1;
    return (
      <div
        key={`${cell.row}-${cell.col}`}
        className="cell"
        data-kind={cell.kind}
        data-cell={cellName(cell)}
        style={{
          ...box,
          ...(cell.bold && { fontWeight: 700 }),
          ...(cell.italic && { fontStyle: 'italic' }),
          ...(cell.textColor && { color: cell.textColor }),
          ...(cell.fillColor && { background: cell.fillColor }),
          ...(cell.align && {
            justifyContent: { left: 'start', center: 'center', right: 'end' }[cell.align],
          }),
          ...(runsOver && { overflow: 'visible' }),
        }}
      >
        <span>{cell.shown}</span>
      </div>
    );
  };

  return (
    <div
      ref={scroller}
      className="grid"
      tabIndex={0}
      role="grid"
      aria-label={sheet.name}
      aria-rowcount={sheet.rowCount}
      aria-colcount={sheet.columnCount}
      style={{ fontSize }}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onDoubleClick={(event) => {
        if (selected && !(event.target as HTMLElement).closest('input'))
          edit({ row: selected.top, col: selected.left });
      }}
      onKeyDown={keyDown}
    >
      <div
        className="grid-content"
        style={{ width: headWidth + edges.at(-1)!, height: (rowCount + 1) * rowHeight }}
      >
        <div className="column-heads" style={{ height: rowHeight }}>
          {columns.map((col) => (
            <div
              key={col}
              data-selected={(selected && col >= selected.left && col <= selected.right) || undefined}
              style={{
                left: headWidth + edges[col - 1]!,
                width: edges[col]! - edges[col - 1]!,
                height: rowHeight,
              }}
            >
              {columnName(col)}
            </div>
          ))}
        </div>
        <div className="row-heads" style={{ width: headWidth, marginTop: -rowHeight }}>
          {visibleRows.map((row) => (
            <div
              key={row}
              data-selected={(selected && row >= selected.top && row <= selected.bottom) || undefined}
              style={{ top: row * rowHeight, width: headWidth, height: rowHeight }}
            >
              {row}
            </div>
          ))}
        </div>
        <div className="grid-lines">
          {visibleRows.map((row) => (
            <div key={row} style={{ left: headWidth, right: 0, top: row * rowHeight, height: rowHeight }} />
          ))}
          {columns.map((col) => (
            <div
              key={col}
              className="column-line"
              style={{
                left: headWidth + edges[col - 1]!,
                width: edges[col]! - edges[col - 1]!,
                top: 0,
                bottom: 0,
              }}
            />
          ))}
        </div>
        {visibleRows.map((row) =>
          rows.get(row)?.map((cell, index, all) => {
            if (merges.some((merge) => covers(merge, cell))) return null;
            const area = { top: row, bottom: row, left: cell.col, right: cell.col };
            return edges[cell.col] === edges[cell.col - 1] ? null : renderCell(cell, area, all[index + 1]);
          }),
        )}
        {merges.map((merge) => {
          const cell = rows.get(merge.top)?.find((other) => other.col === merge.left);
          return cell && merge.bottom >= firstRow && merge.top <= lastRow ? renderCell(cell, merge) : null;
        })}
        {highlight && (
          <div className="highlight" data-range={highlight} style={boxOf(parseRange(highlight))} />
        )}
        {selected && <div className="selection" style={boxOf(selected)} />}
        {editing && (
          <input
            className="cell-input"
            autoFocus
            value={editing.text}
            aria-label={`Zelle ${cellName(editing.ref)}`}
            style={boxOf({
              top: editing.ref.row,
              bottom: editing.ref.row,
              left: editing.ref.col,
              right: editing.ref.col,
            })}
            onChange={(event) => setEditing({ ...editing, text: event.target.value })}
            onBlur={() => commit(false)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Enter') commit(true);
              if (event.key === 'Escape') {
                isCommitted.current = true;
                setEditing(null);
                scroller.current?.focus();
              }
            }}
          />
        )}
      </div>
    </div>
  );
}

function covers(merge: RangeRef, { row, col }: CellRef): boolean {
  return row >= merge.top && row <= merge.bottom && col >= merge.left && col <= merge.right;
}
