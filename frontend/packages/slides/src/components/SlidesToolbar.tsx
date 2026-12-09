import type { StarterTemplate } from "@deskforge/core-ui";
import { SLIDE_THEMES } from "../themes";
import type {
  AlignOperation,
  DeckFooterConfig,
  ListStyle,
  ShapeKind,
  SlideElement,
  SlideLayoutPreset,
  SlideTransition,
  TextAlign,
  TextVerticalAlign,
} from "../types";

interface SlidesToolbarProps {
  hasBridge: boolean;
  saving: boolean;
  exportingPdf: boolean;
  canUndo: boolean;
  canRedo: boolean;
  templates: StarterTemplate[];
  slideBackground: string;
  slideTransition: SlideTransition;
  footer?: DeckFooterConfig;
  selectedElements: SlideElement[];
  systemFonts: string[];
  onNewWindow: () => void;
  onNewFromTemplate: (tplId: string) => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onExportPdf: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onAddSlide: (preset: SlideLayoutPreset) => void;
  onChangeSlideBackground: (color: string) => void;
  onChangeSlideTransition: (tr: SlideTransition) => void;
  onApplyDeckTheme: (themeId: string) => void;
  onToggleSlideNumbers: () => void;
  onChangeFooterText: (text: string) => void;
  onAddTextBox: () => void;
  onAddShape: (kind: ShapeKind) => void;
  onAddTable: () => void;
  onAddImage: () => void;
  onOpenGridSorter: () => void;
  onUpdateSelectedElement: (patch: Partial<SlideElement>) => void;
  onMutateTable: (act: "addRow" | "deleteRow" | "addCol" | "deleteCol" | "toggleHeader") => void;
  onAlignSelected: (op: AlignOperation) => void;
  onReorderSelected: (dir: "forward" | "backward") => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onStartPresent: () => void;
}

const DEFAULT_FONTS = ["Inter", "Ubuntu", "Georgia", "DejaVu Sans", "DejaVu Serif", "Monospace"];
const FONT_SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 44, 56, 72];

