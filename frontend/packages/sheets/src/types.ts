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

export interface SheetData {
  name: string;
  rowCount: number;
  colCount: number;
  colWidths: Record<string, number>;
  rowHeights: Record<string, number>;
  frozenRows: number;
  frozenCols: number;
  merges: MergeRange[];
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
  error?: string;
  file_path: string | null;
  file_name: string;
  is_csv?: boolean;
  workbook: WorkbookData;
  recovery_draft?: SheetsRecoveryDraft | null;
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
  list_templates?: () => Promise<StarterTemplate[]>;
  save_workbook(workbook_json: WorkbookData): Promise<SaveWorkbookResult>;
  save_workbook_as(workbook_json: WorkbookData): Promise<SaveWorkbookResult>;
  export_pdf(): Promise<ExportPdfResult>;
  set_dirty(dirty: boolean): Promise<boolean>;
  save_recovery_draft(workbook_json: WorkbookData): Promise<boolean>;
  discard_recovery_draft(draft_key?: string | null): Promise<boolean>;
}
