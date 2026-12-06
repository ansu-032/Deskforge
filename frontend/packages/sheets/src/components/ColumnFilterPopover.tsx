import { useEffect, useMemo, useRef, useState } from "react";
import { cellKey } from "../engine/address";
import { formatDisplayValue } from "../engine/format";
import type { SheetData } from "../types";

export interface FilterPopoverState {
  col: number;
  x: number;
  y: number;
}

interface ColumnFilterPopoverProps {
  sheet: SheetData;
  state: FilterPopoverState | null;
  onSortCol: (col: number, ascending: boolean) => void;
  onApplyFilter: (col: number, allowedValues: string[] | null) => void;
  onClose: () => void;
}

export function ColumnFilterPopover({
  sheet,
  state,
  onSortCol,
  onApplyFilter,
  onClose,
}: ColumnFilterPopoverProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const af = sheet.autoFilterRange;

  const uniqueValues = useMemo(() => {
    if (!state || !af) return [];
    const seen = new Set<string>();
    for (let r = af.startRow + 1; r <= af.endRow; r += 1) {
      const cell = sheet.cells[cellKey(r, state.col)];
      const display = cell ? formatDisplayValue(cell.value, cell.style?.numberFormat) : "";
      seen.add(display);
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [sheet.cells, af, state]);

  const existingAllowed = state ? sheet.columnFilters?.[String(state.col)] : undefined;
  const [selected, setSelected] = useState<Set<string>>(() => new Set(existingAllowed ?? uniqueValues));

  useEffect(() => {
    if (!state) return;
    setSelected(new Set(existingAllowed ?? uniqueValues));
  }, [state?.col, existingAllowed, uniqueValues]);

  useEffect(() => {
    if (!state) return;
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    window.addEventListener("mousedown", onOutside);
    return () => window.removeEventListener("mousedown", onOutside);
  }, [state, onClose]);

  if (!state || !af) return null;

  const left = Math.max(8, Math.min(state.x, window.innerWidth - 230));
  const top = Math.max(8, Math.min(state.y, window.innerHeight - 310));

  function toggleVal(val: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });
  }

  return (
    <div ref={ref} className="df-filter-popover" style={{ left, top }} role="dialog" aria-label="Column filter">
      <div className="df-filter-sort-row">
        <button
          type="button"
          className="df-tool-btn"
          onClick={() => {
            onSortCol(state.col, true);
            onClose();
          }}
        >
          Sort A→Z
        </button>
        <button
          type="button"
          className="df-tool-btn"
          onClick={() => {
            onSortCol(state.col, false);
            onClose();
          }}
        >
          Sort Z→A
        </button>
      </div>

      <div className="df-filter-quick-row">
        <button type="button" className="df-link-action" onClick={() => setSelected(new Set(uniqueValues))}>
          Select All
        </button>
        <button type="button" className="df-link-action" onClick={() => setSelected(new Set())}>
          Clear
        </button>
      </div>

      <div className="df-filter-values">
        {uniqueValues.map((val) => (
          <label key={val} className="df-filter-value-item">
            <input
              type="checkbox"
              checked={selected.has(val)}
              onChange={() => toggleVal(val)}
            />
            <span>{val === "" ? "(Empty)" : val}</span>
          </label>
        ))}
      </div>

      <div className="df-filter-footer">
        <button
          type="button"
          className="df-tool-btn"
          onClick={() => {
            onApplyFilter(state.col, null);
            onClose();
          }}
        >
          Reset
        </button>
        <button
          type="button"
          className="df-tool-btn df-tool-btn-primary"
          onClick={() => {
            if (selected.size === uniqueValues.length) {
              onApplyFilter(state.col, null);
            } else {
              onApplyFilter(state.col, Array.from(selected));
            }
            onClose();
          }}
        >
          Apply
        </button>
      </div>
    </div>
  );
}