export function SlidesToolbar({
  hasBridge,
  saving,
  exportingPdf,
  canUndo,
  canRedo,
  templates,
  slideBackground,
  slideTransition,
  footer,
  selectedElements,
  systemFonts,
  onNewWindow,
  onNewFromTemplate,
  onOpen,
  onSave,
  onSaveAs,
  onExportPdf,
  onUndo,
  onRedo,
  onAddSlide,
  onChangeSlideBackground,
  onChangeSlideTransition,
  onApplyDeckTheme,
  onToggleSlideNumbers,
  onChangeFooterText,
  onAddTextBox,
  onAddShape,
  onAddTable,
  onAddImage,
  onOpenGridSorter,
  onUpdateSelectedElement,
  onMutateTable,
  onAlignSelected,
  onReorderSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onStartPresent,
}: SlidesToolbarProps) {
  const fontOptions = systemFonts.length > 0 ? systemFonts : DEFAULT_FONTS;
  const primary = selectedElements.length === 1 ? selectedElements[0] : null;
  const textEl = primary && (primary.type === "text" || primary.type === "shape") ? primary : null;
  const tableEl = primary && primary.type === "table" ? primary : null;

  return (
    <div className="df-slides-toolbar-wrap">
      <div className="df-slides-toolbar" role="toolbar" aria-label="Presentation main tools">
        <div className="df-toolbar-group">
          <button type="button" className="df-tool-btn" disabled={!hasBridge} onClick={onNewWindow}>
            New
          </button>
          {templates.length > 0 && (
            <select
              className="df-tool-select"
              aria-label="New from template"
              value=""
              disabled={!hasBridge}
              onChange={(e) => {
                if (e.target.value) onNewFromTemplate(e.target.value);
              }}
            >
              <option value="">Templates...</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <button type="button" className="df-tool-btn" disabled={!hasBridge} onClick={onOpen}>
            Open
          </button>
          <button
            type="button"
            className="df-tool-btn df-tool-btn-primary"
            disabled={!hasBridge || saving}
            onClick={onSave}
          >
            {saving ? "Saving..." : "Save"}
          </button>
          <button type="button" className="df-tool-btn" disabled={!hasBridge || saving} onClick={onSaveAs}>
            Save As
          </button>
          <button type="button" className="df-tool-btn" disabled={!hasBridge || exportingPdf} onClick={onExportPdf}>
            {exportingPdf ? "Exporting..." : "PDF"}
          </button>
        </div>

        <div className="df-toolbar-group">
          <button type="button" className="df-tool-btn" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl+Z)">
            Undo
          </button>
          <button type="button" className="df-tool-btn" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl+Y)">
            Redo
          </button>
        </div>

        <div className="df-toolbar-group">
          <select
            className="df-tool-select"
            aria-label="Insert slide with layout"
            value=""
            onChange={(e) => {
              if (e.target.value) onAddSlide(e.target.value as SlideLayoutPreset);
            }}
          >
            <option value="">+ Slide...</option>
            <option value="titleContent">Title & Content</option>
            <option value="title">Title Slide</option>
            <option value="twoColumn">Two Columns</option>
            <option value="blank">Blank Slide</option>
          </select>

          <select
            className="df-tool-select"
            aria-label="Deck theme preset"
            value=""
            onChange={(e) => {
              if (e.target.value) onApplyDeckTheme(e.target.value);
            }}
          >
            <option value="">Theme...</option>
            {SLIDE_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <label className="df-color-chip" title="Slide background color">
            <span>Bg</span>
            <input
              type="color"
              value={slideBackground}
              onChange={(e) => onChangeSlideBackground(e.target.value)}
            />
          </label>

          <select
            className="df-tool-select"
            aria-label="Slide transition"
            title="Slide transition in Present mode"
            value={slideTransition}
            onChange={(e) => onChangeSlideTransition(e.target.value as SlideTransition)}
          >
            <option value="none">No Transition</option>
            <option value="fade">Fade</option>
            <option value="slide">Slide</option>
            <option value="zoom">Zoom</option>
          </select>
        </div>

        <div className="df-toolbar-group">
          <button type="button" className="df-tool-btn" onClick={onAddTextBox}>
            + Text
          </button>
          <select
            className="df-tool-select"
            aria-label="Insert shape"
            value=""
            onChange={(e) => {
              if (e.target.value) onAddShape(e.target.value as ShapeKind);
            }}
          >
            <option value="">+ Shape...</option>
            <option value="rect">Rectangle</option>
            <option value="rounded">Rounded Card</option>
            <option value="ellipse">Circle / Oval</option>
            <option value="triangle">Triangle</option>
            <option value="arrow">Arrow</option>
            <option value="diamond">Diamond</option>
            <option value="star">Star</option>
            <option value="line">Line</option>
          </select>
          <button type="button" className="df-tool-btn" onClick={onAddTable}>
            + Table
          </button>
          <button type="button" className="df-tool-btn" disabled={!hasBridge} onClick={onAddImage}>
            + Image
          </button>
        </div>

        <div className="df-toolbar-group">
          <button type="button" className="df-tool-btn" onClick={onOpenGridSorter}>
            Grid View
          </button>
          <button
            type="button"
            className={`df-tool-btn ${footer?.showSlideNumber ? "is-active" : ""}`}
            title="Toggle slide numbers in footer"
            onClick={onToggleSlideNumbers}
          >
            #
          </button>
          <input
            type="text"
            className="df-footer-input"
            placeholder="Slide footer..."
            aria-label="Deck footer text"
            value={footer?.text ?? ""}
            onChange={(e) => onChangeFooterText(e.target.value)}
          />
        </div>

        <div className="df-toolbar-group df-toolbar-present">
          <button
            type="button"
            className="df-tool-btn df-tool-btn-primary"
            title="Start Slideshow (F5)"
            onClick={onStartPresent}
          >
            Present (F5)
          </button>
        </div>
      </div>

      {selectedElements.length > 0 && (
        <div className="df-slides-subtoolbar" role="toolbar" aria-label="Selected object formatting">
          {textEl && (
            <>
              <select
                className="df-tool-select"
                aria-label="Font family"
                value={textEl.fontFamily}
                onChange={(e) => onUpdateSelectedElement({ fontFamily: e.target.value })}
              >
                {fontOptions.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <select
                className="df-tool-select"
                aria-label="Font size"
                value={textEl.fontSize}
                onChange={(e) => onUpdateSelectedElement({ fontSize: Number(e.target.value) })}
              >
                {FONT_SIZES.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}px
                  </option>
                ))}
              </select>

              <button
                type="button"
                className={`df-tool-btn ${textEl.bold ? "is-active" : ""}`}
                onClick={() => onUpdateSelectedElement({ bold: !textEl.bold })}
              >
                <b>B</b>
              </button>
              <button
                type="button"
                className={`df-tool-btn ${textEl.italic ? "is-active" : ""}`}
                onClick={() => onUpdateSelectedElement({ italic: !textEl.italic })}
              >
                <i>I</i>
              </button>
              <button
                type="button"
                className={`df-tool-btn ${textEl.underline ? "is-active" : ""}`}
                onClick={() => onUpdateSelectedElement({ underline: !textEl.underline })}
              >
                <u>U</u>
              </button>

              <select
                className="df-tool-select"
                aria-label="Horizontal alignment"
                value={textEl.align}
                onChange={(e) => onUpdateSelectedElement({ align: e.target.value as TextAlign })}
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>

              <select
                className="df-tool-select"
                aria-label="Vertical alignment"
                value={textEl.valign ?? (textEl.type === "shape" ? "middle" : "top")}
                onChange={(e) => onUpdateSelectedElement({ valign: e.target.value as TextVerticalAlign })}
              >
                <option value="top">Top</option>
                <option value="middle">Middle</option>
                <option value="bottom">Bottom</option>
              </select>

              <select
                className="df-tool-select"
                aria-label="List style"
                value={textEl.listStyle}
                onChange={(e) => onUpdateSelectedElement({ listStyle: e.target.value as ListStyle })}
              >
                <option value="none">Plain</option>
                <option value="bullet">Bullets</option>
                <option value="number">Numbered</option>
              </select>

              <label className="df-color-chip" title="Text color">
                <span>Text</span>
                <input
                  type="color"
                  value={textEl.color}
                  onChange={(e) => onUpdateSelectedElement({ color: e.target.value })}
                />
              </label>
              <label className="df-color-chip" title="Element fill">
                <span>Fill</span>
                <input
                  type="color"
                  value={textEl.fill || "#ffffff"}
                  onChange={(e) => onUpdateSelectedElement({ fill: e.target.value })}
                />
              </label>
              <label className="df-color-chip" title="Border color">
                <span>Line</span>
                <input
                  type="color"
                  value={textEl.stroke || "#1d5bd6"}
                  onChange={(e) =>
                    onUpdateSelectedElement({
                      stroke: e.target.value,
                      strokeWidth: Math.max(1, textEl.strokeWidth || 2),
                    })
                  }
                />
              </label>
            </>
          )}

          {tableEl && (
            <>
              <button type="button" className="df-tool-btn" onClick={() => onMutateTable("addRow")}>
                + Row
              </button>
              <button type="button" className="df-tool-btn" onClick={() => onMutateTable("deleteRow")}>
                - Row
              </button>
              <button type="button" className="df-tool-btn" onClick={() => onMutateTable("addCol")}>
                + Col
              </button>
              <button type="button" className="df-tool-btn" onClick={() => onMutateTable("deleteCol")}>
                - Col
              </button>
              <button
                type="button"
                className={`df-tool-btn ${tableEl.headerRow ? "is-active" : ""}`}
                onClick={() => onMutateTable("toggleHeader")}
              >
                Header Row
              </button>
              <label className="df-color-chip" title="Header fill">
                <span>Hdr</span>
                <input
                  type="color"
                  value={tableEl.headerFill}
                  onChange={(e) => onUpdateSelectedElement({ headerFill: e.target.value })}
                />
              </label>
            </>
          )}

          {primary && (
            <>
              <label className="df-range-chip" title="Opacity">
                <span>Op {Math.round((primary.opacity ?? 1) * 100)}%</span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={Math.round((primary.opacity ?? 1) * 100)}
                  onChange={(e) => onUpdateSelectedElement({ opacity: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="df-range-chip" title="Rotation degrees">
                <span>Rot {Math.round(primary.rotation ?? 0)}°</span>
                <input
                  type="number"
                  className="df-rot-input"
                  min={0}
                  max={359}
                  value={Math.round(primary.rotation ?? 0)}
                  onChange={(e) => onUpdateSelectedElement({ rotation: Number(e.target.value) || 0 })}
                />
              </label>
            </>
          )}

          <select
            className="df-tool-select"
            aria-label="Align selected elements"
            value=""
            onChange={(e) => {
              if (e.target.value) onAlignSelected(e.target.value as AlignOperation);
            }}
          >
            <option value="">Align ({selectedElements.length})...</option>
            <option value="left">Align Left</option>
            <option value="center">Align Center</option>
            <option value="right">Align Right</option>
            <option value="top">Align Top</option>
            <option value="middle">Align Middle</option>
            <option value="bottom">Align Bottom</option>
            {selectedElements.length >= 3 && <option value="distH">Distribute Horizontally</option>}
            {selectedElements.length >= 3 && <option value="distV">Distribute Vertically</option>}
          </select>

          {primary && (
            <>
              <button type="button" className="df-tool-btn" onClick={() => onReorderSelected("forward")}>
                Front
              </button>
              <button type="button" className="df-tool-btn" onClick={() => onReorderSelected("backward")}>
                Back
              </button>
            </>
          )}

          <button type="button" className="df-tool-btn" onClick={onDuplicateSelected} title="Duplicate (Ctrl+D)">
            Duplicate
          </button>
          <button type="button" className="df-tool-btn df-tool-danger" onClick={onDeleteSelected}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
