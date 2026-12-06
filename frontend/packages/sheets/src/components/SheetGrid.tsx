import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { cellKey, colIndexToLetter, normalizeSelection } from "../engine/address";
import { coerceNumeric, formatDisplayValue, isFormulaError } from "../engine/format";
import { evaluateConditionalStyle } from "../engine/sheetOps";
import type { ChartConfig, MergeRange, SelectionRange, SheetData } from "../types";
import { ChartOverlay } from "./ChartOverlay";

export const DEFAULT_COL_WIDTH = 104;
export const DEFAULT_ROW_HEIGHT = 26;
export const ROW_HEADER_WIDTH = 48;
export const COL_HEADER_HEIGHT = 26;

interface SheetGridProps {
  sheet: SheetData;
  selection: SelectionRange;
  editing: boolean;
  editDraft: string;
  zoom: number;
  onSelectRange: (sel: SelectionRange) => void;
  onStartEdit: (row: number, col: number, initialText?: string) => void;
  onChangeEditDraft: (value: string) => void;
  onCommitEdit: (moveDeltaRow?: number, moveDeltaCol?: number) => void;
  onCancelEdit: () => void;
  onResizeCol: (col: number, widthPx: number) => void;
  onResizeRow: (row: number, heightPx: number) => void;
  onAutoFill: (targetEndRow: number, targetEndCol: number) => void;
  onOpenFilter: (col: number, x: number, y: number) => void;
  onUpdateChart: (chart: ChartConfig) => void;
  onDeleteChart: (id: string) => void;
  onContextMenu: (x: number, y: number, row: number, col: number) => void;
}

