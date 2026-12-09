import type {
  BorderSpec,
  CellData,
  CellScalar,
  CellStyle,
  ConditionalRule,
  MergeRange,
  SelectionRange,
  SheetData,
  WorkbookData,
} from "../types";
import {
  cellKey,
  normalizeSelection,
  parseCellKey,
  shiftFormulaReferences,
} from "./address";
import { coerceNumeric, formatDisplayValue, isFormulaError } from "./format";
import { recalculateWorkbook } from "./formula";

function updateActiveSheet(
  wb: WorkbookData,
  sheetIdx: number,
  updater: (sheet: SheetData) => SheetData,
  recalc = true,
): WorkbookData {
  const nextSheets = wb.sheets.map((s, idx) => (idx === sheetIdx ? updater(s) : s));
  const next = { ...wb, sheets: nextSheets };
  return recalc ? recalculateWorkbook(next) : next;
}

function cleanStyle(style: CellStyle): CellStyle | undefined {
  const cleaned: CellStyle = {};
  if (style.bold) cleaned.bold = true;
  if (style.italic) cleaned.italic = true;
  if (style.underline) cleaned.underline = true;
  if (style.fontSize && style.fontSize !== 11) cleaned.fontSize = style.fontSize;
  if (style.color) cleaned.color = style.color;
  if (style.backgroundColor) cleaned.backgroundColor = style.backgroundColor;
  if (style.textAlign) cleaned.textAlign = style.textAlign;
  if (style.wrapText) cleaned.wrapText = true;
  if (style.numberFormat && style.numberFormat !== "auto") cleaned.numberFormat = style.numberFormat;
  if (style.border && (style.border.top || style.border.right || style.border.bottom || style.border.left)) {
    cleaned.border = {
      ...(style.border.top ? { top: true } : {}),
      ...(style.border.right ? { right: true } : {}),
      ...(style.border.bottom ? { bottom: true } : {}),
      ...(style.border.left ? { left: true } : {}),
      ...(style.border.style && style.border.style !== "thin" ? { style: style.border.style } : {}),
      ...(style.border.color ? { color: style.border.color } : {}),
    };
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function setCellRaw(
  wb: WorkbookData,
  sheetIdx: number,
  row: number,
  col: number,
  raw: string,
): WorkbookData {
  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const key = cellKey(row, col);
    const existing = sheet.cells[key];
    const nextCells = { ...sheet.cells };
    if (raw === "" && !existing?.style) {
      delete nextCells[key];
    } else {
      nextCells[key] = {
        raw,
        value: raw,
        ...(existing?.style ? { style: existing.style } : {}),
      };
    }
    return {
      ...sheet,
      rowCount: Math.max(sheet.rowCount, row + 1),
      colCount: Math.max(sheet.colCount, col + 1),
      cells: nextCells,
    };
  });
}

export function setCellsBatch(
  wb: WorkbookData,
  sheetIdx: number,
  updates: Array<{ row: number; col: number; raw: string }>,
): WorkbookData {
  if (updates.length === 0) return wb;
  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const nextCells = { ...sheet.cells };
    let maxRow = sheet.rowCount;
    let maxCol = sheet.colCount;
    for (const item of updates) {
      maxRow = Math.max(maxRow, item.row + 1);
      maxCol = Math.max(maxCol, item.col + 1);
      const key = cellKey(item.row, item.col);
      const existing = nextCells[key];
      if (item.raw === "" && !existing?.style) {
        delete nextCells[key];
      } else {
        nextCells[key] = {
          raw: item.raw,
          value: item.raw,
          ...(existing?.style ? { style: existing.style } : {}),
        };
      }
    }
    return {
      ...sheet,
      rowCount: maxRow,
      colCount: maxCol,
      cells: nextCells,
    };
  });
}

