import { useCallback, useEffect, useState, type RefObject } from "react";
import type { Editor } from "@tiptap/react";

interface TableResizeOverlayProps {
  editor: Editor | null;
  pageRef: RefObject<HTMLDivElement | null>;
  pageZoom?: number;
}

interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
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

const MIN_TABLE_WIDTH_PX = 140;
const MIN_ROW_HEIGHT_PX = 26;

function findActiveTableElement(editor: Editor): HTMLTableElement | null {
  if (!editor.isActive("table")) return null;
  try {
    const domInfo = editor.view.domAtPos(editor.state.selection.from);
    const baseNode =
      domInfo.node instanceof Element ? domInfo.node : domInfo.node.parentElement;
    return baseNode?.closest("table") ?? null;
  } catch {
    return null;
  }
}

function findEnclosingTableDepth(editor: Editor): number | null {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.name === "table") {
      return depth;
    }
  }
  return null;
}

function applyTableDimensions(
  editor: Editor,
  nextWidthPx: number | null,
  nextTotalHeightPx: number | null,
  oldWidthPx: number,
): void {
  const depth = findEnclosingTableDepth(editor);
  if (depth === null) return;

  const { state, view } = editor;
  const { $from } = state.selection;
  const tablePos = $from.before(depth);
  const tableNode = state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return;

  const tr = state.tr;

  if (nextWidthPx !== null) {
    tr.setNodeMarkup(tablePos, undefined, {
      ...tableNode.attrs,
      tableWidthPx: Math.round(nextWidthPx),
    });

    const scale = oldWidthPx > 0 ? nextWidthPx / oldWidthPx : 1;
    tableNode.descendants((node, relPos) => {
      if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
        const colwidth = node.attrs.colwidth as number[] | null | undefined;
        if (Array.isArray(colwidth) && colwidth.length > 0) {
          const scaled = colwidth.map((w) => Math.max(36, Math.round(w * scale)));
          tr.setNodeMarkup(tablePos + 1 + relPos, undefined, {
            ...node.attrs,
            colwidth: scaled,
          });
        }
        return false;
      }
      return true;
    });
  }

  if (nextTotalHeightPx !== null) {
    const rowCount = tableNode.childCount;
    if (rowCount > 0) {
      const perRowPx = Math.max(MIN_ROW_HEIGHT_PX, Math.round(nextTotalHeightPx / rowCount));
      let offset = 1;
      for (let i = 0; i < rowCount; i += 1) {
        const rowNode = tableNode.child(i);
        tr.setNodeMarkup(tablePos + offset, undefined, {
          ...rowNode.attrs,
          rowHeightPx: perRowPx,
        });
        offset += rowNode.nodeSize;
      }
    }
  }

  view.dispatch(tr);
}

export function TableResizeOverlay({
  editor,
  pageRef,
  pageZoom = 1,
}: TableResizeOverlayProps) {
  const [rect, setRect] = useState<BoxRect | null>(null);
  const [draggingDir, setDraggingDir] = useState<HandleDir | null>(null);

  const measureActiveTable = useCallback(() => {
    if (!editor || !pageRef.current) {
      setRect(null);
      return;
    }
    const tableEl = findActiveTableElement(editor);
    if (!tableEl) {
      setRect(null);
      return;
    }
    const scale = pageZoom || 1;
    const pageRect = pageRef.current.getBoundingClientRect();
    const tblRect = tableEl.getBoundingClientRect();
    setRect({
      left: (tblRect.left - pageRect.left) / scale,
      top: (tblRect.top - pageRect.top) / scale,
      width: tblRect.width / scale,
      height: tblRect.height / scale,
    });
  }, [editor, pageRef, pageZoom]);

  useEffect(() => {
    if (!editor) return;
    measureActiveTable();

    const handleUpdate = () => measureActiveTable();
    editor.on("selectionUpdate", handleUpdate);
    editor.on("transaction", handleUpdate);
    window.addEventListener("resize", handleUpdate);

    return () => {
      editor.off("selectionUpdate", handleUpdate);
      editor.off("transaction", handleUpdate);
      window.removeEventListener("resize", handleUpdate);
    };
  }, [editor, measureActiveTable]);

  function startDrag(dir: HandleDir, event: React.MouseEvent<HTMLDivElement>) {
    if (!editor || !rect || !pageRef.current || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth = rect.width;
    const startHeight = rect.height;

    const marginContainer = pageRef.current.querySelector(".df-editor-content") ?? pageRef.current;
    const pageStyle = window.getComputedStyle(marginContainer);
    const padLeft = Number.parseFloat(pageStyle.paddingLeft) || 76;
    const padRight = Number.parseFloat(pageStyle.paddingRight) || 76;
    const maxTableWidth = Math.max(240, marginContainer.clientWidth - padLeft - padRight);

    const tableEl = findActiveTableElement(editor);
    const rowCount = tableEl ? tableEl.rows.length : 1;
    const minTotalHeight = Math.max(MIN_ROW_HEIGHT_PX, rowCount * MIN_ROW_HEIGHT_PX);

    setDraggingDir(dir);
    let lastAppliedWidth = startWidth;

    function onMove(moveEvent: MouseEvent) {
      if (!editor) return;
      const scale = pageZoom || 1;
      const dx = (moveEvent.clientX - startX) / scale;
      const dy = (moveEvent.clientY - startY) / scale;

      const affectsHorizontal = dir.includes("e") || dir.includes("w");
      const affectsVertical = dir.includes("s") || dir.includes("n");

      let nextWidth: number | null = null;
      let nextHeight: number | null = null;

      if (affectsHorizontal) {
        const deltaW = dir.includes("w") ? -dx : dx;
        nextWidth = Math.min(maxTableWidth, Math.max(MIN_TABLE_WIDTH_PX, startWidth + deltaW));
      }

      if (affectsVertical) {
        const deltaH = dir.includes("n") ? -dy : dy;
        nextHeight = Math.min(1200, Math.max(minTotalHeight, startHeight + deltaH));
      }

      applyTableDimensions(editor, nextWidth, nextHeight, lastAppliedWidth);
      if (nextWidth !== null) {
        lastAppliedWidth = nextWidth;
      }
    }

    function onUp() {
      setDraggingDir(null);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      measureActiveTable();
      editor?.commands.focus();
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  if (!rect) {
    return null;
  }

  return (
    <div
      className="df-table-resize-box"
      style={{
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      }}
      aria-hidden="true"
    >
      {HANDLES.map(({ dir, cursor }) => (
        <div
          key={dir}
          role="presentation"
          className={`df-table-handle df-table-handle-${dir} ${draggingDir === dir ? "is-dragging" : ""}`}
          style={{ cursor }}
          onMouseDown={(event) => startDrag(dir, event)}
        />
      ))}
    </div>
  );
}
