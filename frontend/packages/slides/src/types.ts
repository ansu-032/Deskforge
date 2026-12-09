import type { PywebviewApi } from "@deskforge/core-ui";

export type ShapeKind = "rect" | "rounded" | "ellipse";
export type TextAlign = "left" | "center" | "right";
export type ListStyle = "none" | "bullet" | "number";
export type SlideLayoutPreset = "title" | "titleContent" | "twoColumn" | "blank";

export interface SlideElementBase {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextElement extends SlideElementBase {
  type: "text";
  text: string;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  align: TextAlign;
  listStyle: ListStyle;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export interface ShapeElement extends SlideElementBase {
  type: "shape";
  shapeKind: ShapeKind;
  text: string;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  align: TextAlign;
  listStyle: ListStyle;
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export interface ImageElement extends SlideElementBase {
  type: "image";
  src: string;
  alt: string;
}

export type SlideElement = TextElement | ShapeElement | ImageElement;

export interface SlideData {
  id: string;
  background: string;
  notes: string;
  elements: SlideElement[];
}

export interface DeckData {
  width: number;
  height: number;
  activeSlideIndex: number;
  slides: SlideData[];
}

export interface SlidesRecoveryDraft {
  app_id: "slides";
  key: string;
  file_path: string | null;
  file_name: string;
  saved_at: number;
  deck: DeckData;
}

export interface LoadPresentationResult {
  ok: boolean;
  file_path: string | null;
  file_name: string;
  deck: DeckData;
  recovery_draft?: SlidesRecoveryDraft | null;
  error?: string;
}

export interface SavePresentationResult {
  ok: boolean;
  cancelled?: boolean;
  file_path?: string;
  file_name?: string;
  error?: string;
}

export interface PickImageResult {
  ok: boolean;
  cancelled?: boolean;
  name?: string;
  data_url?: string;
  error?: string;
}

export interface ExportPdfResult {
  ok: boolean;
  cancelled?: boolean;
  file_path?: string;
  file_name?: string;
  error?: string;
}

export interface SlidesBridgeApi extends PywebviewApi {
  load_presentation(): Promise<LoadPresentationResult>;
  open_file_in_window(file_path: string): Promise<LoadPresentationResult>;
  save_presentation(deck_json: DeckData): Promise<SavePresentationResult>;
  save_presentation_as(deck_json: DeckData): Promise<SavePresentationResult>;
  export_pdf(): Promise<ExportPdfResult>;
  pick_image_file(): Promise<PickImageResult>;
  set_dirty(dirty: boolean): Promise<boolean>;
  save_recovery_draft(deck_json: DeckData): Promise<boolean>;
  discard_recovery_draft(draft_key?: string | null): Promise<boolean>;
}
