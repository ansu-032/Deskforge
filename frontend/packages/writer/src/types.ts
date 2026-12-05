import type { JSONContent } from "@tiptap/react";
import type { PywebviewApi } from "@deskforge/core-ui";

export interface LoadDocumentResult {
  ok: boolean;
  error?: string;
  file_path: string | null;
  file_name: string;
  doc: JSONContent;
}

export interface SaveDocumentResult {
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
  save_document(doc_json: JSONContent): Promise<SaveDocumentResult>;
  save_document_as(doc_json: JSONContent): Promise<SaveDocumentResult>;
  set_dirty(dirty: boolean): Promise<boolean>;
  pick_image_file(): Promise<PickImageResult>;
  open_external_url(url: string): Promise<boolean>;
}