export function clearSelectionValues(
  wb: WorkbookData,
  sheetIdx: number,
  sel: SelectionRange,
): WorkbookData {
  const { minRow, maxRow, minCol, maxCol } = normalizeSelection(sel);
  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const nextCells = { ...sheet.cells };
    for (let r = minRow; r <= maxRow; r += 1) {
      for (let c = minCol; c <= maxCol; c += 1) {
        const key = cellKey(r, c);
        const existing = nextCells[key];
        if (!existing) continue;
        if (existing.style) {
          nextCells[key] = { raw: "", value: "", style: existing.style };
        } else {
          delete nextCells[key];
        }
      }
    }
    return { ...sheet, cells: nextCells };
  });
}

export function applyStyleToSelection(
  wb: WorkbookData,
  sheetIdx: number,
  sel: SelectionRange,
  patch: Partial<CellStyle>,
): WorkbookData {
  const { minRow, maxRow, minCol, maxCol } = normalizeSelection(sel);
  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const nextCells = { ...sheet.cells };
    for (let r = minRow; r <= maxRow; r += 1) {
      for (let c = minCol; c <= maxCol; c += 1) {
        const key = cellKey(r, c);
        const existing: CellData = nextCells[key] ?? { raw: "", value: "" };
        const mergedStyle = cleanStyle({ ...(existing.style ?? {}), ...patch });
        if (existing.raw === "" && !mergedStyle) {
          delete nextCells[key];
        } else {
          nextCells[key] = {
            ...existing,
            ...(mergedStyle ? { style: mergedStyle } : { style: undefined }),
          };
        }
      }
    }
    return { ...sheet, cells: nextCells };
  });
}

export function mergeSelection(
  wb: WorkbookData,
  sheetIdx: number,
  sel: SelectionRange,
): WorkbookData {
  const { minRow, maxRow, minCol, maxCol } = normalizeSelection(sel);
  if (minRow === maxRow && minCol === maxCol) return wb;
  return updateActiveSheet(
    wb,
    sheetIdx,
    (sheet) => {
      const overlaps = (m: MergeRange) =>
        !(m.endRow < minRow || m.startRow > maxRow || m.endCol < minCol || m.startCol > maxCol);
      const nextMerges = sheet.merges.filter((m) => !overlaps(m));
      nextMerges.push({ startRow: minRow, startCol: minCol, endRow: maxRow, endCol: maxCol });
      return { ...sheet, merges: nextMerges };
    },
    false,
  );
}

export function unmergeSelection(
  wb: WorkbookData,
  sheetIdx: number,
  sel: SelectionRange,
): WorkbookData {
  const { minRow, maxRow, minCol, maxCol } = normalizeSelection(sel);
  return updateActiveSheet(
    wb,
    sheetIdx,
    (sheet) => {
      const overlaps = (m: MergeRange) =>
        !(m.endRow < minRow || m.startRow > maxRow || m.endCol < minCol || m.startCol > maxCol);
      return {
        ...sheet,
        merges: sheet.merges.filter((m) => !overlaps(m)),
      };
    },
    false,
  );
}

export function insertRowAt(wb: WorkbookData, sheetIdx: number, atRow: number): WorkbookData {
  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const nextCells: typeof sheet.cells = {};
    for (const [key, cell] of Object.entries(sheet.cells)) {
      const coord = parseCellKey(key);
      if (!coord) continue;
      const targetRow = coord.row >= atRow ? coord.row + 1 : coord.row;
      nextCells[cellKey(targetRow, coord.col)] = cell;
    }
    const nextHeights: Record<string, number> = {};
    for (const [rKey, h] of Object.entries(sheet.rowHeights)) {
      const r = Number.parseInt(rKey, 10);
      if (Number.isNaN(r)) continue;
      nextHeights[String(r >= atRow ? r + 1 : r)] = h;
    }
    const nextMerges = sheet.merges.map((m) => ({
      ...m,
      startRow: m.startRow >= atRow ? m.startRow + 1 : m.startRow,
      endRow: m.endRow >= atRow ? m.endRow + 1 : m.endRow,
    }));
    return {
      ...sheet,
      rowCount: sheet.rowCount + 1,
      rowHeights: nextHeights,
      merges: nextMerges,
      cells: nextCells,
    };
  });
}

