import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";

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
