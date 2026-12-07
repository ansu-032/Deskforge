import { useEffect, useMemo, useRef, useState } from "react";
import { cellKey, formatCellRef, parseCellKey } from "../engine/address";
import { formatDisplayValue } from "../engine/format";
import type { SheetData } from "../types";

interface FindReplaceBarProps {
  open: boolean;
  sheet: SheetData;
  onSelectCell: (row: number, col: number) => void;
  onSearchRemote?: (query: string) => Promise<Array<{ row: number; col: number }>>;
  onReplaceCell: (row: number, col: number, nextRaw: string) => void;
  onReplaceBatch: (updates: Array<{ row: number; col: number; raw: string }>) => void;
  onClose: () => void;
}

export function FindReplaceBar({
  open,
  sheet,
  onSelectCell,
  onSearchRemote,
  onReplaceCell,
  onReplaceBatch,
  onClose,
}: FindReplaceBarProps) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchIdx, setMatchIdx] = useState(0);
  const [remoteMatches, setRemoteMatches] = useState<Array<{ row: number; col: number }>>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const localMatches = useMemo(() => {
    if (sheet.isLargePaged) return [];
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const found: Array<{ row: number; col: number }> = [];
    for (const [k, cell] of Object.entries(sheet.cells)) {
      const coord = parseCellKey(k);
      if (!coord) continue;
      const display = formatDisplayValue(cell.value, cell.style?.numberFormat).toLowerCase();
      const raw = (cell.raw ?? "").toLowerCase();
      if (display.includes(q) || raw.includes(q)) {
        found.push(coord);
      }
    }
    found.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
    return found;
  }, [sheet.isLargePaged, sheet.cells, query]);

  useEffect(() => {
    if (!open || !sheet.isLargePaged || !onSearchRemote) {
      setRemoteMatches([]);
      return;
    }
    const q = query.trim();
    if (!q) {
      setRemoteMatches([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void onSearchRemote(q).then((res) => {
        if (!active) return;
        setRemoteMatches(res);
        setMatchIdx(0);
        if (res.length > 0) {
          onSelectCell(res[0].row, res[0].col);
        }
      });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, sheet.isLargePaged, query, onSearchRemote]);

  const matches = sheet.isLargePaged ? remoteMatches : localMatches;

  useEffect(() => {
    if (sheet.isLargePaged) return;
    setMatchIdx(0);
    if (matches.length > 0 && open) {
      onSelectCell(matches[0].row, matches[0].col);
    }
  }, [query, open, sheet.isLargePaged]);

  if (!open) return null;

  function stepMatch(delta: 1 | -1) {
    if (matches.length === 0) return;
    const nextIdx = (matchIdx + delta + matches.length) % matches.length;
    setMatchIdx(nextIdx);
    onSelectCell(matches[nextIdx].row, matches[nextIdx].col);
  }

  function handleReplaceCurrent() {
    if (matches.length === 0 || !query) return;
    const current = matches[Math.min(matchIdx, matches.length - 1)];
    const cell = sheet.cells[cellKey(current.row, current.col)];
    const raw = cell?.raw ?? "";
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    onReplaceCell(current.row, current.col, raw.replace(regex, replacement));
  }

  function handleReplaceAll() {
    if (matches.length === 0 || !query) return;
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const updates = matches.map((coord) => {
      const cell = sheet.cells[cellKey(coord.row, coord.col)];
      const raw = cell?.raw ?? "";
      return { row: coord.row, col: coord.col, raw: raw.replace(regex, replacement) };
    });
    onReplaceBatch(updates);
  }

  const activeCoord = matches.length > 0 ? matches[Math.min(matchIdx, matches.length - 1)] : null;

  return (
    <div className="df-find-bar" role="region" aria-label="Find and replace">
      <input
        ref={inputRef}
        type="text"
        className="df-find-input"
        placeholder="Find in sheet..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            stepMatch(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape") {
            onClose();
          }
        }}
      />
      <span className="df-find-count">
        {query.trim()
          ? matches.length === 0
            ? "0 matches"
            : `${Math.min(matchIdx + 1, matches.length)} of ${matches.length}${activeCoord ? ` (${formatCellRef(activeCoord.row, activeCoord.col)})` : ""}`
          : ""}
      </span>
      <button type="button" className="df-tool-btn" onClick={() => stepMatch(-1)}>
        Prev
      </button>
      <button type="button" className="df-tool-btn" onClick={() => stepMatch(1)}>
        Next
      </button>

      <input
        type="text"
        className="df-find-input"
        placeholder="Replace with..."
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
      />
      <button
        type="button"
        className="df-tool-btn"
        disabled={matches.length === 0}
        onClick={handleReplaceCurrent}
      >
        Replace
      </button>
      <button
        type="button"
        className="df-tool-btn"
        disabled={matches.length === 0}
        onClick={handleReplaceAll}
      >
        Replace All
      </button>
      <button type="button" className="df-tool-btn" onClick={onClose}>
        Close
      </button>
    </div>
  );
}
