import { useRef, useState } from "react";
import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";

export type ImageFilter = "none" | "grayscale" | "sepia" | "contrast" | "bright" | "vintage";
export type ImageFitMode = "contain" | "cover";
export type ImagePlacement = "inline" | "cover" | "background";
export type ImageAlign = "left" | "center" | "right";

export const IMAGE_FILTER_CSS: Record<ImageFilter, string> = {
  none: "none",
  grayscale: "grayscale(100%)",
  sepia: "sepia(85%)",
  contrast: "contrast(135%)",
  bright: "brightness(118%)",
  vintage: "sepia(45%) contrast(110%) saturate(85%)",
};

export interface RichImageAttrs {
  src: string;
  alt: string;
  widthPx: number;
  heightPx: number | null;
  align: ImageAlign;
  filter: ImageFilter;
  fitMode: ImageFitMode;
  zoom: number;
  panX: number;
  panY: number;
  placement: ImagePlacement;
  bgOpacity: number;
}

type HandleDir = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const HANDLES: ReadonlyArray<{ dir: HandleDir; cursor: string }> = [
  { dir: "nw", cursor: "nwse-resize" },
  { dir: "n", cursor: "ns-resize" },
  { dir: "ne", cursor: "nesw-resize" },
  { dir: "e", cursor: "ew-resize" },
  { dir: "se", cursor: "nwse-resize" },
  { dir: "s", cursor: "ns-resize" },
  { dir: "sw", cursor: "nesw-resize" },
  { dir: "w", cursor: "ew-resize" },
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function ImageNodeView({ node, selected, updateAttributes, editor, getPos }: NodeViewProps) {
  const attrs = node.attrs as RichImageAttrs;
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [panning, setPanning] = useState(false);

  const filterKey: ImageFilter = attrs.filter in IMAGE_FILTER_CSS ? attrs.filter : "none";
  const zoom = typeof attrs.zoom === "number" ? clamp(attrs.zoom, 1, 3) : 1;
  const panX = typeof attrs.panX === "number" ? clamp(attrs.panX, 0, 100) : 50;
  const panY = typeof attrs.panY === "number" ? clamp(attrs.panY, 0, 100) : 50;
  const placement: ImagePlacement = attrs.placement || "inline";
  const fitMode: ImageFitMode = placement === "inline" ? attrs.fitMode || "contain" : "cover";
  const bgOpacity = typeof attrs.bgOpacity === "number" ? clamp(attrs.bgOpacity, 0.08, 1) : 0.25;

  function selectThisNode() {
    if (typeof getPos === "function") {
      const pos = getPos();
      if (typeof pos === "number") {
        editor.chain().focus().setNodeSelection(pos).run();
      }
    }
  }

  function startResize(dir: HandleDir, event: React.MouseEvent<HTMLDivElement>) {
    if (event.button !== 0 || !frameRef.current) return;
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const startY = event.clientY;
    const rect = frameRef.current.getBoundingClientRect();
    const startW = rect.width;
    const startH = rect.height;

    const editorContentEl = frameRef.current.closest(".df-editor-content") ?? frameRef.current.closest(".df-writer-page");
    let maxW = 642;
    if (editorContentEl) {
      const style = window.getComputedStyle(editorContentEl);
      const padL = Number.parseFloat(style.paddingLeft) || 76;
      const padR = Number.parseFloat(style.paddingRight) || 76;
      maxW = Math.max(200, editorContentEl.clientWidth - padL - padR);
    }

    function onMove(moveEvent: MouseEvent) {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      const horizontal = dir.includes("e") || dir.includes("w");
      const vertical = dir.includes("s") || dir.includes("n");

      const nextAttrs: Partial<RichImageAttrs> = {};
      if (horizontal && placement === "inline") {
        const deltaW = dir.includes("w") ? -dx : dx;
        nextAttrs.widthPx = Math.round(clamp(startW + deltaW, 64, maxW));
      }
      if (vertical) {
        const deltaH = dir.includes("n") ? -dy : dy;
        nextAttrs.heightPx = Math.round(clamp(startH + deltaH, 48, 860));
        if (placement === "inline" && !horizontal) {
          nextAttrs.fitMode = "cover";
        }
      }
      if (Object.keys(nextAttrs).length > 0) {
        updateAttributes(nextAttrs);
      }
    }

    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function startPan(event: React.MouseEvent<HTMLImageElement>) {
    const canPan = selected && (fitMode === "cover" || zoom > 1);
    if (!canPan || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const startY = event.clientY;
    const initialPanX = panX;
    const initialPanY = panY;
    setPanning(true);

    function onMove(moveEvent: MouseEvent) {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      const nextPanX = Math.round(clamp(initialPanX - dx * 0.35, 0, 100));
      const nextPanY = Math.round(clamp(initialPanY - dy * 0.35, 0, 100));
      updateAttributes({ panX: nextPanX, panY: nextPanY });
    }

    function onUp() {
      setPanning(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  const imageStyle: React.CSSProperties = {
    objectFit: fitMode,
    objectPosition: `${panX}% ${panY}%`,
    filter: IMAGE_FILTER_CSS[filterKey],
    transform: zoom !== 1 ? `scale(${zoom})` : undefined,
    transformOrigin: `${panX}% ${panY}%`,
  };

  if (placement === "background") {
    return (
      <NodeViewWrapper className="df-image-bg-anchor" contentEditable={false}>
        <div
          className={`df-image-bg-layer ${selected ? "is-selected" : ""}`}
          style={{ opacity: bgOpacity }}
          aria-hidden="true"
        >
          <img src={attrs.src} alt="" className="df-image-el" style={imageStyle} draggable={false} />
        </div>
        <button
          type="button"
          className={`df-image-bg-chip ${selected ? "is-selected" : ""}`}
          onClick={(event) => {
            event.preventDefault();
            selectThisNode();
          }}
        >
          Background image
        </button>
      </NodeViewWrapper>
    );
  }

  const alignClass =
    placement === "cover" ? "df-image-align-cover" : `df-image-align-${attrs.align || "center"}`;

  const frameStyle: React.CSSProperties =
    placement === "cover"
      ? {
          width: "100%",
          height: attrs.heightPx ? `${attrs.heightPx}px` : "240px",
        }
      : {
          width: `${attrs.widthPx || 420}px`,
          height: attrs.heightPx ? `${attrs.heightPx}px` : undefined,
        };

  const canPan = selected && (fitMode === "cover" || zoom > 1);

  return (
    <NodeViewWrapper className={`df-image-wrapper ${alignClass}`} contentEditable={false}>
      <div
        ref={frameRef}
        className={`df-image-frame ${selected ? "is-selected" : ""} ${canPan ? "can-pan" : ""} ${panning ? "is-panning" : ""}`}
        style={frameStyle}
      >
        <img
          src={attrs.src}
          alt={attrs.alt || ""}
          className="df-image-el"
          style={imageStyle}
          draggable={false}
          onMouseDown={startPan}
        />

        {selected &&
          HANDLES.filter(({ dir }) =>
            placement === "cover" ? dir === "n" || dir === "s" : true,
          ).map(({ dir, cursor }) => (
            <div
              key={dir}
              role="presentation"
              className={`df-table-handle df-table-handle-${dir}`}
              style={{ cursor }}
              onMouseDown={(event) => startResize(dir, event)}
            />
          ))}
      </div>
    </NodeViewWrapper>
  );
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    richImage: {
      insertRichImage: (attrs: Partial<RichImageAttrs> & { src: string }) => ReturnType;
    };
  }
}

export const RichImage = Node.create({
  name: "richImage",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: "" },
      alt: { default: "" },
      widthPx: { default: 420 },
      heightPx: { default: null },
      align: { default: "center" },
      filter: { default: "none" },
      fitMode: { default: "contain" },
      zoom: { default: 1 },
      panX: { default: 50 },
      panY: { default: 50 },
      placement: { default: "inline" },
      bgOpacity: { default: 0.25 },
    };
  },

  parseHTML() {
    return [{ tag: "img[src]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes(HTMLAttributes)];
  },

  addCommands() {
    return {
      insertRichImage:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              widthPx: 420,
              heightPx: null,
              align: "center",
              filter: "none",
              fitMode: "contain",
              zoom: 1,
              panX: 50,
              panY: 50,
              placement: "inline",
              bgOpacity: 0.25,
              ...attrs,
            },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView);
  },
});
