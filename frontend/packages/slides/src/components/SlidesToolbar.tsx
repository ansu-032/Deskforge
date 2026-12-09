import type { StarterTemplate } from "@deskforge/core-ui";
import type {
  ListStyle,
  ShapeKind,
  SlideElement,
  SlideLayoutPreset,
  TextAlign,
} from "../types";

interface SlidesToolbarProps {
  hasBridge: boolean;
  saving: boolean;
  exportingPdf: boolean;
  canUndo: boolean;
  canRedo: boolean;
  templates: StarterTemplate[];
  slideBackground: string;
  selectedElement: SlideElement | null;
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
  onAddTextBox: () => void;
  onAddShape: (kind: ShapeKind) => void;
  onAddImage: () => void;
  onUpdateSelectedElement: (patch: Partial<SlideElement>) => void;
  onReorderSelected: (dir: "forward" | "backward") => void;
  onDeleteSelected: () => void;
  onStartPresent: () => void;
}

const DEFAULT_FONTS = ["Inter", "Ubuntu", "Georgia", "DejaVu Sans", "DejaVu Serif", "Monospace"];
const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 36, 44, 56, 72];

export function SlidesToolbar({
  hasBridge,
  saving,
  exportingPdf,
  canUndo,
  canRedo,
  templates,
  slideBackground,
  selectedElement,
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
  onAddTextBox,
  onAddShape,
  onAddImage,
  onUpdateSelectedElement,
  onReorderSelected,
  onDeleteSelected,
  onStartPresent,
}: SlidesToolbarProps) {
  const fontOptions = systemFonts.length > 0 ? systemFonts : DEFAULT_FONTS;
  const textEl = selectedElement && selectedElement.type !== "image" ? selectedElement : null;

  return (
    <div className="df-slides-toolbar" role="toolbar" aria-label="Presentation formatting tools">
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
          <option value="">+ Slide Layout...</option>
          <option value="titleContent">Title & Content</option>
          <option value="title">Title Slide</option>
          <option value="twoColumn">Two Columns</option>
          <option value="blank">Blank Slide</option>
        </select>

        <label className="df-color-chip" title="Slide background color">
          <span>Slide Bg</span>
          <input
            type="color"
            value={slideBackground}
            onChange={(e) => onChangeSlideBackground(e.target.value)}
          />
        </label>
      </div>

      <div className="df-toolbar-group">
        <button type="button" className="df-tool-btn" onClick={onAddTextBox}>
          + Text
        </button>
        <button type="button" className="df-tool-btn" onClick={() => onAddShape("rect")}>
          + Box
        </button>
        <button type="button" className="df-tool-btn" onClick={() => onAddShape("rounded")}>
          + Card
        </button>
        <button type="button" className="df-tool-btn" onClick={() => onAddShape("ellipse")}>
          + Circle
        </button>
        <button type="button" className="df-tool-btn" disabled={!hasBridge} onClick={onAddImage}>
          + Image
        </button>
      </div>

      {textEl && (
        <div className="df-toolbar-group">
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
            aria-label="Text alignment"
            value={textEl.align}
            onChange={(e) => onUpdateSelectedElement({ align: e.target.value as TextAlign })}
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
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
        </div>
      )}

      {selectedElement && (
        <div className="df-toolbar-group">
          <button type="button" className="df-tool-btn" onClick={() => onReorderSelected("forward")}>
            Front
          </button>
          <button type="button" className="df-tool-btn" onClick={() => onReorderSelected("backward")}>
            Back
          </button>
          <button type="button" className="df-tool-btn df-tool-danger" onClick={onDeleteSelected}>
            Delete
          </button>
        </div>
      )}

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
  );
}
