import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyTheme,
  PrivacyNoticeModal,
  type StarterTemplate,
  type ThemeMode,
  ThemeToggleButton,
  type UpdateCheckResult,
  UpdateStatusControl,
  waitForDesktopApi,
} from "@deskforge/core-ui";
import { ChartEditorModal } from "./components/ChartEditorModal";
import { ColumnFilterPopover, type FilterPopoverState } from "./components/ColumnFilterPopover";
import { ConditionalFormatModal } from "./components/ConditionalFormatModal";
import { FindReplaceBar } from "./components/FindReplaceBar";
import { FormulaBar } from "./components/FormulaBar";
import { LargeFilterBar } from "./components/LargeFilterBar";
import { SheetContextMenu, type SheetContextState } from "./components/SheetContextMenu";
import { ROW_WINDOW_SIZE, SheetGrid } from "./components/SheetGrid";
import { SheetsToolbar } from "./components/SheetsToolbar";
import { SheetTabs } from "./components/SheetTabs";
import {
  cellKey,
  formatCellRef,
  formatSelectionAddress,
  normalizeSelection,
  shiftFormulaReferences,
} from "./engine/address";
import { coerceNumeric } from "./engine/format";
import { recalculateWorkbook } from "./engine/formula";
import {
  applyBorderPreset,
  applyQuickFilterAndSort,
  applyStyleToSelection,
  autoFillCells,
  clearSelectionValues,
  computeSelectionStats,
  deleteColAt,
  deleteRowAt,
  insertColAt,
  insertRowAt,
  mergeSelection,
  setCellRaw,
  setCellsBatch,
  setColumnFilterValues,
  sortSelectionByColumn,
  toggleSheetAutoFilter,
  unmergeSelection,
} from "./engine/sheetOps";
import type {
  CellStyle,
  ChartConfig,
  ChartType,
  ConditionalRule,
  LoadProgressResult,
  LoadWorkbookResult,
  SaveWorkbookResult,
  SelectionRange,
  SheetData,
  SheetsBridgeApi,
  SheetsRecoveryDraft,
  WorkbookData,
} from "./types";

function makeBlankSheet(name: string): SheetData {
  return {
    name,
    rowCount: 100,
    colCount: 26,
    colWidths: {},
    rowHeights: {},
    frozenRows: 0,
    frozenCols: 0,
    merges: [],
    cells: {},
  };
}

const INITIAL_WORKBOOK: WorkbookData = {
  activeSheetIndex: 0,
  sheets: [makeBlankSheet("Sheet1")],
};

