import { Extension } from "@tiptap/core";

export interface ParagraphSpacingPayload {
  spaceBefore?: string | null;
  spaceAfter?: string | null;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    paragraphSpacing: {
      setParagraphSpacing: (payload: ParagraphSpacingPayload) => ReturnType;
    };
  }
}

function normalizeSpacingAttr(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase().replace(/pt$/i, "").trim();
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 120) {
    return null;
  }
  const rounded = Math.round(num * 10) / 10;
  return `${rounded}pt`;
}

export const ParagraphSpacing = Extension.create({
  name: "paragraphSpacing",

  addOptions() {
    return {
      types: ["paragraph", "heading"],
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          spaceBefore: {
            default: null,
            parseHTML: (element) => normalizeSpacingAttr(element.getAttribute("data-space-before") || element.style.marginTop),
            renderHTML: (attributes) => {
              const val = normalizeSpacingAttr(attributes.spaceBefore);
              if (val === null) return {};
              return { "data-space-before": val, style: `margin-top: ${val}` };
            },
          },
          spaceAfter: {
            default: null,
            parseHTML: (element) => normalizeSpacingAttr(element.getAttribute("data-space-after") || element.style.marginBottom),
            renderHTML: (attributes) => {
              const val = normalizeSpacingAttr(attributes.spaceAfter);
              if (val === null) return {};
              return { "data-space-after": val, style: `margin-bottom: ${val}` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setParagraphSpacing:
        (payload: ParagraphSpacingPayload) =>
        ({ commands }) => {
          const attrs: Record<string, string | null> = {};
          if ("spaceBefore" in payload) {
            attrs.spaceBefore = payload.spaceBefore === null ? null : normalizeSpacingAttr(payload.spaceBefore);
          }
          if ("spaceAfter" in payload) {
            attrs.spaceAfter = payload.spaceAfter === null ? null : normalizeSpacingAttr(payload.spaceAfter);
          }
          if (Object.keys(attrs).length === 0) {
            return false;
          }
          const pUpdated = commands.updateAttributes("paragraph", attrs);
          const hUpdated = commands.updateAttributes("heading", attrs);
          return pUpdated || hUpdated;
        },
    };
  },
});
