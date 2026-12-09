import type { PywebviewApi, StarterTemplate } from "@deskforge/core-ui";

export type NumberFormatKind =
  | "auto"
  | "number"
  | "currency_usd"
  | "currency_inr"
  | "percent"
  | "date"
  | "text";

export type CellAlign = "left" | "center" | "right";

export type BorderStyleKind = "thin" | "medium" | "double";

export interface BorderSpec {
  top?: boolean;
  right?: boolean;
  bottom?: boolean;
  left?: boolean;
  style?: BorderStyleKind;
  color?: string;
}

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
  textAlign?: CellAlign;
  wrapText?: boolean;
  numberFormat?: NumberFormatKind;
  border?: BorderSpec;
}

export type CellScalar = string | number | boolean;

export interface CellData {
  raw: string;
  value: CellScalar;
  style?: CellStyle;
}

export interface MergeRange {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export type ChartType = "bar" | "line" | "pie";

export interface ChartConfig {
  id: string;
  type: ChartType;
  title: string;
  dataRange: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ConditionalOperator = "gt" | "lt" | "between" | "equals" | "contains";

export interface ConditionalRule {
  id: string;
  range: MergeRange;
  operator: ConditionalOperator;
  value1: string;
  value2?: string;
  backgroundColor: string;
  color?: string;
}

export interface SheetData {
  name: string;
  rowCount: number;
  colCount: number;
  colWidths: Record<string, number>;
  rowHeights: Record<string, number>;
  frozenRows: number;
  frozenCols: number;
  merges: MergeRange[];
  autoFilterRange?: MergeRange | null;
  hiddenRows?: number[];
  columnFilters?: Record<string, string[]>;
  charts?: ChartConfig[];
  conditionalRules?: ConditionalRule[];
  isLargePaged?: boolean;
  cells: Record<string, CellData>;
}

export interface WorkbookData {
  activeSheetIndex: number;
  sheets: SheetData[];
}

export interface CellCoord {
  row: number;
  col: number;
}

export interface SelectionRange {
  anchor: CellCoord;
  focus: CellCoord;
}

export interface SheetsRecoveryDraft {
  app_id?: string;
  key: string;
  file_path: string | null;
  file_name: string;
  saved_at: number;
  workbook: WorkbookData;
}

export interface LoadWorkbookResult {
  ok: boolean;
  loading_async?: boolean;
  is_large?: boolean;
  error?: string;
  file_path: string | null;
  file_name: string;
  is_csv?: boolean;
  workbook: WorkbookData;
  recovery_draft?: SheetsRecoveryDraft | null;
}

export interface LoadProgressResult {
  status: "idle" | "loading" | "ready" | "error";
  percent: number;
  rows_loaded: number;
  message: string;
  error?: string | null;
  workbook?: WorkbookData;
}

export interface SaveWorkbookResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  file_path?: string;
  file_name?: string;
  is_csv?: boolean;
}

export interface ExportPdfResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  file_path?: string;
  file_name?: string;
}

export interface SheetsBridgeApi extends PywebviewApi {
  load_workbook(): Promise<LoadWorkbookResult>;
  open_file_in_window(file_path: string): Promise<LoadWorkbookResult>;
  get_load_progress?: () => Promise<LoadProgressResult>;
  fetch_sheet_rows?: (sheetIdx: number, startRow: number, endRow: number) => Promise<Record<string, CellData>>;
  update_large_cells?: (
    sheetIdx: number,
    updates: Array<{ row: number; col: number; raw: string; value: CellScalar }>,
  ) => Promise<boolean>;
  find_in_large_sheet?: (sheetIdx: number, query: string) => Promise<Array<{ row: number; col: number }>>;
  apply_large_view?: (
    sheetIdx: number,
    query: string,
    filterCol: number | null,
    sortCol: number | null,
    sortAsc: boolean,
  ) => Promise<{
    ok: boolean;
    active?: boolean;
    rowCount?: number;
    matchedRows?: number;
    totalRows?: number;
    cells?: Record<string, CellData>;
  }>;
  list_templates?: () => Promise<StarterTemplate[]>;
  save_workbook(workbook_json: WorkbookData): Promise<SaveWorkbookResult>;
  save_workbook_as(workbook_json: WorkbookData): Promise<SaveWorkbookResult>;
  export_pdf(): Promise<ExportPdfResult>;
  set_dirty(dirty: boolean): Promise<boolean>;
  save_recovery_draft(workbook_json: WorkbookData): Promise<boolean>;
  discard_recovery_draft(draft_key?: string | null): Promise<boolean>;
}
