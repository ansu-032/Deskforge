import type { PywebviewApi } from "@deskforge/core-ui";

export type ShapeKind =
  | "rect"
  | "rounded"
  | "ellipse"
  | "triangle"
  | "arrow"
  | "diamond"
  | "star"
  | "line";

export type TextAlign = "left" | "center" | "right";
export type TextVerticalAlign = "top" | "middle" | "bottom";
export type ListStyle = "none" | "bullet" | "number";
export type SlideLayoutPreset = "title" | "titleContent" | "twoColumn" | "blank";
export type SlideTransition = "none" | "fade" | "slide" | "zoom";
export type AlignOperation =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom"
  | "distH"
  | "distV";

export interface SlideElementBase {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  opacity?: number;
}

export interface TextBoxPadding {
  l: number;
  r: number;
  t: number;
  b: number;
}

export interface RichTextRun {
  text: string;
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
}

export interface RichParagraph {
  align?: TextAlign;
  listStyle?: ListStyle;
  runs: RichTextRun[];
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
  valign?: TextVerticalAlign;
  listStyle: ListStyle;
  fill?: string;
  fillGradient?: string;
  stroke?: string;
  strokeWidth?: number;
  padding?: TextBoxPadding;
  richParagraphs?: RichParagraph[];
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
  valign?: TextVerticalAlign;
  listStyle: ListStyle;
  fill: string;
  fillGradient?: string;
  stroke: string;
  strokeWidth: number;
  padding?: TextBoxPadding;
  richParagraphs?: RichParagraph[];
}

export interface ImageElement extends SlideElementBase {
  type: "image";
  src: string;
  alt: string;
}

export interface TableElement extends SlideElementBase {
  type: "table";
  rows: string[][];
  headerRow: boolean;
  headerFill: string;
  fill: string;
  stroke: string;
  color: string;
  fontSize: number;
}

export type SlideElement = TextElement | ShapeElement | ImageElement | TableElement;

export interface SlideData {
  id: string;
  background: string;
  backgroundGradient?: string;
  notes: string;
  transition?: SlideTransition;
  elements: SlideElement[];
}

export interface DeckFooterConfig {
  showSlideNumber: boolean;
  text: string;
  color: string;
}

export interface DeckData {
  width: number;
  height: number;
  activeSlideIndex: number;
  footer?: DeckFooterConfig;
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