export function SheetGrid({
  sheet,
  selection,
  editing,
  editDraft,
  zoom,
  onSelectRange,
  onStartEdit,
  onChangeEditDraft,
  onCommitEdit,
  onCancelEdit,
  onResizeCol,
  onResizeRow,
  onAutoFill,
  onOpenFilter,
  onUpdateChart,
  onDeleteChart,
  onContextMenu,
}: SheetGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorInputRef = useRef<HTMLInputElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(640);
  const [fillTarget, setFillTarget] = useState<{ row: number; col: number } | null>(null);

  const dragSelectRef = useRef<{ active: boolean; anchorRow: number; anchorCol: number }>({
    active: false,
    anchorRow: 0,
    anchorCol: 0,
  });
  const fillDragRef = useRef(false);

  const normSel = normalizeSelection(selection);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => setViewportHeight(el.clientHeight || 640);
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (editing) {
      editorInputRef.current?.focus();
    }
  }, [editing, selection.anchor.row, selection.anchor.col]);

  useEffect(() => {
    function handleMouseUp() {
      dragSelectRef.current.active = false;
      if (fillDragRef.current) {
        fillDragRef.current = false;
        if (fillTarget) {
          onAutoFill(fillTarget.row, fillTarget.col);
        }
        setFillTarget(null);
      }
    }
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
  }, [fillTarget, onAutoFill]);

  const colWidths = useMemo(() => {
    const list: number[] = [];
    for (let c = 0; c < sheet.colCount; c += 1) {
      list.push(sheet.colWidths[String(c)] ?? DEFAULT_COL_WIDTH);
    }
    return list;
  }, [sheet.colCount, sheet.colWidths]);

  const rowHeights = useMemo(() => {
    const list: number[] = [];
    for (let r = 0; r < sheet.rowCount; r += 1) {
      list.push(sheet.rowHeights[String(r)] ?? DEFAULT_ROW_HEIGHT);
    }
    return list;
  }, [sheet.rowCount, sheet.rowHeights]);

  const frozenColLefts = useMemo(() => {
    const offsets: number[] = [];
    let acc = ROW_HEADER_WIDTH;
    for (let c = 0; c < sheet.frozenCols; c += 1) {
      offsets.push(acc);
      acc += colWidths[c] ?? DEFAULT_COL_WIDTH;
    }
    return offsets;
  }, [sheet.frozenCols, colWidths]);

  const frozenRowTops = useMemo(() => {
    const offsets: number[] = [];
    let acc = COL_HEADER_HEIGHT;
    for (let r = 0; r < sheet.frozenRows; r += 1) {
      offsets.push(acc);
      acc += rowHeights[r] ?? DEFAULT_ROW_HEIGHT;
    }
    return offsets;
  }, [sheet.frozenRows, rowHeights]);

  const { mergeTopLeft, mergeCovered } = useMemo(() => {
    const topLeft = new Map<string, MergeRange>();
    const covered = new Set<string>();
    for (const m of sheet.merges) {
      topLeft.set(cellKey(m.startRow, m.startCol), m);
      for (let r = m.startRow; r <= m.endRow; r += 1) {
        for (let c = m.startCol; c <= m.endCol; c += 1) {
          if (r !== m.startRow || c !== m.startCol) {
            covered.add(cellKey(r, c));
          }
        }
      }
    }
    return { mergeTopLeft: topLeft, mergeCovered: covered };
  }, [sheet.merges]);

  // Calculate visible row window after frozenRows
  const { startRow, endRow, topSpacerPx, bottomSpacerPx } = useMemo(() => {
    const startIdx = Math.min(sheet.frozenRows, sheet.rowCount);
    const totalNonFrozen = sheet.rowCount - startIdx;
    if (totalNonFrozen <= 0) {
      return { startRow: 0, endRow: -1, topSpacerPx: 0, bottomSpacerPx: 0 };
    }
    const overscanPx = 320;
    const minY = Math.max(0, scrollTop / zoom - overscanPx);
    const maxY = scrollTop / zoom + viewportHeight / zoom + overscanPx;

    let acc = 0;
    let first = sheet.rowCount;
    let last = startIdx - 1;
    let beforePx = 0;
    let afterPx = 0;

    for (let r = startIdx; r < sheet.rowCount; r += 1) {
      const h = rowHeights[r] ?? DEFAULT_ROW_HEIGHT;
      const bottom = acc + h;
      if (bottom >= minY && acc <= maxY) {
        if (first === sheet.rowCount) {
          first = r;
          beforePx = acc;
        }
        last = r;
      } else if (first !== sheet.rowCount && acc > maxY) {
        afterPx += h;
      }
      acc = bottom;
    }

    if (first === sheet.rowCount) {
      return {
        startRow: startIdx,
        endRow: Math.min(sheet.rowCount - 1, startIdx + 35),
        topSpacerPx: 0,
        bottomSpacerPx: Math.max(0, acc - 35 * DEFAULT_ROW_HEIGHT),
      };
    }

    return { startRow: first, endRow: last, topSpacerPx: beforePx, bottomSpacerPx: afterPx };
  }, [sheet.frozenRows, sheet.rowCount, rowHeights, scrollTop, viewportHeight, zoom]);

  function startColResize(col: number, startX: number) {
    const startW = colWidths[col] ?? DEFAULT_COL_WIDTH;
    function onMove(ev: MouseEvent) {
      const next = Math.max(44, Math.min(480, Math.round(startW + (ev.clientX - startX) / zoom)));
      onResizeCol(col, next);
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function startRowResize(row: number, startY: number) {
    const startH = rowHeights[row] ?? DEFAULT_ROW_HEIGHT;
    function onMove(ev: MouseEvent) {
      const next = Math.max(20, Math.min(240, Math.round(startH + (ev.clientY - startY) / zoom)));
      onResizeRow(row, next);
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  const hiddenRowSet = useMemo(() => new Set(sheet.hiddenRows ?? []), [sheet.hiddenRows]);
  const af = sheet.autoFilterRange;

  function renderBorderEdge(
    enabled: boolean | undefined,
    bStyle: string | undefined,
    bColor: string | undefined,
  ): string | undefined {
    if (!enabled) return undefined;
    const color = bColor ?? "#334155";
    if (bStyle === "double") return `3px double ${color}`;
    if (bStyle === "medium") return `2px solid ${color}`;
    return `1px solid ${color}`;
  }

  function renderDataRow(r: number, isFrozenRow: boolean) {
    if (hiddenRowSet.has(r)) return null;
    const h = rowHeights[r] ?? DEFAULT_ROW_HEIGHT;
    const isRowSelected = r >= normSel.minRow && r <= normSel.maxRow;
    const stickyTop = isFrozenRow ? frozenRowTops[r] : undefined;
    const isLastFrozenRow = isFrozenRow && r === sheet.frozenRows - 1;

    return (
      <tr key={r} style={{ height: h }}>
        <th
          scope="row"
          className={`df-row-header ${isRowSelected ? "is-highlighted" : ""} ${isLastFrozenRow ? "is-frozen-bottom" : ""}`}
          style={{
            position: "sticky",
            left: 0,
            top: stickyTop,
            zIndex: isFrozenRow ? 5 : 3,
          }}
          onClick={(e) => {
            if (e.shiftKey) {
              onSelectRange({
                anchor: { row: selection.anchor.row, col: 0 },
                focus: { row: r, col: sheet.colCount - 1 },
              });
            } else {
              onSelectRange({ anchor: { row: r, col: 0 }, focus: { row: r, col: sheet.colCount - 1 } });
            }
          }}
        >
          <span>{r + 1}</span>
          <span
            className="df-row-resize-handle"
            onMouseDown={(e) => {
              e.stopPropagation();
              startRowResize(r, e.clientY);
            }}
          />
        </th>

        {Array.from({ length: sheet.colCount }, (_, c) => {
          const key = cellKey(r, c);
          if (mergeCovered.has(key)) return null;

          const merge = mergeTopLeft.get(key);
          const colSpan = merge ? merge.endCol - merge.startCol + 1 : 1;
          const rowSpan = merge ? merge.endRow - merge.startRow + 1 : 1;

          const cell = sheet.cells[key];
          const style = cell?.style;
          const isAnchor = r === selection.anchor.row && c === selection.anchor.col;
          const inSel =
            r >= normSel.minRow &&
            r <= normSel.maxRow &&
            c >= normSel.minCol &&
            c <= normSel.maxCol;
          const inFillPreview =
            fillTarget !== null &&
            ((r > normSel.maxRow && r <= fillTarget.row && c >= normSel.minCol && c <= normSel.maxCol) ||
              (c > normSel.maxCol && c <= fillTarget.col && r >= normSel.minRow && r <= normSel.maxRow));

          const isFillCorner = r === normSel.maxRow && c === normSel.maxCol && !editing;
          const isFrozenCol = c < sheet.frozenCols;
          const isLastFrozenCol = isFrozenCol && c === sheet.frozenCols - 1;

          const display = cell ? formatDisplayValue(cell.value, style?.numberFormat) : "";
          const isNumericRight =
            !style?.textAlign &&
            cell &&
            !isFormulaError(cell.value) &&
            coerceNumeric(cell.value) !== null;

          const cfStyle = evaluateConditionalStyle(
            sheet.conditionalRules,
            r,
            c,
            cell?.value ?? "",
          );
          const border = style?.border;
          const isFilterHeaderCell =
            Boolean(af) &&
            af !== null &&
            af !== undefined &&
            r === af.startRow &&
            c >= af.startCol &&
            c <= af.endCol;
          const isColFiltered = Boolean(sheet.columnFilters?.[String(c)]);

          const tdStyle: CSSProperties = {
            fontWeight: style?.bold ? 700 : undefined,
            fontStyle: style?.italic ? "italic" : undefined,
            textDecoration: style?.underline ? "underline" : undefined,
            fontSize: style?.fontSize ? `${style.fontSize}pt` : undefined,
            color: isFormulaError(cell?.value ?? "")
              ? "var(--df-danger)"
              : cfStyle?.color ?? style?.color,
            backgroundColor: cfStyle?.backgroundColor ?? style?.backgroundColor,
            textAlign: style?.textAlign ?? (isNumericRight ? "right" : "left"),
            whiteSpace: style?.wrapText ? "pre-wrap" : "nowrap",
            borderTop: renderBorderEdge(border?.top, border?.style, border?.color),
            borderRight: renderBorderEdge(border?.right, border?.style, border?.color),
            borderBottom: renderBorderEdge(border?.bottom, border?.style, border?.color),
            borderLeft: renderBorderEdge(border?.left, border?.style, border?.color),
            position: isFrozenCol || isFrozenRow ? "sticky" : "relative",
            left: isFrozenCol ? frozenColLefts[c] : undefined,
            top: stickyTop,
            zIndex: isFrozenCol && isFrozenRow ? 4 : isFrozenCol || isFrozenRow ? 2 : undefined,
          };

          return (
            <td
              key={key}
              colSpan={colSpan > 1 ? colSpan : undefined}
              rowSpan={rowSpan > 1 ? rowSpan : undefined}
              style={tdStyle}
              className={[
                "df-grid-cell",
                inSel ? "is-selected" : "",
                isAnchor ? "is-anchor" : "",
                inFillPreview ? "is-fill-preview" : "",
                isLastFrozenRow ? "is-frozen-bottom" : "",
                isLastFrozenCol ? "is-frozen-right" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onMouseDown={(e) => {
                if (e.button !== 0) return;
                if (editing && isAnchor) return;
                if (editing) onCommitEdit(0, 0);
                if (e.shiftKey) {
                  onSelectRange({ anchor: selection.anchor, focus: { row: r, col: c } });
                } else {
                  dragSelectRef.current = { active: true, anchorRow: r, anchorCol: c };
                  onSelectRange({ anchor: { row: r, col: c }, focus: { row: r, col: c } });
                }
                containerRef.current?.focus();
              }}
              onMouseEnter={() => {
                if (fillDragRef.current) {
                  setFillTarget({ row: r, col: c });
                } else if (dragSelectRef.current.active) {
                  onSelectRange({
                    anchor: {
                      row: dragSelectRef.current.anchorRow,
                      col: dragSelectRef.current.anchorCol,
                    },
                    focus: { row: r, col: c },
                  });
                }
              }}
              onDoubleClick={() => onStartEdit(r, c)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (!inSel) {
                  onSelectRange({ anchor: { row: r, col: c }, focus: { row: r, col: c } });
                }
                onContextMenu(e.clientX, e.clientY, r, c);
              }}
            >
              {isAnchor && editing ? (
                <input
                  ref={editorInputRef}
                  type="text"
                  className="df-cell-inline-input"
                  value={editDraft}
                  onChange={(e) => onChangeEditDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.stopPropagation();
                      onCommitEdit(e.shiftKey ? -1 : 1, 0);
                    } else if (e.key === "Tab") {
                      e.preventDefault();
                      e.stopPropagation();
                      onCommitEdit(0, e.shiftKey ? -1 : 1);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      onCancelEdit();
                    }
                  }}
                />
              ) : (
                <div className="df-cell-content">
                  <span>{display}</span>
                  {isFilterHeaderCell && (
                    <button
                      type="button"
                      className={`df-cell-filter-btn ${isColFiltered ? "is-filtered" : ""}`}
                      title="Filter or sort column"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        const rect = (e.currentTarget as HTMLButtonElement).getBoundingClientRect();
                        onOpenFilter(c, rect.left, rect.bottom + 2);
                      }}
                    >
                      ▾
                    </button>
                  )}
                </div>
              )}

              {isFillCorner && (
                <div
                  className="df-fill-handle"
                  title="Drag down or right to auto-fill"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    fillDragRef.current = true;
                    setFillTarget({ row: r, col: c });
                  }}
                />
              )}
            </td>
          );
        })}
      </tr>
    );
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      className="df-sheet-viewport"
      onScroll={(e) => setScrollTop((e.currentTarget as HTMLDivElement).scrollTop)}
    >
      <div className="df-sheet-zoom-wrap" style={{ zoom }}>
        <table className="df-sheet-table">
          <colgroup>
            <col style={{ width: ROW_HEADER_WIDTH }} />
            {colWidths.map((w, idx) => (
              <col key={idx} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr style={{ height: COL_HEADER_HEIGHT }}>
              <th
                className="df-corner-header"
                onClick={() =>
                  onSelectRange({
                    anchor: { row: 0, col: 0 },
                    focus: { row: sheet.rowCount - 1, col: sheet.colCount - 1 },
                  })
                }
              />
              {colWidths.map((_w, c) => {
                const selected = c >= normSel.minCol && c <= normSel.maxCol;
                const isFrozenCol = c < sheet.frozenCols;
                const isLastFrozenCol = isFrozenCol && c === sheet.frozenCols - 1;
                return (
                  <th
                    key={c}
                    scope="col"
                    className={`df-col-header ${selected ? "is-highlighted" : ""} ${isLastFrozenCol ? "is-frozen-right" : ""}`}
                    style={{
                      left: isFrozenCol ? frozenColLefts[c] : undefined,
                      zIndex: isFrozenCol ? 6 : 4,
                    }}
                    onClick={(e) => {
                      if (e.shiftKey) {
                        onSelectRange({
                          anchor: { row: 0, col: selection.anchor.col },
                          focus: { row: sheet.rowCount - 1, col: c },
                        });
                      } else {
                        onSelectRange({
                          anchor: { row: 0, col: c },
                          focus: { row: sheet.rowCount - 1, col: c },
                        });
                      }
                    }}
                  >
                    <span>{colIndexToLetter(c)}</span>
                    <span
                      className="df-col-resize-handle"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        startColResize(c, e.clientX);
                      }}
                    />
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {Array.from({ length: Math.min(sheet.frozenRows, sheet.rowCount) }, (_, r) =>
              renderDataRow(r, true),
            )}
            {topSpacerPx > 0 && (
              <tr className="df-spacer-row" style={{ height: topSpacerPx }}>
                <td colSpan={sheet.colCount + 1} />
              </tr>
            )}
            {endRow >= startRow &&
              Array.from({ length: endRow - startRow + 1 }, (_, i) =>
                renderDataRow(startRow + i, false),
              )}
            {bottomSpacerPx > 0 && (
              <tr className="df-spacer-row" style={{ height: bottomSpacerPx }}>
                <td colSpan={sheet.colCount + 1} />
              </tr>
            )}
          </tbody>
        </table>

        <ChartOverlay
          sheet={sheet}
          onUpdateChart={onUpdateChart}
          onDeleteChart={onDeleteChart}
        />
      </div>
    </div>
  );
}