export function deleteRowAt(wb: WorkbookData, sheetIdx: number, atRow: number): WorkbookData {
  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const nextCells: typeof sheet.cells = {};
    for (const [key, cell] of Object.entries(sheet.cells)) {
      const coord = parseCellKey(key);
      if (!coord || coord.row === atRow) continue;
      const targetRow = coord.row > atRow ? coord.row - 1 : coord.row;
      nextCells[cellKey(targetRow, coord.col)] = cell;
    }
    const nextHeights: Record<string, number> = {};
    for (const [rKey, h] of Object.entries(sheet.rowHeights)) {
      const r = Number.parseInt(rKey, 10);
      if (Number.isNaN(r) || r === atRow) continue;
      nextHeights[String(r > atRow ? r - 1 : r)] = h;
    }
    const nextMerges = sheet.merges
      .map((m) => {
        if (m.startRow === atRow && m.endRow === atRow) return null;
        return {
          ...m,
          startRow: m.startRow > atRow ? m.startRow - 1 : m.startRow,
          endRow: m.endRow >= atRow ? m.endRow - 1 : m.endRow,
        };
      })
      .filter((m): m is MergeRange => Boolean(m && (m.endRow > m.startRow || m.endCol > m.startCol)));
    return {
      ...sheet,
      rowCount: Math.max(20, sheet.rowCount - 1),
      rowHeights: nextHeights,
      merges: nextMerges,
      cells: nextCells,
    };
  });
}

export function insertColAt(wb: WorkbookData, sheetIdx: number, atCol: number): WorkbookData {
  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const nextCells: typeof sheet.cells = {};
    for (const [key, cell] of Object.entries(sheet.cells)) {
      const coord = parseCellKey(key);
      if (!coord) continue;
      const targetCol = coord.col >= atCol ? coord.col + 1 : coord.col;
      nextCells[cellKey(coord.row, targetCol)] = cell;
    }
    const nextWidths: Record<string, number> = {};
    for (const [cKey, w] of Object.entries(sheet.colWidths)) {
      const c = Number.parseInt(cKey, 10);
      if (Number.isNaN(c)) continue;
      nextWidths[String(c >= atCol ? c + 1 : c)] = w;
    }
    const nextMerges = sheet.merges.map((m) => ({
      ...m,
      startCol: m.startCol >= atCol ? m.startCol + 1 : m.startCol,
      endCol: m.endCol >= atCol ? m.endCol + 1 : m.endCol,
    }));
    return {
      ...sheet,
      colCount: sheet.colCount + 1,
      colWidths: nextWidths,
      merges: nextMerges,
      cells: nextCells,
    };
  });
}

export function deleteColAt(wb: WorkbookData, sheetIdx: number, atCol: number): WorkbookData {
  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const nextCells: typeof sheet.cells = {};
    for (const [key, cell] of Object.entries(sheet.cells)) {
      const coord = parseCellKey(key);
      if (!coord || coord.col === atCol) continue;
      const targetCol = coord.col > atCol ? coord.col - 1 : coord.col;
      nextCells[cellKey(coord.row, targetCol)] = cell;
    }
    const nextWidths: Record<string, number> = {};
    for (const [cKey, w] of Object.entries(sheet.colWidths)) {
      const c = Number.parseInt(cKey, 10);
      if (Number.isNaN(c) || c === atCol) continue;
      nextWidths[String(c > atCol ? c - 1 : c)] = w;
    }
    const nextMerges = sheet.merges
      .map((m) => {
        if (m.startCol === atCol && m.endCol === atCol) return null;
        return {
          ...m,
          startCol: m.startCol > atCol ? m.startCol - 1 : m.startCol,
          endCol: m.endCol >= atCol ? m.endCol - 1 : m.endCol,
        };
      })
      .filter((m): m is MergeRange => Boolean(m && (m.endRow > m.startRow || m.endCol > m.startCol)));
    return {
      ...sheet,
      colCount: Math.max(8, sheet.colCount - 1),
      colWidths: nextWidths,
      merges: nextMerges,
      cells: nextCells,
    };
  });
}

