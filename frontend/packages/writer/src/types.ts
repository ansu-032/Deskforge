import type { JSONContent } from "@tiptap/react";
import type { PywebviewApi, StarterTemplate } from "@deskforge/core-ui";

export type PaperSize = "A4" | "Letter" | "Legal";
export type PageOrientation = "portrait" | "landscape";

export interface PageSetup {
  paperSize: PaperSize;
  orientation: PageOrientation;
  marginTopIn: number;
  marginBottomIn: number;
  marginLeftIn: number;
  marginRightIn: number;
}

export interface HeaderFooterConfig {
  headerText: string;
  footerText: string;
  showPageNumber: boolean;
}

export interface DocDefaults {
  fontFamily?: string;
  fontSizePt?: number;
  lineHeight?: number;
  spaceAfterPt?: number;
}

export interface RecoveryDraft {
  key: string;
  file_path: string | null;
  file_name: string;
  saved_at: number;
  doc: JSONContent & {
    pageSetup?: PageSetup;
    headerFooter?: HeaderFooterConfig;
    docDefaults?: DocDefaults;
  };
}

export interface LoadDocumentResult {
  ok: boolean;
  error?: string;
  file_path: string | null;
  file_name: string;
  doc: JSONContent & {
    pageSetup?: PageSetup;
    headerFooter?: HeaderFooterConfig;
    docDefaults?: DocDefaults;
  };
  recovery_draft?: RecoveryDraft | null;
}

export interface SaveDocumentResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  file_path?: string;
  file_name?: string;
}

export interface ExportPdfResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  file_path?: string;
  file_name?: string;
}

export interface PickImageResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  name?: string;
  data_url?: string;
}

export interface WriterBridgeApi extends PywebviewApi {
  load_document(): Promise<LoadDocumentResult>;
  open_file_in_window(file_path: string): Promise<LoadDocumentResult>;
  list_templates?: () => Promise<StarterTemplate[]>;
  save_document(doc_json: JSONContent): Promise<SaveDocumentResult>;
  save_document_as(doc_json: JSONContent): Promise<SaveDocumentResult>;
  export_pdf(page_setup?: PageSetup): Promise<ExportPdfResult>;
  set_dirty(dirty: boolean): Promise<boolean>;
  save_recovery_draft(doc_json: JSONContent): Promise<boolean>;
  discard_recovery_draft(draft_key?: string | null): Promise<boolean>;
  pick_image_file(): Promise<PickImageResult>;
  open_external_url(url: string): Promise<boolean>;
}
