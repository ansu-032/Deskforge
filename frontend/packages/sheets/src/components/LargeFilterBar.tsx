import { useEffect, useMemo, useState } from "react";
import { cellKey, colIndexToLetter } from "../engine/address";
import { formatDisplayValue } from "../engine/format";
import type { SheetData } from "../types";

interface LargeFilterBarProps {
  sheet: SheetData;
  activeCol: number;
  activeFilterInfo: { active: boolean; matchedRows: number; totalRows: number; sortCol: number | null; sortAsc: boolean } | null;
  busy: boolean;
  onApply: (query: string, filterCol: number | null, sortCol: number | null, sortAsc: boolean) => void;
  onClear: () => void;
}

export function LargeFilterBar({
  sheet,
  activeCol,
  activeFilterInfo,
  busy,
  onApply,
  onClear,
}: LargeFilterBarProps) {
  const [query, setQuery] = useState("");
  const [filterCol, setFilterCol] = useState<string>("all");
  const [sortCol, setSortCol] = useState<string>("none");
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  useEffect(() => {
    if (!activeFilterInfo?.active) {
      setSortCol("none");
    } else if (activeFilterInfo.sortCol !== null) {
      setSortCol(String(activeFilterInfo.sortCol));
      setSortAsc(activeFilterInfo.sortAsc);
    }
  }, [activeFilterInfo]);

  const columns = useMemo(() => {
    const cols: Array<{ idx: number; label: string }> = [];
    const limit = Math.min(sheet.colCount, 40);
    for (let c = 0; c < limit; c += 1) {
      const hdr = sheet.cells[cellKey(0, c)];
      const txt = hdr ? formatDisplayValue(hdr.value, hdr.style?.numberFormat).trim() : "";
      if (txt || c < 12) {
        const letter = colIndexToLetter(c);
        cols.push({ idx: c, label: txt ? `${letter}: ${txt.slice(0, 20)}` : `Column ${letter}` });
      }
    }
    return cols;
  }, [sheet.cells, sheet.colCount]);

  function triggerApply(nextSortCol = sortCol, nextSortAsc = sortAsc) {
    const parsedFilterCol = filterCol === "all" ? null : Number(filterCol);
    const parsedSortCol = nextSortCol === "none" ? null : Number(nextSortCol);
    onApply(query, parsedFilterCol, parsedSortCol, nextSortAsc);
  }

  function handleReset() {
    setQuery("");
    setFilterCol("all");
    setSortCol("none");
    setSortAsc(true);
    onClear();
  }

  return (
    <div className="df-large-filter-bar" role="region" aria-label="Large dataset search and filter">
      <span className="df-large-pill">1M+ SQLite Mode</span>

      <select
        className="df-large-select"
        aria-label="Filter column"
        value={filterCol}
        onChange={(e) => setFilterCol(e.target.value)}
      >
        <option value="all">All Columns</option>
        {columns.map((c) => (
          <option key={c.idx} value={String(c.idx)}>
            {c.label}
          </option>
        ))}
      </select>

      <input
        type="text"
        className="df-large-input"
        placeholder="Filter rows across entire dataset..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            triggerApply();
          } else if (e.key === "Escape") {
            handleReset();
          }
        }}
      />

      <button
        type="button"
        className="df-tool-btn df-tool-btn-primary"
        disabled={busy}
        onClick={() => triggerApply()}
      >
        {busy ? "Filtering..." : "Filter"}
      </button>

      <div className="df-large-sort-group">
        <button
          type="button"
          className={`df-tool-btn ${sortCol !== "none" && sortAsc ? "is-active" : ""}`}
          disabled={busy}
          title={`Sort Column ${colIndexToLetter(activeCol)} Ascending`}
          onClick={() => {
            const target = String(activeCol);
            setSortCol(target);
            setSortAsc(true);
            triggerApply(target, true);
          }}
        >
          Sort {colIndexToLetter(activeCol)} A→Z
        </button>
        <button
          type="button"
          className={`df-tool-btn ${sortCol !== "none" && !sortAsc ? "is-active" : ""}`}
          disabled={busy}
          title={`Sort Column ${colIndexToLetter(activeCol)} Descending`}
          onClick={() => {
            const target = String(activeCol);
            setSortCol(target);
            setSortAsc(false);
            triggerApply(target, false);
          }}
        >
          Z→A
        </button>
      </div>

      {activeFilterInfo?.active && (
        <>
          <span className="df-large-status">
            Showing {activeFilterInfo.matchedRows.toLocaleString()} of{" "}
            {activeFilterInfo.totalRows.toLocaleString()} rows
          </span>
          <button type="button" className="df-tool-btn" disabled={busy} onClick={handleReset}>
            Reset
          </button>
        </>
      )}
    </div>
  );
}