export function sortSelectionByColumn(
  wb: WorkbookData,
  sheetIdx: number,
  sel: SelectionRange,
  ascending: boolean,
  explicitSortCol?: number,
): WorkbookData {
  const { minRow, maxRow, minCol, maxCol } = normalizeSelection(sel);
  const sortCol = explicitSortCol ?? sel.anchor.col;
  if (maxRow <= minRow) return wb;

  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const rowIndices: number[] = [];
    for (let r = minRow; r <= maxRow; r += 1) {
      rowIndices.push(r);
    }

    const rowSnapshots = rowIndices.map((r) => {
      const cells: Record<number, CellData | undefined> = {};
      for (let c = minCol; c <= maxCol; c += 1) {
        cells[c] = sheet.cells[cellKey(r, c)];
      }
      const sortCell = cells[sortCol];
      return { origRow: r, cells, keyVal: sortCell?.value ?? sortCell?.raw ?? "" };
    });

    rowSnapshots.sort((a, b) => {
      const aEmpty = a.keyVal === "";
      const bEmpty = b.keyVal === "";
      if (aEmpty && bEmpty) return 0;
      if (aEmpty) return 1; // keep empty rows at bottom
      if (bEmpty) return -1;
      const na = coerceNumeric(a.keyVal);
      const nb = coerceNumeric(b.keyVal);
      let cmp = 0;
      if (na !== null && nb !== null) {
        cmp = na - nb;
      } else {
        cmp = String(a.keyVal).localeCompare(String(b.keyVal), undefined, {
          numeric: true,
          sensitivity: "base",
        });
      }
      return ascending ? cmp : -cmp;
    });

    const nextCells = { ...sheet.cells };
    rowSnapshots.forEach((snap, idx) => {
      const targetRow = minRow + idx;
      for (let c = minCol; c <= maxCol; c += 1) {
        const key = cellKey(targetRow, c);
        const cell = snap.cells[c];
        if (cell) {
          nextCells[key] = cell;
        } else {
          delete nextCells[key];
        }
      }
    });

    return { ...sheet, cells: nextCells };
  });
}

export function autoFillCells(
  wb: WorkbookData,
  sheetIdx: number,
  sourceSel: SelectionRange,
  targetEndRow: number,
  targetEndCol: number,
): WorkbookData {
  const { minRow, maxRow, minCol, maxCol } = normalizeSelection(sourceSel);
  const fillDown = targetEndRow > maxRow;
  const fillRight = targetEndCol > maxCol;
  if (!fillDown && !fillRight) return wb;

  return updateActiveSheet(wb, sheetIdx, (sheet) => {
    const nextCells = { ...sheet.cells };
    let nextRowCount = sheet.rowCount;
    let nextColCount = sheet.colCount;

    if (fillDown) {
      nextRowCount = Math.max(nextRowCount, targetEndRow + 1);
      const srcHeight = maxRow - minRow + 1;
      for (let c = minCol; c <= maxCol; c += 1) {
        const srcNums: number[] = [];
        let allNums = true;
        for (let r = minRow; r <= maxRow; r += 1) {
          const srcCell = sheet.cells[cellKey(r, c)];
          const raw = srcCell?.raw ?? "";
          if (!srcCell || raw.startsWith("=")) {
            allNums = false;
            break;
          }
          const n = coerceNumeric(raw);
          if (n === null) {
            allNums = false;
            break;
          }
          srcNums.push(n);
        }
        const step =
          allNums && srcNums.length >= 2
            ? srcNums[srcNums.length - 1] - srcNums[srcNums.length - 2]
            : 1;

        for (let r = maxRow + 1; r <= targetEndRow; r += 1) {
          const offset = r - minRow;
          const srcR = minRow + (offset % srcHeight);
          const srcCell = sheet.cells[cellKey(srcR, c)];
          const key = cellKey(r, c);
          if (!srcCell) continue;

          let nextRaw = srcCell.raw;
          if (srcCell.raw.startsWith("=")) {
            nextRaw = shiftFormulaReferences(srcCell.raw, r - srcR, 0);
          } else if (allNums && srcNums.length >= 2) {
            nextRaw = String(srcNums[0] + step * offset);
          }
          nextCells[key] = {
            raw: nextRaw,
            value: nextRaw,
            ...(srcCell.style ? { style: srcCell.style } : {}),
          };
        }
      }
    } else if (fillRight) {
      nextColCount = Math.max(nextColCount, targetEndCol + 1);
      const srcWidth = maxCol - minCol + 1;
      for (let r = minRow; r <= maxRow; r += 1) {
        for (let c = maxCol + 1; c <= targetEndCol; c += 1) {
          const offset = c - minCol;
          const srcC = minCol + (offset % srcWidth);
          const srcCell = sheet.cells[cellKey(r, srcC)];
          const key = cellKey(r, c);
          if (!srcCell) continue;
          const nextRaw = srcCell.raw.startsWith("=")
            ? shiftFormulaReferences(srcCell.raw, 0, c - srcC)
            : srcCell.raw;
          nextCells[key] = {
            raw: nextRaw,
            value: nextRaw,
            ...(srcCell.style ? { style: srcCell.style } : {}),
          };
        }
      }
    }

    return {
      ...sheet,
      rowCount: nextRowCount,
      colCount: nextColCount,
      cells: nextCells,
    };
  });
}

