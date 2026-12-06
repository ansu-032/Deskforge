import type { CellCoord, SelectionRange } from "../types";

export function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function parseCellKey(key: string): CellCoord | null {
  const idx = key.indexOf(",");
  if (idx < 0) return null;
  const row = Number.parseInt(key.slice(0, idx), 10);
  const col = Number.parseInt(key.slice(idx + 1), 10);
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) {
    return null;
  }
  return { row, col };
}

export function colIndexToLetter(col: number): string {
  let num = col + 1;
  let result = "";
  while (num > 0) {
    const rem = (num - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    num = Math.floor((num - 1) / 26);
  }
  return result || "A";
}

export function letterToColIndex(letters: string): number {
  let result = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i += 1) {
    const code = upper.charCodeAt(i);
    if (code < 65 || code > 90) return -1;
    result = result * 26 + (code - 64);
  }
  return result - 1;
}

export function formatCellRef(row: number, col: number): string {
  return `${colIndexToLetter(col)}${row + 1}`;
}

export function parseCellRef(raw: string): {
  row: number;
  col: number;
  absCol: boolean;
  absRow: boolean;
} | null {
  const match = raw.trim().match(/^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/);
  if (!match) return null;
  const absCol = match[1] === "$";
  const col = letterToColIndex(match[2]);
  const absRow = match[3] === "$";
  const row = Number.parseInt(match[4], 10) - 1;
  if (col < 0 || row < 0 || col > 16383 || row > 1048575) return null;
  return { row, col, absCol, absRow };
}

export function normalizeSelection(sel: SelectionRange): {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
} {
  return {
    minRow: Math.min(sel.anchor.row, sel.focus.row),
    maxRow: Math.max(sel.anchor.row, sel.focus.row),
    minCol: Math.min(sel.anchor.col, sel.focus.col),
    maxCol: Math.max(sel.anchor.col, sel.focus.col),
  };
}

export function formatSelectionAddress(sel: SelectionRange): string {
  const { minRow, maxRow, minCol, maxCol } = normalizeSelection(sel);
  const start = formatCellRef(minRow, minCol);
  if (minRow === maxRow && minCol === maxCol) {
    return start;
  }
  return `${start}:${formatCellRef(maxRow, maxCol)}`;
}

/**
 * Shift non-absolute cell references in a formula for drag-fill / paste.
 */
export function shiftFormulaReferences(formula: string, dRow: number, dCol: number): string {
  if (!formula.startsWith("=") || (dRow === 0 && dCol === 0)) {
    return formula;
  }

  let out = "";
  let i = 0;
  let inQuotes = false;

  while (i < formula.length) {
    const ch = formula[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      out += ch;
      i += 1;
      continue;
    }

    if (!inQuotes) {
      const slice = formula.slice(i);
      const refMatch = slice.match(/^(\$?[A-Za-z]{1,3}\$?\d+)(?![A-Za-z0-9_(])/);
      if (refMatch) {
        const prev = i > 0 ? formula[i - 1] : "";
        if (!/[A-Za-z0-9_.]/.test(prev)) {
          const parsed = parseCellRef(refMatch[1]);
          if (parsed) {
            const nextCol = parsed.absCol ? parsed.col : Math.max(0, parsed.col + dCol);
            const nextRow = parsed.absRow ? parsed.row : Math.max(0, parsed.row + dRow);
            const prefixCol = parsed.absCol ? "$" : "";
            const prefixRow = parsed.absRow ? "$" : "";
            out += `${prefixCol}${colIndexToLetter(nextCol)}${prefixRow}${nextRow + 1}`;
            i += refMatch[1].length;
            continue;
          }
        }
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}