export function App() {
  const [api, setApi] = useState<SheetsBridgeApi | null>(null);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("Untitled.xlsx");
  const [isCsv, setIsCsv] = useState<boolean>(false);
  const [workbook, setWorkbook] = useState<WorkbookData>(INITIAL_WORKBOOK);
  const [undoStack, setUndoStack] = useState<WorkbookData[]>([]);
  const [redoStack, setRedoStack] = useState<WorkbookData[]>([]);
  const [selection, setSelection] = useState<SelectionRange>({
    anchor: { row: 0, col: 0 },
    focus: { row: 0, col: 0 },
  });
  const [editing, setEditing] = useState<boolean>(false);
  const [editDraft, setEditDraft] = useState<string>("");
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState<boolean>(false);
  const [templates, setTemplates] = useState<StarterTemplate[]>([]);
  const [recoveryDraft, setRecoveryDraft] = useState<SheetsRecoveryDraft | null>(null);
  const [contextMenu, setContextMenu] = useState<SheetContextState | null>(null);
  const [filterPopover, setFilterPopover] = useState<FilterPopoverState | null>(null);
  const [cfModalOpen, setCfModalOpen] = useState<boolean>(false);
  const [editingChart, setEditingChart] = useState<ChartConfig | null>(null);
  const [largeFilterBusy, setLargeFilterBusy] = useState<boolean>(false);
  const [largeFilterInfo, setLargeFilterInfo] = useState<{
    active: boolean;
    matchedRows: number;
    totalRows: number;
    sortCol: number | null;
    sortAsc: boolean;
  } | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [privacyModalOpen, setPrivacyModalOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [checkUpdatesEnabled, setCheckUpdatesEnabled] = useState<boolean>(true);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState<boolean>(false);
  const [loadingProgress, setLoadingProgress] = useState<LoadProgressResult | null>(null);
  const [rowWindowPage, setRowWindowPage] = useState<number>(0);
  const [jumpRowInput, setJumpRowInput] = useState<string>("");

  const apiRef = useRef<SheetsBridgeApi | null>(null);
  const workbookRef = useRef<WorkbookData>(workbook);
  workbookRef.current = workbook;
  const fetchedChunksRef = useRef<Set<string>>(new Set());
  const fetchingChunksRef = useRef<Set<string>>(new Set());

  const activeSheetIndex = Math.max(
    0,
    Math.min(workbook.activeSheetIndex, workbook.sheets.length - 1),
  );
  const activeSheet = workbook.sheets[activeSheetIndex] ?? INITIAL_WORKBOOK.sheets[0];

  const markDirty = useCallback(() => {
    setIsDirty(true);
    setStatusNotice(null);
    void apiRef.current?.set_dirty(true);
  }, []);

  const commitWorkbook = useCallback(
    (next: WorkbookData, recordUndo = true) => {
      const sheet = next.sheets[next.activeSheetIndex] ?? next.sheets[0];
      if (recordUndo && !sheet?.isLargePaged) {
        setUndoStack((prev) => [...prev.slice(-59), workbookRef.current]);
        setRedoStack([]);
      }
      setWorkbook(next);
      markDirty();
    },
    [markDirty],
  );

  const startAsyncProgressPoll = useCallback((sheetsApi: SheetsBridgeApi, name: string) => {
    setLoadingProgress({
      status: "loading",
      percent: 5,
      rows_loaded: 0,
      message: `Opening ${name}...`,
    });
    const timer = window.setInterval(() => {
      if (!sheetsApi.get_load_progress) {
        window.clearInterval(timer);
        setLoadingProgress(null);
        return;
      }
      void sheetsApi.get_load_progress().then((prog) => {
        if (prog.status === "ready" && prog.workbook) {
          window.clearInterval(timer);
          fetchedChunksRef.current = new Set(["0:0"]);
          fetchingChunksRef.current.clear();
          setRowWindowPage(0);
          setWorkbook(prog.workbook);
          setLargeFilterInfo(null);
          setUndoStack([]);
          setRedoStack([]);
          setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
          setIsDirty(false);
          setLoadingProgress(null);
        } else if (prog.status === "error") {
          window.clearInterval(timer);
          setError(prog.error || prog.message || "Failed to load spreadsheet.");
          setLoadingProgress(null);
        } else {
          setLoadingProgress(prog);
        }
      });
    }, 150);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    waitForDesktopApi().then(async (desktopApi) => {
      if (!active || !desktopApi) return;
      const sheetsApi = desktopApi as SheetsBridgeApi;
      apiRef.current = sheetsApi;
      setApi(sheetsApi);

      try {
        const [config, loaded, templateList] = await Promise.all([
          sheetsApi.get_config(),
          sheetsApi.load_workbook(),
          sheetsApi.list_templates ? sheetsApi.list_templates() : Promise.resolve([]),
        ]);
        if (!active) return;
        setTheme(config.theme);
        applyTheme(config.theme);
        setTemplates(templateList);
        setCheckUpdatesEnabled(config.check_updates ?? true);
        if (!config.privacy_notice_seen) {
          setPrivacyModalOpen(true);
        }
        setFilePath(loaded.file_path);
        setFileName(loaded.file_name);
        setIsCsv(Boolean(loaded.is_csv));
        fetchedChunksRef.current.clear();
        fetchingChunksRef.current.clear();
        setRowWindowPage(0);
        if (loaded.loading_async) {
          startAsyncProgressPoll(sheetsApi, loaded.file_name);
        } else {
          setWorkbook(recalculateWorkbook(loaded.workbook));
        }
        if (loaded.recovery_draft) {
          setRecoveryDraft(loaded.recovery_draft);
        }
        setIsDirty(false);
        if (!loaded.ok && loaded.error) {
          setError(loaded.error);
        }
        if (config.check_updates !== false && sheetsApi.check_for_updates) {
          void sheetsApi.check_for_updates(false).then((upd) => {
            if (active) setUpdateResult(upd);
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to initialize Deskforge Sheets.");
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!editing || isDirty) return;
    const orig = activeSheet.cells[cellKey(selection.anchor.row, selection.anchor.col)]?.raw ?? "";
    if (editDraft !== orig) {
      markDirty();
    }
  }, [editing, editDraft, isDirty, activeSheet.cells, selection.anchor.row, selection.anchor.col, markDirty]);

  useEffect(() => {
    if (!api || !isDirty) return;
    const timer = window.setInterval(() => {
      void api.save_recovery_draft(workbookRef.current);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [api, isDirty]);

  const activeCell = activeSheet.cells[cellKey(selection.anchor.row, selection.anchor.col)];
  const formulaDisplayText = editing ? editDraft : activeCell?.raw ?? "";
  const activeStyle: CellStyle = activeCell?.style ?? {};
  const addressLabel = formatSelectionAddress(selection);
  const normSel = normalizeSelection(selection);
  const canMerge = normSel.maxRow > normSel.minRow || normSel.maxCol > normSel.minCol;
  const hasMergeSelected = activeSheet.merges.some(
    (m) =>
      !(
        m.endRow < normSel.minRow ||
        m.startRow > normSel.maxRow ||
        m.endCol < normSel.minCol ||
        m.startCol > normSel.maxCol
      ),
  );

  const selectionStats = useMemo(
    () => computeSelectionStats(activeSheet, selection),
    [activeSheet, selection],
  );

  const syncLargeUpdates = useCallback(
    (updates: Array<{ row: number; col: number; raw: string }>) => {
      if (!activeSheet.isLargePaged || updates.length === 0) return;
      void apiRef.current?.update_large_cells?.(
        activeSheetIndex,
        updates.map((u) => ({
          row: u.row,
          col: u.col,
          raw: u.raw,
          value: u.raw,
        })),
      );
    },
    [activeSheet.isLargePaged, activeSheetIndex],
  );

  const handleClearSelection = useCallback(() => {
    if (activeSheet.isLargePaged) {
      const clearUpdates: Array<{ row: number; col: number; raw: string }> = [];
      const maxClearCells = 10000;
      for (let r = normSel.minRow; r <= normSel.maxRow && clearUpdates.length < maxClearCells; r += 1) {
        for (let c = normSel.minCol; c <= normSel.maxCol && clearUpdates.length < maxClearCells; c += 1) {
          if (activeSheet.cells[cellKey(r, c)]) {
            clearUpdates.push({ row: r, col: c, raw: "" });
          }
        }
      }
      syncLargeUpdates(clearUpdates);
    }
    commitWorkbook(clearSelectionValues(workbookRef.current, activeSheetIndex, selection));
  }, [
    activeSheet.isLargePaged,
    activeSheet.cells,
    normSel.minRow,
    normSel.maxRow,
    normSel.minCol,
    normSel.maxCol,
    syncLargeUpdates,
    commitWorkbook,
    activeSheetIndex,
    selection,
  ]);

  const moveSelection = useCallback(
    (dRow: number, dCol: number, extend = false) => {
      const base = extend ? selection.focus : selection.anchor;
      const nextRow = Math.max(0, Math.min(activeSheet.rowCount - 1, base.row + dRow));
      const nextCol = Math.max(0, Math.min(activeSheet.colCount - 1, base.col + dCol));
      const targetPage = Math.floor(nextRow / ROW_WINDOW_SIZE);
      if (targetPage !== rowWindowPage) {
        setRowWindowPage(targetPage);
      }
      if (extend) {
        setSelection({ anchor: selection.anchor, focus: { row: nextRow, col: nextCol } });
      } else {
        setSelection({ anchor: { row: nextRow, col: nextCol }, focus: { row: nextRow, col: nextCol } });
      }
    },
    [selection, activeSheet.rowCount, activeSheet.colCount, rowWindowPage],
  );

  const startEdit = useCallback(
    (row: number, col: number, initialText?: string) => {
      const existing = activeSheet.cells[cellKey(row, col)];
      setSelection({ anchor: { row, col }, focus: { row, col } });
      setEditDraft(initialText !== undefined ? initialText : existing?.raw ?? "");
      setEditing(true);
    },
    [activeSheet.cells],
  );

  const commitEdit = useCallback(
    (moveRow = 0, moveCol = 0) => {
      if (editing) {
        if (activeSheet.isLargePaged) {
          void apiRef.current?.update_large_cells?.(activeSheetIndex, [
            {
              row: selection.anchor.row,
              col: selection.anchor.col,
              raw: editDraft,
              value: editDraft,
            },
          ]);
        }
        const nextWb = setCellRaw(
          workbookRef.current,
          activeSheetIndex,
          selection.anchor.row,
          selection.anchor.col,
          editDraft,
        );
        commitWorkbook(nextWb);
        setEditing(false);
      }
      if (moveRow !== 0 || moveCol !== 0) {
        moveSelection(moveRow, moveCol, false);
      }
    },
    [editing, editDraft, activeSheet.isLargePaged, activeSheetIndex, selection.anchor.row, selection.anchor.col, commitWorkbook, moveSelection],
  );

  const cancelEdit = useCallback(() => {
    setEditing(false);
    setEditDraft(activeCell?.raw ?? "");
  }, [activeCell?.raw]);

  const applySaveResult = useCallback((result: SaveWorkbookResult) => {
    if (result.cancelled) return;
    if (!result.ok) {
      setError(result.error ?? "Failed to save spreadsheet.");
      return;
    }
    setError(null);
    if (result.file_path !== undefined) setFilePath(result.file_path);
    if (result.file_name !== undefined) setFileName(result.file_name);
    if (result.is_csv !== undefined) setIsCsv(result.is_csv);
    setIsDirty(false);
    setStatusNotice(`Saved ${result.file_name ?? "spreadsheet"}`);
  }, []);

  const handleSave = useCallback(async () => {
    if (!api || saving) return;
    if (editing) commitEdit(0, 0);
    setSaving(true);
    setError(null);
    try {
      const result = await api.save_workbook(workbookRef.current);
      applySaveResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save spreadsheet.");
    } finally {
      setSaving(false);
    }
  }, [api, saving, editing, commitEdit, applySaveResult]);

  const handleSaveAs = useCallback(async () => {
    if (!api || saving) return;
    if (editing) commitEdit(0, 0);
    setSaving(true);
    setError(null);
    try {
      const result = await api.save_workbook_as(workbookRef.current);
      applySaveResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save spreadsheet.");
    } finally {
      setSaving(false);
    }
  }, [api, saving, editing, commitEdit, applySaveResult]);

  const applyLoadedWorkbook = useCallback((loaded: LoadWorkbookResult) => {
    if (!loaded.ok) {
      setError(loaded.error ?? "Could not open spreadsheet.");
      return;
    }
    setError(null);
    setStatusNotice(null);
    setEditing(false);
    setFilePath(loaded.file_path);
    setFileName(loaded.file_name);
    setIsCsv(Boolean(loaded.is_csv));
    fetchedChunksRef.current.clear();
    fetchingChunksRef.current.clear();
    setRowWindowPage(0);
    setLargeFilterInfo(null);
    if (loaded.loading_async && apiRef.current) {
      startAsyncProgressPoll(apiRef.current, loaded.file_name);
      return;
    }
    setWorkbook(recalculateWorkbook(loaded.workbook));
    setUndoStack([]);
    setRedoStack([]);
    setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
    setRecoveryDraft(loaded.recovery_draft ?? null);
    setIsDirty(false);
  }, [startAsyncProgressPoll]);

  const handleApplyLargeView = useCallback(
    async (query: string, filterCol: number | null, sortCol: number | null, sortAsc: boolean) => {
      if (!activeSheet.isLargePaged) {
        const res = applyQuickFilterAndSort(workbookRef.current, activeSheetIndex, {
          query,
          filterCol,
          sortCol,
          sortAsc,
        });
        commitWorkbook(res.workbook, sortCol !== null);
        if (res.active) {
          setLargeFilterInfo({
            active: true,
            matchedRows: res.matchedRows,
            totalRows: res.totalRows,
            sortCol,
            sortAsc,
          });
        } else {
          setLargeFilterInfo(null);
        }
        return;
      }

      const sheetsApi = apiRef.current;
      if (!sheetsApi?.apply_large_view) return;
      setLargeFilterBusy(true);
      try {
        const res = await sheetsApi.apply_large_view(
          activeSheetIndex,
          query,
          filterCol,
          sortCol,
          sortAsc,
        );
        if (!res.ok) return;
        fetchedChunksRef.current = new Set(["0:0"]);
        fetchingChunksRef.current.clear();
        setRowWindowPage(0);
        setSelection({ anchor: { row: 0, col: selection.anchor.col }, focus: { row: 0, col: selection.anchor.col } });
        setWorkbook((prev) => ({
          ...prev,
          sheets: prev.sheets.map((s, idx) =>
            idx === activeSheetIndex
              ? {
                  ...s,
                  rowCount: res.rowCount ?? s.rowCount,
                  cells: res.cells ?? s.cells,
                }
              : s,
          ),
        }));
        if (res.active) {
          setLargeFilterInfo({
            active: true,
            matchedRows: res.matchedRows ?? 0,
            totalRows: res.totalRows ?? activeSheet.rowCount,
            sortCol,
            sortAsc,
          });
        } else {
          setLargeFilterInfo(null);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to filter or sort spreadsheet.");
      } finally {
        setLargeFilterBusy(false);
      }
    },
    [activeSheetIndex, activeSheet.isLargePaged, activeSheet.rowCount, commitWorkbook, selection.anchor.col],
  );

  const handleVisibleRowsChange = useCallback(
    (startRow: number, endRow: number) => {
      const sheet = workbookRef.current.sheets[activeSheetIndex];
      const desktopApi = apiRef.current;
      if (!sheet?.isLargePaged || !desktopApi?.fetch_sheet_rows) return;

      const CHUNK = 300;
      const firstChunk = Math.floor(startRow / CHUNK);
      const lastChunk = Math.floor(endRow / CHUNK);

      for (let cIdx = firstChunk; cIdx <= lastChunk; cIdx += 1) {
        const cacheKey = `${activeSheetIndex}:${cIdx}`;
        if (fetchedChunksRef.current.has(cacheKey) || fetchingChunksRef.current.has(cacheKey)) {
          continue;
        }
        fetchingChunksRef.current.add(cacheKey);
        const cStart = cIdx * CHUNK;
        const cEnd = cStart + CHUNK - 1;
        void desktopApi
          .fetch_sheet_rows(activeSheetIndex, cStart, cEnd)
          .then((rowsMap) => {
            fetchedChunksRef.current.add(cacheKey);
            fetchingChunksRef.current.delete(cacheKey);
            if (!rowsMap || Object.keys(rowsMap).length === 0) return;
            setWorkbook((prev) => {
              const curSheet = prev.sheets[activeSheetIndex];
              if (!curSheet) return prev;
              let nextCells = { ...curSheet.cells, ...rowsMap };
              // Cap JS memory cache on giant workbooks around ~25k cell entries
              const allKeys = Object.keys(nextCells);
              if (allKeys.length > 30000) {
                const pruned: typeof nextCells = {};
                const keepMin = Math.max(0, startRow - 1200);
                const keepMax = endRow + 1200;
                for (const k of allKeys) {
                  const rowPart = Number.parseInt(k.split(",")[0], 10);
                  if (rowPart < curSheet.frozenRows || (rowPart >= keepMin && rowPart <= keepMax)) {
                    pruned[k] = nextCells[k];
                  }
                }
                nextCells = pruned;
                fetchedChunksRef.current.clear();
                for (let ck = firstChunk; ck <= lastChunk; ck += 1) {
                  fetchedChunksRef.current.add(`${activeSheetIndex}:${ck}`);
                }
              }
              return {
                ...prev,
                sheets: prev.sheets.map((s, idx) =>
                  idx === activeSheetIndex ? { ...s, cells: nextCells } : s,
                ),
              };
            });
          })
          .catch(() => {
            fetchingChunksRef.current.delete(cacheKey);
          });
      }
    },
    [activeSheetIndex],
  );

  const navigateToCell = useCallback(
    (row: number, col: number) => {
      const clampedR = Math.max(0, Math.min(activeSheet.rowCount - 1, row));
      const clampedC = Math.max(0, Math.min(activeSheet.colCount - 1, col));
      const targetPage = Math.floor(clampedR / ROW_WINDOW_SIZE);
      setRowWindowPage(targetPage);
      setSelection({ anchor: { row: clampedR, col: clampedC }, focus: { row: clampedR, col: clampedC } });
    },
    [activeSheet.rowCount, activeSheet.colCount],
  );

  const handleOpen = useCallback(async () => {
    if (!api) return;
    const chosen = await api.open_file_dialog([
      "Spreadsheets (*.xlsx;*.csv)",
      "Excel Workbooks (*.xlsx)",
      "CSV Files (*.csv)",
    ]);
    if (!chosen) return;

    if (filePath === null) {
      if (isDirty && !window.confirm("Replace unsaved edits in this window with the selected file?")) {
        await api.open_app("sheets", chosen);
        return;
      }
      const loaded = await api.open_file_in_window(chosen);
      applyLoadedWorkbook(loaded);
      return;
    }

    await api.open_app("sheets", chosen);
  }, [api, filePath, isDirty, applyLoadedWorkbook]);

  const handleExportPdf = useCallback(async () => {
    if (!api || exportingPdf) return;
    setExportingPdf(true);
    setError(null);
    try {
      const res = await api.export_pdf();
      if (!res.cancelled) {
        if (!res.ok) setError(res.error ?? "Failed to export PDF.");
        else if (res.file_name) setStatusNotice(`Exported PDF: ${res.file_name}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export PDF.");
    } finally {
      setExportingPdf(false);
    }
  }, [api, exportingPdf]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-59), workbookRef.current]);
    setWorkbook(prev);
    markDirty();
  }, [undoStack, markDirty]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-59), workbookRef.current]);
    setWorkbook(next);
    markDirty();
  }, [redoStack, markDirty]);

  const handleCopy = useCallback(async () => {
    const lines: string[] = [];
    for (let r = normSel.minRow; r <= normSel.maxRow; r += 1) {
      const cols: string[] = [];
      for (let c = normSel.minCol; c <= normSel.maxCol; c += 1) {
        const cell = activeSheet.cells[cellKey(r, c)];
        cols.push(cell?.raw ?? "");
      }
      lines.push(cols.join("\t"));
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
    } catch {
      setError("Clipboard copy failed. Try using keyboard Ctrl+C.");
    }
  }, [normSel, activeSheet.cells]);

  const handleCut = useCallback(async () => {
    await handleCopy();
    handleClearSelection();
  }, [handleCopy, handleClearSelection]);

  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      const rows = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
      if (rows.length > 1 && rows[rows.length - 1] === "") rows.pop();
      const updates: Array<{ row: number; col: number; raw: string }> = [];
      rows.forEach((line, rOff) => {
        line.split("\t").forEach((val, cOff) => {
          const targetRow = selection.anchor.row + rOff;
          const targetCol = selection.anchor.col + cOff;
          const adjusted = val.startsWith("=") ? shiftFormulaReferences(val, rOff, cOff) : val;
          updates.push({ row: targetRow, col: targetCol, raw: adjusted });
        });
      });
      syncLargeUpdates(updates);
      commitWorkbook(setCellsBatch(workbookRef.current, activeSheetIndex, updates));
    } catch {
      setError("Clipboard paste was blocked. Paste inside the formula bar or cell.");
    }
  }, [selection.anchor.row, selection.anchor.col, syncLargeUpdates, commitWorkbook, activeSheetIndex]);

  const handleAutoSum = useCallback(() => {
    const { row, col } = selection.anchor;
    let startR = row - 1;
    while (startR >= 0 && coerceNumeric(activeSheet.cells[cellKey(startR, col)]?.value ?? "") !== null) {
      startR -= 1;
    }
    startR += 1;

    if (startR < row) {
      const formula = `=SUM(${formatCellRef(startR, col)}:${formatCellRef(row - 1, col)})`;
      commitWorkbook(setCellRaw(workbookRef.current, activeSheetIndex, row, col, formula));
      return;
    }

    let startC = col - 1;
    while (startC >= 0 && coerceNumeric(activeSheet.cells[cellKey(row, startC)]?.value ?? "") !== null) {
      startC -= 1;
    }
    startC += 1;
    if (startC < col) {
      const formula = `=SUM(${formatCellRef(row, startC)}:${formatCellRef(row, col - 1)})`;
      commitWorkbook(setCellRaw(workbookRef.current, activeSheetIndex, row, col, formula));
      return;
    }

    startEdit(row, col, "=SUM()");
  }, [selection.anchor, activeSheet.cells, commitWorkbook, activeSheetIndex, startEdit]);

  // Global keyboard shortcuts & spreadsheet navigation
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const inTextControl =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");

      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        if (key === "s" && event.shiftKey) {
          event.preventDefault();
          void handleSaveAs();
          return;
        }
        if (key === "s") {
          event.preventDefault();
          void handleSave();
          return;
        }
        if (key === "o") {
          event.preventDefault();
          void handleOpen();
          return;
        }
        if (key === "n") {
          event.preventDefault();
          void api?.open_app("sheets");
          return;
        }
        if (key === "f") {
          event.preventDefault();
          setFindOpen(true);
          return;
        }
        if (key === "z" && event.shiftKey && !inTextControl) {
          event.preventDefault();
          handleRedo();
          return;
        }
        if (key === "y" && !inTextControl) {
          event.preventDefault();
          handleRedo();
          return;
        }
        if (key === "z" && !inTextControl) {
          event.preventDefault();
          handleUndo();
          return;
        }
        if (key === "c" && !inTextControl) {
          event.preventDefault();
          void handleCopy();
          return;
        }
        if (key === "x" && !inTextControl) {
          event.preventDefault();
          void handleCut();
          return;
        }
        if (key === "v" && !inTextControl) {
          event.preventDefault();
          void handlePaste();
          return;
        }
        if (!inTextControl && (key === "b" || key === "i" || key === "u")) {
          event.preventDefault();
          if (key === "b") {
            commitWorkbook(applyStyleToSelection(workbookRef.current, activeSheetIndex, selection, { bold: !activeStyle.bold }));
          } else if (key === "i") {
            commitWorkbook(applyStyleToSelection(workbookRef.current, activeSheetIndex, selection, { italic: !activeStyle.italic }));
          } else {
            commitWorkbook(applyStyleToSelection(workbookRef.current, activeSheetIndex, selection, { underline: !activeStyle.underline }));
          }
          return;
        }
      }

      if (editing || inTextControl) return;

      if (event.key === "ArrowUp") {
        event.preventDefault();
        moveSelection(-1, 0, event.shiftKey);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        moveSelection(1, 0, event.shiftKey);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveSelection(0, -1, event.shiftKey);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        moveSelection(0, 1, event.shiftKey);
      } else if (event.key === "Tab") {
        event.preventDefault();
        moveSelection(0, event.shiftKey ? -1 : 1, false);
      } else if (event.key === "Enter") {
        event.preventDefault();
        moveSelection(event.shiftKey ? -1 : 1, 0, false);
      } else if (event.key === "F2") {
        event.preventDefault();
        startEdit(selection.anchor.row, selection.anchor.col);
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        handleClearSelection();
      } else if (
        event.key.length === 1 &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault();
        startEdit(selection.anchor.row, selection.anchor.col, event.key);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    api,
    editing,
    handleSave,
    handleSaveAs,
    handleOpen,
    handleUndo,
    handleRedo,
    handleCopy,
    handleCut,
    handlePaste,
    handleClearSelection,
    moveSelection,
    startEdit,
    selection,
    activeSheetIndex,
    activeStyle.bold,
    activeStyle.italic,
    activeStyle.underline,
    commitWorkbook,
  ]);

  function handleAddSheet() {
    let idx = workbook.sheets.length + 1;
    const names = new Set(workbook.sheets.map((s) => s.name));
    while (names.has(`Sheet${idx}`)) idx += 1;
    const nextSheets = [...workbook.sheets, makeBlankSheet(`Sheet${idx}`)];
    commitWorkbook({
      activeSheetIndex: nextSheets.length - 1,
      sheets: nextSheets,
    });
    setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
  }

  function handleDuplicateSheet(idx: number) {
    const src = workbook.sheets[idx];
    if (!src) return;
    const copyName = `${src.name.slice(0, 26)} (2)`;
    const cloned: SheetData = JSON.parse(JSON.stringify(src)) as SheetData;
    cloned.name = copyName;
    const nextSheets = [
      ...workbook.sheets.slice(0, idx + 1),
      cloned,
      ...workbook.sheets.slice(idx + 1),
    ];
    commitWorkbook(recalculateWorkbook({ activeSheetIndex: idx + 1, sheets: nextSheets }));
  }

  function handleRenameSheet(idx: number, nextName: string) {
    const nextSheets = workbook.sheets.map((s, i) => (i === idx ? { ...s, name: nextName } : s));
    commitWorkbook(recalculateWorkbook({ ...workbook, sheets: nextSheets }));
  }

  function handleDeleteSheet(idx: number) {
    if (workbook.sheets.length <= 1) return;
    const nextSheets = workbook.sheets.filter((_, i) => i !== idx);
    commitWorkbook(
      recalculateWorkbook({
        activeSheetIndex: Math.max(0, Math.min(idx, nextSheets.length - 1)),
        sheets: nextSheets,
      }),
    );
  }

  return (
    <div className="df-sheets">
      <header className="df-sheets-header">
        <div className="df-sheets-titlebar">
          <span className="df-app-tag">Deskforge Sheets</span>
          <span className="df-doc-name">
            {isDirty ? `*${fileName}` : fileName}
          </span>
          <div className="df-titlebar-right">
            <ThemeToggleButton
              theme={theme}
              onToggle={(nextTheme) => {
                setTheme(nextTheme);
                applyTheme(nextTheme);
                void api?.set_theme(nextTheme);
              }}
            />
            <UpdateStatusControl
              update={updateResult}
              checking={checkingUpdates}
              onCheckNow={() => {
                if (!api?.check_for_updates || checkingUpdates) return;
                setCheckingUpdates(true);
                void api
                  .check_for_updates(true)
                  .then((res) => setUpdateResult(res))
                  .finally(() => setCheckingUpdates(false));
              }}
              onOpenUrl={(url) => void api?.open_external_url?.(url)}
            />
            <span className="df-doc-status">
              {statusNotice
                ? statusNotice
                : isCsv
                  ? "CSV mode (values saved locally)"
                  : isDirty
                    ? "Unsaved changes"
                    : "Saved locally"}
            </span>
          </div>
        </div>

        <SheetsToolbar
          hasBridge={Boolean(api)}
          saving={saving}
          exportingPdf={exportingPdf}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          activeStyle={activeStyle}
          isFrozenRows={activeSheet.frozenRows > 0}
          isFrozenCols={activeSheet.frozenCols > 0}
          hasFilter={Boolean(activeSheet.autoFilterRange)}
          hasMergeSelected={hasMergeSelected}
          canMerge={canMerge}
          findOpen={findOpen}
          templates={templates}
          onNewWindow={() => void api?.open_app("sheets")}
          onNewFromTemplate={(tplId) => void api?.open_app("sheets", null, tplId)}
          onOpen={() => void handleOpen()}
          onSave={() => void handleSave()}
          onSaveAs={() => void handleSaveAs()}
          onExportPdf={() => void handleExportPdf()}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onApplyStyle={(patch) =>
            commitWorkbook(applyStyleToSelection(workbookRef.current, activeSheetIndex, selection, patch))
          }
          onApplyBorder={(preset) =>
            commitWorkbook(applyBorderPreset(workbookRef.current, activeSheetIndex, selection, preset))
          }
          onToggleMerge={() => {
            if (hasMergeSelected) {
              commitWorkbook(unmergeSelection(workbookRef.current, activeSheetIndex, selection));
            } else {
              commitWorkbook(mergeSelection(workbookRef.current, activeSheetIndex, selection));
            }
          }}
          onToggleFreezeRow={() => {
            const nextFrozen = activeSheet.frozenRows > 0 ? 0 : 1;
            const nextSheets = workbook.sheets.map((s, idx) =>
              idx === activeSheetIndex ? { ...s, frozenRows: nextFrozen } : s,
            );
            commitWorkbook({ ...workbook, sheets: nextSheets }, false);
          }}
          onToggleFreezeCol={() => {
            const nextFrozen = activeSheet.frozenCols > 0 ? 0 : 1;
            const nextSheets = workbook.sheets.map((s, idx) =>
              idx === activeSheetIndex ? { ...s, frozenCols: nextFrozen } : s,
            );
            commitWorkbook({ ...workbook, sheets: nextSheets }, false);
          }}
          onToggleFilter={() =>
            commitWorkbook(toggleSheetAutoFilter(workbookRef.current, activeSheetIndex, selection), false)
          }
          onInsertChart={(cType: ChartType) => {
            const rangeStr =
              normSel.maxRow > normSel.minRow
                ? `${formatCellRef(normSel.minRow, normSel.minCol)}:${formatCellRef(normSel.maxRow, normSel.maxCol)}`
                : "A1:C5";
            const newChart: ChartConfig = {
              id: `chart_${Date.now()}`,
              type: cType,
              title: `${cType.charAt(0).toUpperCase() + cType.slice(1)} Chart`,
              dataRange: rangeStr,
              x: 340 + ((activeSheet.charts?.length ?? 0) % 3) * 32,
              y: 52 + ((activeSheet.charts?.length ?? 0) % 3) * 32,
              width: 380,
              height: 250,
            };
            const nextSheets = workbook.sheets.map((s, idx) =>
              idx === activeSheetIndex ? { ...s, charts: [...(s.charts ?? []), newChart] } : s,
            );
            commitWorkbook({ ...workbook, sheets: nextSheets });
            setEditingChart(newChart);
          }}
          onOpenConditionalFormat={() => setCfModalOpen(true)}
          onSortAsc={() => {
            if (activeSheet.isLargePaged) {
              void handleApplyLargeView("", null, selection.anchor.col, true);
              return;
            }
            commitWorkbook(sortSelectionByColumn(workbookRef.current, activeSheetIndex, selection, true));
          }}
          onSortDesc={() => {
            if (activeSheet.isLargePaged) {
              void handleApplyLargeView("", null, selection.anchor.col, false);
              return;
            }
            commitWorkbook(sortSelectionByColumn(workbookRef.current, activeSheetIndex, selection, false));
          }}
          onInsertRow={() =>
            commitWorkbook(insertRowAt(workbookRef.current, activeSheetIndex, normSel.minRow))
          }
          onInsertCol={() =>
            commitWorkbook(insertColAt(workbookRef.current, activeSheetIndex, normSel.minCol))
          }
          onToggleFind={() => setFindOpen((prev) => !prev)}
        />

        <FormulaBar
          addressLabel={addressLabel}
          formulaText={formulaDisplayText}
          editingFormula={editing}
          onStartEdit={() => {
            if (!editing) {
              startEdit(selection.anchor.row, selection.anchor.col);
            }
          }}
          onChangeFormula={(val) => {
            if (!editing) setEditing(true);
            setEditDraft(val);
          }}
          onCommitFormula={() => commitEdit(1, 0)}
          onCancelFormula={cancelEdit}
          onNavigateRef={navigateToCell}
          onAutoSum={handleAutoSum}
        />

        <FindReplaceBar
          open={findOpen}
          sheet={activeSheet}
          onSelectCell={navigateToCell}
          onSearchRemote={(query) =>
            apiRef.current?.find_in_large_sheet?.(activeSheetIndex, query) ?? Promise.resolve([])
          }
          onReplaceCell={(r, c, nextRaw) => {
            syncLargeUpdates([{ row: r, col: c, raw: nextRaw }]);
            commitWorkbook(setCellRaw(workbookRef.current, activeSheetIndex, r, c, nextRaw));
          }}
          onReplaceBatch={(updates) => {
            syncLargeUpdates(updates);
            commitWorkbook(setCellsBatch(workbookRef.current, activeSheetIndex, updates));
          }}
          onClose={() => setFindOpen(false)}
        />

        <LargeFilterBar
          sheet={activeSheet}
          activeCol={selection.anchor.col}
          activeFilterInfo={largeFilterInfo}
          busy={largeFilterBusy}
          onApply={(q, fCol, sCol, sAsc) => void handleApplyLargeView(q, fCol, sCol, sAsc)}
          onClear={() => void handleApplyLargeView("", null, null, true)}
        />

        {recoveryDraft && (
          <div className="df-recovery-banner" role="status">
            <span>
              An unsaved recovery draft was found from{" "}
              {new Date(recoveryDraft.saved_at * 1000).toLocaleString()}.
            </span>
            <div className="df-recovery-actions">
              <button
                type="button"
                className="df-tool-btn df-tool-btn-primary"
                onClick={() => {
                  setWorkbook(recalculateWorkbook(recoveryDraft.workbook));
                  setRecoveryDraft(null);
                  markDirty();
                }}
              >
                Restore Draft
              </button>
              <button
                type="button"
                className="df-tool-btn"
                onClick={() => {
                  void api?.discard_recovery_draft(recoveryDraft.key);
                  setRecoveryDraft(null);
                }}
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="df-sheets-error" role="alert">
            <span>{error}</span>
            <button type="button" className="df-error-dismiss" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        )}
      </header>

      <main className="df-sheets-main">
        {loadingProgress && (
          <div className="df-loader-overlay" role="status" aria-live="polite">
            <div className="df-loader-card">
              <div className="df-loader-title">
                <span>{loadingProgress.message || "Loading spreadsheet..."}</span>
                <span>{Math.max(0, Math.min(100, loadingProgress.percent))}%</span>
              </div>
              <div className="df-loader-bar-track">
                <div
                  className="df-loader-bar-fill"
                  style={{ width: `${Math.max(2, Math.min(100, loadingProgress.percent))}%` }}
                />
              </div>
            </div>
          </div>
        )}
        <SheetGrid
          sheet={activeSheet}
          selection={selection}
          editing={editing}
          editDraft={editDraft}
          zoom={zoom}
          rowWindowOffset={rowWindowPage * ROW_WINDOW_SIZE}
          rowWindowLimit={ROW_WINDOW_SIZE}
          onVisibleRowsChange={handleVisibleRowsChange}
          onSelectRange={setSelection}
          onStartEdit={startEdit}
          onChangeEditDraft={setEditDraft}
          onCommitEdit={commitEdit}
          onCancelEdit={cancelEdit}
          onResizeCol={(col, widthPx) => {
            const nextSheets = workbook.sheets.map((s, idx) =>
              idx === activeSheetIndex
                ? { ...s, colWidths: { ...s.colWidths, [String(col)]: widthPx } }
                : s,
            );
            commitWorkbook({ ...workbook, sheets: nextSheets }, false);
          }}
          onResizeRow={(row, heightPx) => {
            const nextSheets = workbook.sheets.map((s, idx) =>
              idx === activeSheetIndex
                ? { ...s, rowHeights: { ...s.rowHeights, [String(row)]: heightPx } }
                : s,
            );
            commitWorkbook({ ...workbook, sheets: nextSheets }, false);
          }}
          onAutoFill={(targetEndRow, targetEndCol) =>
            commitWorkbook(
              autoFillCells(workbookRef.current, activeSheetIndex, selection, targetEndRow, targetEndCol),
            )
          }
          onOpenFilter={(col, x, y) => setFilterPopover({ col, x, y })}
          onUpdateChart={(updated) => {
            const nextSheets = workbook.sheets.map((s, idx) =>
              idx === activeSheetIndex
                ? { ...s, charts: (s.charts ?? []).map((c) => (c.id === updated.id ? updated : c)) }
                : s,
            );
            commitWorkbook({ ...workbook, sheets: nextSheets }, false);
          }}
          onEditChart={(chart) => setEditingChart(chart)}
          onDeleteChart={(chartId) => {
            const nextSheets = workbook.sheets.map((s, idx) =>
              idx === activeSheetIndex
                ? { ...s, charts: (s.charts ?? []).filter((c) => c.id !== chartId) }
                : s,
            );
            commitWorkbook({ ...workbook, sheets: nextSheets });
          }}
          onContextMenu={(x, y, row, col) => setContextMenu({ x, y, row, col })}
        />
      </main>

      <ColumnFilterPopover
        sheet={activeSheet}
        state={filterPopover}
        onSortCol={(col, asc) => {
          const af = activeSheet.autoFilterRange;
          if (!af) return;
          commitWorkbook(
            sortSelectionByColumn(
              workbookRef.current,
              activeSheetIndex,
              {
                anchor: { row: af.startRow + 1, col: af.startCol },
                focus: { row: af.endRow, col: af.endCol },
              },
              asc,
              col,
            ),
          );
        }}
        onApplyFilter={(col, allowed) =>
          commitWorkbook(setColumnFilterValues(workbookRef.current, activeSheetIndex, col, allowed), false)
        }
        onClose={() => setFilterPopover(null)}
      />

      <ConditionalFormatModal
        open={cfModalOpen}
        selectionRange={{
          startRow: normSel.minRow,
          startCol: normSel.minCol,
          endRow: normSel.maxRow,
          endCol: normSel.maxCol,
        }}
        rules={activeSheet.conditionalRules ?? []}
        onAddRule={(rule: ConditionalRule) => {
          const nextSheets = workbook.sheets.map((s, idx) =>
            idx === activeSheetIndex
              ? { ...s, conditionalRules: [...(s.conditionalRules ?? []), rule] }
              : s,
          );
          commitWorkbook({ ...workbook, sheets: nextSheets });
        }}
        onDeleteRule={(ruleId) => {
          const nextSheets = workbook.sheets.map((s, idx) =>
            idx === activeSheetIndex
              ? {
                  ...s,
                  conditionalRules: (s.conditionalRules ?? []).filter((r) => r.id !== ruleId),
                }
              : s,
          );
          commitWorkbook({ ...workbook, sheets: nextSheets });
        }}
        onClose={() => setCfModalOpen(false)}
      />

      <ChartEditorModal
        chart={editingChart}
        sheet={activeSheet}
        selectionRangeText={
          normSel.maxRow > normSel.minRow
            ? `${formatCellRef(normSel.minRow, normSel.minCol)}:${formatCellRef(normSel.maxRow, normSel.maxCol)}`
            : editingChart?.dataRange ?? "A1:C5"
        }
        onSave={(updated) => {
          const nextSheets = workbook.sheets.map((s, idx) =>
            idx === activeSheetIndex
              ? { ...s, charts: (s.charts ?? []).map((c) => (c.id === updated.id ? updated : c)) }
              : s,
          );
          commitWorkbook({ ...workbook, sheets: nextSheets });
        }}
        onDelete={(chartId) => {
          const nextSheets = workbook.sheets.map((s, idx) =>
            idx === activeSheetIndex
              ? { ...s, charts: (s.charts ?? []).filter((c) => c.id !== chartId) }
              : s,
          );
          commitWorkbook({ ...workbook, sheets: nextSheets });
        }}
        onClose={() => setEditingChart(null)}
      />

      <PrivacyNoticeModal
        open={privacyModalOpen}
        defaultCheckUpdates={checkUpdatesEnabled}
        onConfirm={(allowUpdates) => {
          setPrivacyModalOpen(false);
          setCheckUpdatesEnabled(allowUpdates);
          void api?.set_check_updates?.(allowUpdates);
          void api?.acknowledge_privacy_notice?.();
          if (allowUpdates && api?.check_for_updates) {
            void api.check_for_updates(true).then((res) => setUpdateResult(res));
          }
        }}
      />

      <SheetTabs
        sheets={workbook.sheets}
        activeIndex={activeSheetIndex}
        onSelectSheet={(idx) => {
          if (editing) commitEdit(0, 0);
          fetchedChunksRef.current.clear();
          fetchingChunksRef.current.clear();
          setRowWindowPage(0);
          setLargeFilterInfo(null);
          setWorkbook((prev) => ({ ...prev, activeSheetIndex: idx }));
          setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
        }}
        onAddSheet={handleAddSheet}
        onRenameSheet={handleRenameSheet}
        onDuplicateSheet={handleDuplicateSheet}
        onDeleteSheet={handleDeleteSheet}
      />

      <SheetContextMenu
        menu={contextMenu}
        hasMergeSelected={hasMergeSelected}
        canMerge={canMerge}
        onClose={() => setContextMenu(null)}
        onCut={() => void handleCut()}
        onCopy={() => void handleCopy()}
        onPaste={() => void handlePaste()}
        onClear={handleClearSelection}
        onInsertRow={() =>
          commitWorkbook(insertRowAt(workbookRef.current, activeSheetIndex, normSel.minRow))
        }
        onDeleteRow={() =>
          commitWorkbook(deleteRowAt(workbookRef.current, activeSheetIndex, normSel.minRow))
        }
        onInsertCol={() =>
          commitWorkbook(insertColAt(workbookRef.current, activeSheetIndex, normSel.minCol))
        }
        onDeleteCol={() =>
          commitWorkbook(deleteColAt(workbookRef.current, activeSheetIndex, normSel.minCol))
        }
        onToggleMerge={() => {
          if (hasMergeSelected) {
            commitWorkbook(unmergeSelection(workbookRef.current, activeSheetIndex, selection));
          } else {
            commitWorkbook(mergeSelection(workbookRef.current, activeSheetIndex, selection));
          }
        }}
      />

      <footer className="df-sheets-statusbar">
        <div className="df-statusbar-stats">
          <span>
            {activeSheet.rowCount.toLocaleString()} rows × {activeSheet.colCount} cols
          </span>
          {activeSheet.rowCount > ROW_WINDOW_SIZE && (
            <div className="df-row-pager" aria-label="Row page navigation">
              <button
                type="button"
                className="df-status-btn"
                disabled={rowWindowPage === 0}
                onClick={() => {
                  const nextPage = Math.max(0, rowWindowPage - 1);
                  setRowWindowPage(nextPage);
                  navigateToCell(nextPage * ROW_WINDOW_SIZE, selection.anchor.col);
                }}
              >
                ‹ Prev
              </button>
              <span className="df-row-pager-label">
                Rows {(rowWindowPage * ROW_WINDOW_SIZE + 1).toLocaleString()}–
                {Math.min(
                  activeSheet.rowCount,
                  (rowWindowPage + 1) * ROW_WINDOW_SIZE,
                ).toLocaleString()}{" "}
                (Page {rowWindowPage + 1}/
                {Math.ceil(activeSheet.rowCount / ROW_WINDOW_SIZE)})
              </span>
              <button
                type="button"
                className="df-status-btn"
                disabled={(rowWindowPage + 1) * ROW_WINDOW_SIZE >= activeSheet.rowCount}
                onClick={() => {
                  const maxPage = Math.max(0, Math.ceil(activeSheet.rowCount / ROW_WINDOW_SIZE) - 1);
                  const nextPage = Math.min(maxPage, rowWindowPage + 1);
                  setRowWindowPage(nextPage);
                  navigateToCell(nextPage * ROW_WINDOW_SIZE, selection.anchor.col);
                }}
              >
                Next ›
              </button>
              <form
                className="df-goto-row-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number.parseInt(jumpRowInput.replace(/,/g, "").trim(), 10);
                  if (!Number.isFinite(parsed) || parsed < 1) return;
                  const targetRow = Math.min(activeSheet.rowCount - 1, parsed - 1);
                  navigateToCell(targetRow, selection.anchor.col);
                  setJumpRowInput("");
                }}
              >
                <input
                  type="text"
                  className="df-goto-row-input"
                  placeholder="Go to row #"
                  aria-label="Go to row number"
                  value={jumpRowInput}
                  onChange={(e) => setJumpRowInput(e.target.value)}
                />
              </form>
            </div>
          )}
          {selectionStats.count > 0 && (
            <>
              <span>Count: {selectionStats.count}</span>
              {selectionStats.numericCount > 0 && (
                <>
                  <span>
                    Sum:{" "}
                    {Number(selectionStats.sum.toFixed(6)).toLocaleString()}
                  </span>
                  <span>
                    Avg:{" "}
                    {Number(selectionStats.avg.toFixed(4)).toLocaleString()}
                  </span>
                </>
              )}
            </>
          )}
        </div>

        <span className="df-sheets-path">{filePath ?? "Unsaved workbook"}</span>

        <div className="df-statusbar-zoom" aria-label="Sheet zoom">
          <button
            type="button"
            className="df-status-btn"
            disabled={zoom <= 0.75}
            onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.1) * 100) / 100))}
          >
            −
          </button>
          <button type="button" className="df-status-btn" onClick={() => setZoom(1)}>
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="df-status-btn"
            disabled={zoom >= 1.5}
            onClick={() => setZoom((z) => Math.min(1.5, Math.round((z + 0.1) * 100) / 100))}
          >
            +
          </button>
        </div>
      </footer>
    </div>
  );
}