export function computeSelectionStats(
  sheet: SheetData,
  sel: SelectionRange,
): { count: number; numericCount: number; sum: number; avg: number } {
  const { minRow, maxRow, minCol, maxCol } = normalizeSelection(sel);
  // Cap scan if user selects giant region
  const rowCap = Math.min(maxRow, minRow + 500);
  const colCap = Math.min(maxCol, minCol + 100);
  let count = 0;
  let numericCount = 0;
  let sum = 0;

  for (let r = minRow; r <= rowCap; r += 1) {
    for (let c = minCol; c <= colCap; c += 1) {
      const cell = sheet.cells[cellKey(r, c)];
      if (!cell || (cell.raw === "" && cell.value === "")) continue;
      count += 1;
      if (!isFormulaError(cell.value)) {
        const num = coerceNumeric(cell.value);
        if (num !== null) {
          numericCount += 1;
          sum += num;
        }
      }
    }
  }

  return {
    count,
    numericCount,
    sum,
    avg: numericCount > 0 ? sum / numericCount : 0,
  };
}

export type BorderPreset = "none" | "all" | "outer" | "bottom" | "bottom_double" | "top_bottom";

export function applyBorderPreset(
  wb: WorkbookData,
  sheetIdx: number,
  sel: SelectionRange,
  preset: BorderPreset,
): WorkbookData {
  const { minRow, maxRow, minCol, maxCol } = normalizeSelection(sel);
  return updateActiveSheet(
    wb,
    sheetIdx,
    (sheet) => {
      const nextCells = { ...sheet.cells };
      for (let r = minRow; r <= maxRow; r += 1) {
        for (let c = minCol; c <= maxCol; c += 1) {
          const key = cellKey(r, c);
          const existing: CellData = nextCells[key] ?? { raw: "", value: "" };
          let border: BorderSpec | undefined;
          if (preset === "all") {
            border = { top: true, right: true, bottom: true, left: true };
          } else if (preset === "outer") {
            border = {
              top: r === minRow,
              bottom: r === maxRow,
              left: c === minCol,
              right: c === maxCol,
            };
          } else if (preset === "bottom") {
            border = { bottom: true };
          } else if (preset === "bottom_double") {
            border = { bottom: true, style: "double" };
          } else if (preset === "top_bottom") {
            border = { top: true, bottom: true };
          }

          const mergedStyle = cleanStyle({ ...(existing.style ?? {}), border });
          if (existing.raw === "" && !mergedStyle) {
            delete nextCells[key];
          } else {
            nextCells[key] = {
              ...existing,
              ...(mergedStyle ? { style: mergedStyle } : { style: undefined }),
            };
          }
        }
      }
      return { ...sheet, cells: nextCells };
    },
    false,
  );
}

