import Table from "@tiptap/extension-table";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";

function parseBgColor(element: HTMLElement): string | null {
  const raw = (element.getAttribute("data-bg-color") || element.style.backgroundColor || "").trim();
  if (!raw) return null;
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toLowerCase();
  }
  const rgbMatch = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const hex = [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
      .map((n) => Math.max(0, Math.min(255, Number.parseInt(n, 10))).toString(16).padStart(2, "0"))
      .join("");
    return `#${hex}`;
  }
  return null;
}

const cellBgAttribute = {
  backgroundColor: {
    default: null,
    parseHTML: (element: HTMLElement) => parseBgColor(element),
    renderHTML: (attributes: Record<string, unknown>) => {
      const color = attributes.backgroundColor;
      if (typeof color !== "string" || !color.trim()) return {};
      return {
        "data-bg-color": color.trim(),
        style: `background-color: ${color.trim()}`,
      };
    },
  },
};

export const StyledTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...cellBgAttribute,
    };
  },
});

export const StyledTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...cellBgAttribute,
    };
  },
});

export const ResizableTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      tableWidthPx: {
        default: null,
        parseHTML: (element) => {
          const raw = element.getAttribute("data-table-width") || element.style.width;
          if (!raw || raw.endsWith("%")) return null;
          const parsed = Number.parseFloat(raw.replace(/px$/i, ""));
          return Number.isFinite(parsed) && parsed >= 120 ? Math.round(parsed) : null;
        },
        renderHTML: (attributes) => {
          const width = attributes.tableWidthPx as number | null | undefined;
          if (!width || !Number.isFinite(width)) return {};
          const rounded = Math.round(width);
          return {
            "data-table-width": String(rounded),
            style: `width: ${rounded}px`,
          };
        },
      },
    };
  },
});

export const ResizableTableRow = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      rowHeightPx: {
        default: null,
        parseHTML: (element) => {
          const raw = element.getAttribute("data-row-height") || element.style.height;
          if (!raw) return null;
          const parsed = Number.parseFloat(raw.replace(/px$/i, ""));
          return Number.isFinite(parsed) && parsed >= 20 ? Math.round(parsed) : null;
        },
        renderHTML: (attributes) => {
          const height = attributes.rowHeightPx as number | null | undefined;
          if (!height || !Number.isFinite(height)) return {};
          const rounded = Math.round(height);
          return {
            "data-row-height": String(rounded),
            style: `height: ${rounded}px`,
          };
        },
      },
    };
  },
});
