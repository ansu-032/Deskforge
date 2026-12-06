import type { JSONContent } from "@tiptap/react";
import { IMAGE_FILTER_CSS, type ImageFilter, type RichImageAttrs } from "../extensions/richImage";

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image"));
    img.src = src;
  });
}

async function bakeSingleImage(attrs: RichImageAttrs): Promise<string | null> {
  const filterKey: ImageFilter = attrs.filter in IMAGE_FILTER_CSS ? attrs.filter : "none";
  const zoom = typeof attrs.zoom === "number" ? attrs.zoom : 1;
  const fitMode = attrs.fitMode || "contain";
  const needsBake = filterKey !== "none" || zoom > 1 || fitMode === "cover" || attrs.heightPx !== null;

  if (!needsBake || !attrs.src) {
    return null;
  }

  const img = await loadHtmlImage(attrs.src);
  const naturalW = img.naturalWidth || 400;
  const naturalH = img.naturalHeight || 300;

  const targetW =
    attrs.placement === "cover" ? 642 : Math.max(48, Math.round(attrs.widthPx || 420));
  const targetH = attrs.heightPx
    ? Math.max(32, Math.round(attrs.heightPx))
    : Math.max(32, Math.round((targetW * naturalH) / naturalW));

  const scaleFactor = 2; // crisp retina output for .docx
  const canvas = document.createElement("canvas");
  canvas.width = targetW * scaleFactor;
  canvas.height = targetH * scaleFactor;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.scale(scaleFactor, scaleFactor);
  ctx.filter = IMAGE_FILTER_CSS[filterKey];

  const panX = (typeof attrs.panX === "number" ? attrs.panX : 50) / 100;
  const panY = (typeof attrs.panY === "number" ? attrs.panY : 50) / 100;

  const baseScale =
    fitMode === "cover"
      ? Math.max(targetW / naturalW, targetH / naturalH)
      : Math.min(targetW / naturalW, targetH / naturalH);
  const finalScale = baseScale * zoom;

  const drawW = naturalW * finalScale;
  const drawH = naturalH * finalScale;
  const dx = (targetW - drawW) * panX;
  const dy = (targetH - drawH) * panY;

  ctx.drawImage(img, dx, dy, drawW, drawH);
  return canvas.toDataURL("image/png");
}

async function cloneAndBakeNode(node: JSONContent): Promise<JSONContent> {
  if (node.type === "richImage" && node.attrs) {
    const baked = await bakeSingleImage(node.attrs as RichImageAttrs);
    if (baked) {
      return {
        ...node,
        attrs: {
          ...node.attrs,
          exportSrc: baked,
        },
      };
    }
    return node;
  }

  if (!node.content) {
    return node;
  }

  const nextContent = await Promise.all(node.content.map(cloneAndBakeNode));
  return { ...node, content: nextContent };
}

export async function prepareDocumentForDocx(docJson: JSONContent): Promise<JSONContent> {
  return cloneAndBakeNode(docJson);
}
