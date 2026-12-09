import { Extension } from "@tiptap/core";

export interface IndentPayload {
  indentLeft?: number | null;
  indentRight?: number | null;
  indentFirstLine?: number | null;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    paragraphIndent: {
      setParagraphIndent: (indent: IndentPayload) => ReturnType;
    };
  }
}

function parsePtAttr(raw: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  const num = Number.parseFloat(trimmed.replace(/pt$/i, ""));
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 10) / 10;
}

function normalizePt(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.min(450, Math.round(value * 10) / 10);
}

export const ParagraphIndent = Extension.create({
  name: "paragraphIndent",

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
          indentLeft: {
            default: null,
            parseHTML: (element) => parsePtAttr(element.style.marginLeft),
            renderHTML: (attributes) => {
              const val = normalizePt(attributes.indentLeft as number | null | undefined);
              if (val === null) return {};
              return { style: `margin-left: ${val}pt` };
            },
          },
          indentRight: {
            default: null,
            parseHTML: (element) => parsePtAttr(element.style.marginRight),
            renderHTML: (attributes) => {
              const val = normalizePt(attributes.indentRight as number | null | undefined);
              if (val === null) return {};
              return { style: `margin-right: ${val}pt` };
            },
          },
          indentFirstLine: {
            default: null,
            parseHTML: (element) => parsePtAttr(element.style.textIndent),
            renderHTML: (attributes) => {
              const val = normalizePt(attributes.indentFirstLine as number | null | undefined);
              if (val === null) return {};
              return { style: `text-indent: ${val}pt` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setParagraphIndent:
        (indent: IndentPayload) =>
        ({ commands }) => {
          const attrs: Record<string, number | null> = {};
          if ("indentLeft" in indent) {
            attrs.indentLeft = normalizePt(indent.indentLeft);
          }
          if ("indentRight" in indent) {
            attrs.indentRight = normalizePt(indent.indentRight);
          }
          if ("indentFirstLine" in indent) {
            attrs.indentFirstLine = normalizePt(indent.indentFirstLine);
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
