import type { Editor } from "@tiptap/react";
import type {
  ImageAlign,
  ImageFilter,
  ImageFitMode,
  ImagePlacement,
  RichImageAttrs,
} from "../extensions/richImage";

interface ImageBarProps {
  editor: Editor | null;
  hasBridge: boolean;
  onReplaceImage: () => void;
}

const FILTERS: ReadonlyArray<{ value: ImageFilter; label: string }> = [
  { value: "none", label: "Original" },
  { value: "grayscale", label: "Grayscale" },
  { value: "sepia", label: "Sepia" },
  { value: "contrast", label: "Contrast" },
  { value: "bright", label: "Bright" },
  { value: "vintage", label: "Vintage" },
];

export function ImageBar({ editor, hasBridge, onReplaceImage }: ImageBarProps) {
  if (!editor || !editor.isActive("richImage")) {
    return null;
  }

  const attrs = editor.getAttributes("richImage") as Partial<RichImageAttrs>;
  const zoom = typeof attrs.zoom === "number" ? attrs.zoom : 1;
  const widthPx = typeof attrs.widthPx === "number" ? attrs.widthPx : 420;
  const filter: ImageFilter = attrs.filter ?? "none";
  const fitMode: ImageFitMode = attrs.fitMode ?? "contain";
  const placement: ImagePlacement = attrs.placement ?? "inline";
  const align: ImageAlign = attrs.align ?? "center";
  const bgOpacity = typeof attrs.bgOpacity === "number" ? attrs.bgOpacity : 0.25;

  function patch(next: Partial<RichImageAttrs>) {
    editor?.chain().focus().updateAttributes("richImage", next).run();
  }

  function applyAspectCrop(ratio: number | null) {
    if (ratio === null) {
      patch({ heightPx: null, fitMode: "contain", zoom: 1, panX: 50, panY: 50 });
      return;
    }
    const baseWidth = placement === "cover" ? 642 : widthPx;
    patch({
      heightPx: Math.max(48, Math.round(baseWidth / ratio)),
      fitMode: "cover",
    });
  }

  return (
    <div className="df-table-bar df-image-bar" role="toolbar" aria-label="Image formatting">
      <span className="df-table-bar-label">Image:</span>

      <button
        type="button"
        className={`df-tool-btn ${placement === "inline" ? "is-active" : ""}`}
        onClick={() => patch({ placement: "inline" })}
      >
        Inline
      </button>
      <button
        type="button"
        className={`df-tool-btn ${placement === "cover" ? "is-active" : ""}`}
        title="Full-width cover banner"
        onClick={() =>
          patch({
            placement: "cover",
            fitMode: "cover",
            heightPx: attrs.heightPx ?? 240,
          })
        }
      >
        Cover
      </button>
      <button
        type="button"
        className={`df-tool-btn ${placement === "background" ? "is-active" : ""}`}
        title="Use as page background behind text"
        onClick={() =>
          patch({
            placement: "background",
            fitMode: "cover",
          })
        }
      >
        Background
      </button>

      <span className="df-tool-divider" />

      {placement === "inline" && (
        <>
          <button
            type="button"
            className={`df-tool-btn ${align === "left" ? "is-active" : ""}`}
            onClick={() => patch({ align: "left" })}
          >
            Left
          </button>
          <button
            type="button"
            className={`df-tool-btn ${align === "center" ? "is-active" : ""}`}
            onClick={() => patch({ align: "center" })}
          >
            Center
          </button>
          <button
            type="button"
            className={`df-tool-btn ${align === "right" ? "is-active" : ""}`}
            onClick={() => patch({ align: "right" })}
          >
            Right
          </button>
          <span className="df-tool-divider" />
        </>
      )}

      {placement === "background" && (
        <>
          <label className="df-img-slider-label">
            <span>Opacity {Math.round(bgOpacity * 100)}%</span>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={Math.round(bgOpacity * 100)}
              onChange={(event) =>
                patch({ bgOpacity: Number(event.target.value) / 100 })
              }
            />
          </label>
          <span className="df-tool-divider" />
        </>
      )}

      <button
        type="button"
        className="df-tool-btn"
        disabled={zoom <= 1}
        title="Zoom out"
        onClick={() => patch({ zoom: Math.max(1, Math.round((zoom - 0.15) * 100) / 100) })}
      >
        Zoom −
      </button>
      <span className="df-img-zoom-readout">{Math.round(zoom * 100)}%</span>
      <button
        type="button"
        className="df-tool-btn"
        disabled={zoom >= 3}
        title="Zoom in (drag image to pan crop)"
        onClick={() => patch({ zoom: Math.min(3, Math.round((zoom + 0.15) * 100) / 100) })}
      >
        Zoom +
      </button>

      <span className="df-tool-divider" />

      <button
        type="button"
        className={`df-tool-btn ${fitMode === "cover" ? "is-active" : ""}`}
        title="Toggle crop-to-fill (drag image to pan)"
        onClick={() =>
          patch({
            fitMode: fitMode === "cover" ? "contain" : "cover",
            heightPx:
              fitMode === "contain" && !attrs.heightPx
                ? Math.round((placement === "cover" ? 642 : widthPx) * 0.6)
                : attrs.heightPx ?? null,
          })
        }
      >
        Crop
      </button>
      <button type="button" className="df-tool-btn" onClick={() => applyAspectCrop(16 / 9)}>
        16:9
      </button>
      <button type="button" className="df-tool-btn" onClick={() => applyAspectCrop(4 / 3)}>
        4:3
      </button>
      <button type="button" className="df-tool-btn" onClick={() => applyAspectCrop(1)}>
        1:1
      </button>
      <button type="button" className="df-tool-btn" onClick={() => applyAspectCrop(null)}>
        Reset
      </button>

      <span className="df-tool-divider" />

      <div className="df-img-filter-group" role="group" aria-label="Image filters">
        {FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            className={`df-tool-btn ${filter === item.value ? "is-active" : ""}`}
            onClick={() => patch({ filter: item.value })}
          >
            {item.label}
          </button>
        ))}
      </div>

      <span className="df-tool-divider" />

      <button
        type="button"
        className="df-tool-btn"
        disabled={!hasBridge}
        onClick={onReplaceImage}
      >
        Replace
      </button>
      <button
        type="button"
        className="df-tool-btn df-tool-btn-danger"
        onClick={() => editor.chain().focus().deleteSelection().run()}
      >
        Delete
      </button>
    </div>
  );
}