export function recomputeAutoFilterHiddenRows(sheet: SheetData): number[] {
  const af = sheet.autoFilterRange;
  const colFilters = sheet.columnFilters;
  if (!af || !colFilters || Object.keys(colFilters).length === 0) {
    return [];
  }
  const hidden: number[] = [];
  for (let r = af.startRow + 1; r <= af.endRow; r += 1) {
    let visible = true;
    for (const [colKey, allowedList] of Object.entries(colFilters)) {
      const c = Number.parseInt(colKey, 10);
      if (Number.isNaN(c)) continue;
      const cell = sheet.cells[cellKey(r, c)];
      const display = cell ? formatDisplayValue(cell.value, cell.style?.numberFormat) : "";
      if (!allowedList.includes(display)) {
        visible = false;
        break;
      }
    }
    if (!visible) hidden.push(r);
  }
  return hidden;
}

export function detectFilterRange(sheet: SheetData, sel: SelectionRange): MergeRange {
  const norm = normalizeSelection(sel);
  if (norm.maxRow > norm.minRow) {
    return {
      startRow: norm.minRow,
      startCol: norm.minCol,
      endRow: norm.maxRow,
      endCol: norm.maxCol,
    };
  }
  // Auto-detect contiguous populated block starting at norm.minRow
  let endRow = norm.minRow;
  let minCol = norm.minCol;
  let maxCol = norm.maxCol;
  for (const key of Object.keys(sheet.cells)) {
    const coord = parseCellKey(key);
    if (!coord) continue;
    const cell = sheet.cells[key];
    if (!cell || (cell.raw === "" && cell.value === "")) continue;
    if (coord.row >= norm.minRow) {
      endRow = Math.max(endRow, coord.row);
      minCol = Math.min(minCol, coord.col);
      maxCol = Math.max(maxCol, coord.col);
    }
  }
  return {
    startRow: norm.minRow,
    startCol: minCol,
    endRow: Math.max(norm.minRow + 1, endRow),
    endCol: Math.max(minCol, maxCol),
  };
}

export function toggleSheetAutoFilter(
  wb: WorkbookData,
  sheetIdx: number,
  sel: SelectionRange,
): WorkbookData {
  return updateActiveSheet(
    wb,
    sheetIdx,
    (sheet) => {
      if (sheet.autoFilterRange) {
        return {
          ...sheet,
          autoFilterRange: null,
          columnFilters: undefined,
          hiddenRows: [],
        };
      }
      const detected = detectFilterRange(sheet, sel);
      return {
        ...sheet,
        autoFilterRange: detected,
        columnFilters: {},
        hiddenRows: [],
      };
    },
    false,
  );
}

export function setColumnFilterValues(
  wb: WorkbookData,
  sheetIdx: number,
  col: number,
  allowedValues: string[] | null,
): WorkbookData {
  return updateActiveSheet(
    wb,
    sheetIdx,
    (sheet) => {
      const nextFilters = { ...(sheet.columnFilters ?? {}) };
      if (allowedValues === null) {
        delete nextFilters[String(col)];
      } else {
        nextFilters[String(col)] = allowedValues;
      }
      const nextSheet: SheetData = {
        ...sheet,
        columnFilters: nextFilters,
      };
      nextSheet.hiddenRows = recomputeAutoFilterHiddenRows(nextSheet);
      return nextSheet;
    },
    false,
  );
}

