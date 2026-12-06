import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";

export const CELL_SHADING_SWATCHES: { label: string; value: string | null }[] = [
  { label: "None", value: null },
  { label: "Slate", value: "#f1f5f9" },
  { label: "Blue", value: "#dbeafe" },
  { label: "Green", value: "#dcfce7" },
  { label: "Amber", value: "#fef3c7" },
  { label: "Rose", value: "#ffe4e6" },
  { label: "Violet", value: "#ede9fe" },
];

interface TableBarProps {
  editor: Editor | null;
}

export function TableBar({ editor }: TableBarProps) {
  const [fillMenuOpen, setFillMenuOpen] = useState(false);
  const fillRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!fillMenuOpen) return;
    function handleOutside(event: MouseEvent) {
      if (fillRef.current && !fillRef.current.contains(event.target as Node)) {
        setFillMenuOpen(false);
      }
    }
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [fillMenuOpen]);

  if (!editor || !editor.isActive("table")) {
    return null;
  }

  const canMerge = editor.can().mergeCells();
  const canSplit = editor.can().splitCell();
  const activeBg =
    (editor.getAttributes("tableCell").backgroundColor as string | null | undefined) ||
    (editor.getAttributes("tableHeader").backgroundColor as string | null | undefined) ||
    null;

  return (
    <div className="df-table-bar" role="toolbar" aria-label="Table actions">
      <span className="df-table-bar-label">Table:</span>

      <button
        type="button"
        className="df-tool-btn"
        onClick={() => editor.chain().focus().addRowBefore().run()}
      >
        + Row Above
      </button>
      <button
        type="button"
        className="df-tool-btn"
        onClick={() => editor.chain().focus().addRowAfter().run()}
      >
        + Row Below
      </button>
      <button
        type="button"
        className="df-tool-btn"
        onClick={() => editor.chain().focus().deleteRow().run()}
      >
        Delete Row
      </button>

      <span className="df-tool-divider" />

      <button
        type="button"
        className="df-tool-btn"
        onClick={() => editor.chain().focus().addColumnBefore().run()}
      >
        + Col Left
      </button>
      <button
        type="button"
        className="df-tool-btn"
        onClick={() => editor.chain().focus().addColumnAfter().run()}
      >
        + Col Right
      </button>
      <button
        type="button"
        className="df-tool-btn"
        onClick={() => editor.chain().focus().deleteColumn().run()}
      >
        Delete Col
      </button>

      <span className="df-tool-divider" />

      <button
        type="button"
        className="df-tool-btn"
        disabled={!canMerge}
        title="Merge selected cells"
        onClick={() => editor.chain().focus().mergeCells().run()}
      >
        Merge
      </button>
      <button
        type="button"
        className="df-tool-btn"
        disabled={!canSplit}
        title="Split merged cell"
        onClick={() => editor.chain().focus().splitCell().run()}
      >
        Split
      </button>

      <div ref={fillRef} className="df-popover-anchor">
        <button
          type="button"
          className="df-tool-btn df-tool-btn-has-swatch"
          title="Cell background shading"
          aria-expanded={fillMenuOpen}
          onClick={() => setFillMenuOpen((prev) => !prev)}
        >
          <span>Cell Fill</span>
          <span
            className="df-swatch-dot"
            style={{ backgroundColor: activeBg ?? "transparent" }}
          />
        </button>
        {fillMenuOpen && (
          <div className="df-popover df-table-fill-popover" role="dialog" aria-label="Cell background color">
            <div className="df-swatch-row">
              {CELL_SHADING_SWATCHES.map((swatch) => (
                <button
                  key={swatch.label}
                  type="button"
                  title={swatch.label}
                  className={
                    activeBg === swatch.value
                      ? "df-swatch-btn is-selected"
                      : "df-swatch-btn"
                  }
                  style={{ backgroundColor: swatch.value ?? "var(--df-page-surface)" }}
                  onClick={() => {
                    editor.chain().focus().setCellAttribute("backgroundColor", swatch.value).run();
                    setFillMenuOpen(false);
                  }}
                >
                  {swatch.value === null ? "×" : ""}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <span className="df-tool-divider" />

      <button
        type="button"
        className="df-tool-btn"
        onClick={() => editor.chain().focus().toggleHeaderRow().run()}
      >
        Header Row
      </button>
      <button
        type="button"
        className="df-tool-btn df-tool-btn-danger"
        onClick={() => editor.chain().focus().deleteTable().run()}
      >
        Delete Table
      </button>
    </div>
  );
}