export function applyQuickFilterAndSort(
  wb: WorkbookData,
  sheetIdx: number,
  options: { query: string; filterCol: number | null; sortCol: number | null; sortAsc: boolean },
): { workbook: WorkbookData; active: boolean; matchedRows: number; totalRows: number } {
  const sheet = wb.sheets[sheetIdx];
  if (!sheet) {
    return { workbook: wb, active: false, matchedRows: 0, totalRows: 0 };
  }

  let maxDataRow = 0;
  let maxDataCol = 0;
  for (const [k, cell] of Object.entries(sheet.cells)) {
    if (!cell || (cell.raw === "" && cell.value === "")) continue;
    const coord = parseCellKey(k);
    if (!coord) continue;
    maxDataRow = Math.max(maxDataRow, coord.row);
    maxDataCol = Math.max(maxDataCol, coord.col);
  }

  let nextWb = wb;
  if (options.sortCol !== null && maxDataRow >= 1) {
    nextWb = sortSelectionByColumn(
      nextWb,
      sheetIdx,
      {
        anchor: { row: 1, col: 0 },
        focus: { row: maxDataRow, col: maxDataCol },
      },
      options.sortAsc,
      options.sortCol,
    );
  }

  const trimmed = options.query.trim().toLowerCase();
  const nextSheet = nextWb.sheets[sheetIdx] ?? sheet;
  const totalDataRows = Math.max(0, maxDataRow);

  if (!trimmed) {
    const clearedWb = updateActiveSheet(
      nextWb,
      sheetIdx,
      (s) => ({ ...s, hiddenRows: [] }),
      options.sortCol !== null,
    );
    return {
      workbook: clearedWb,
      active: options.sortCol !== null,
      matchedRows: maxDataRow + 1,
      totalRows: maxDataRow + 1,
    };
  }

  const hidden: number[] = [];
  let matchedData = 0;
  for (let r = 1; r <= maxDataRow; r += 1) {
    const startC = options.filterCol !== null ? options.filterCol : 0;
    const endC = options.filterCol !== null ? options.filterCol : maxDataCol;
    let rowMatch = false;
    for (let c = startC; c <= endC; c += 1) {
      const cell = nextSheet.cells[cellKey(r, c)];
      if (!cell) continue;
      const disp = formatDisplayValue(cell.value, cell.style?.numberFormat).toLowerCase();
      const raw = (cell.raw ?? "").toLowerCase();
      if (disp.includes(trimmed) || raw.includes(trimmed)) {
        rowMatch = true;
        break;
      }
    }
    if (rowMatch) {
      matchedData += 1;
    } else {
      hidden.push(r);
    }
  }

  const filteredWb = updateActiveSheet(
    nextWb,
    sheetIdx,
    (s) => ({ ...s, hiddenRows: hidden }),
    options.sortCol !== null,
  );
  return {
    workbook: filteredWb,
    active: true,
    matchedRows: 1 + matchedData,
    totalRows: 1 + totalDataRows,
  };
}

export function evaluateConditionalStyle(
  rules: ConditionalRule[] | undefined,
  row: number,
  col: number,
  value: CellScalar,
): { backgroundColor?: string; color?: string } | null {
  if (!rules || rules.length === 0) return null;
  for (const rule of rules) {
    const r = rule.range;
    if (row < r.startRow || row > r.endRow || col < r.startCol || col > r.endCol) {
      continue;
    }
    if (value === "" || value === undefined || value === null) continue;

    let matched = false;
    if (rule.operator === "contains") {
      matched = String(value).toLowerCase().includes(rule.value1.toLowerCase());
    } else if (rule.operator === "equals") {
      const nVal = coerceNumeric(value);
      const n1 = coerceNumeric(rule.value1);
      if (nVal !== null && n1 !== null) matched = nVal === n1;
      else matched = String(value).toLowerCase() === rule.value1.toLowerCase();
    } else {
      const nVal = coerceNumeric(value);
      const n1 = coerceNumeric(rule.value1);
      if (nVal !== null && n1 !== null) {
        if (rule.operator === "gt") matched = nVal > n1;
        else if (rule.operator === "lt") matched = nVal < n1;
        else if (rule.operator === "between") {
          const n2 = coerceNumeric(rule.value2 ?? "");
          if (n2 !== null) {
            const lo = Math.min(n1, n2);
            const hi = Math.max(n1, n2);
            matched = nVal >= lo && nVal <= hi;
          }
        }
      }
    }

    if (matched) {
      return {
        backgroundColor: rule.backgroundColor,
        ...(rule.color ? { color: rule.color } : {}),
      };
    }
  }
  return null;
}
