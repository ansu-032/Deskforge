import { useEffect, useRef } from "react";
import type { Editor } from "@tiptap/react";
import { CELL_SHADING_SWATCHES } from "./TableBar";

const CELL_TEXT_SWATCHES: { label: string; value: string | null }[] = [
  { label: "Default", value: null },
  { label: "Dark Slate", value: "#0f172a" },
  { label: "Navy Blue", value: "#1e3a8a" },
  { label: "Forest Green", value: "#15803d" },
  { label: "Amber", value: "#b45309" },
  { label: "Crimson", value: "#be123c" },
  { label: "White", value: "#ffffff" },
];

export interface ContextMenuState {
  x: number;
  y: number;
  inTable: boolean;
}

interface EditorContextMenuProps {
  editor: Editor | null;
  menu: ContextMenuState | null;
  onClose: () => void;
  onError: (message: string) => void;
}

export function EditorContextMenu({
  editor,
  menu,
  onClose,
  onError,
}: EditorContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menu) return;

    function handleOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", onClose, true);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [menu, onClose]);

  if (!menu || !editor) {
    return null;
  }

  const { from, to } = editor.state.selection;
  const hasSelection = to > from;
  const selectedText = hasSelection ? editor.state.doc.textBetween(from, to, "\n") : "";

  const menuWidth = 224;
  const approxHeight = menu.inTable ? 485 : 168;
  const left = Math.max(8, Math.min(menu.x, window.innerWidth - menuWidth - 8));
  const top = Math.max(8, Math.min(menu.y, window.innerHeight - approxHeight - 8));

  const canMerge = menu.inTable ? editor.can().mergeCells() : false;
  const canSplit = menu.inTable ? editor.can().splitCell() : false;

  async function handleCopy() {
    if (!hasSelection) return;
    try {
      await navigator.clipboard.writeText(selectedText);
    } catch {
      onError("Clipboard copy failed. Use Ctrl+C.");
    } finally {
      onClose();
      editor?.commands.focus();
    }
  }

  async function handleCut() {
    if (!hasSelection) return;
    try {
      await navigator.clipboard.writeText(selectedText);
      editor?.chain().focus().deleteSelection().run();
    } catch {
      onError("Clipboard cut failed. Use Ctrl+X.");
    } finally {
      onClose();
    }
  }

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        editor?.chain().focus().insertContent(text).run();
      }
    } catch {
      onError("Clipboard paste was blocked by the webview. Use Ctrl+V.");
    } finally {
      onClose();
    }
  }

  function runAction(action: () => void) {
    action();
    onClose();
  }

  function applyCellFontColor(color: string | null) {
    if (!editor) return;
    if (!hasSelection && menu?.inTable) {
      const { $from } = editor.state.selection;
      for (let depth = $from.depth; depth > 0; depth -= 1) {
        const node = $from.node(depth);
        if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
          const cellStart = $from.start(depth);
          const cellEnd = $from.end(depth);
          const chain = editor.chain().focus().setTextSelection({ from: cellStart, to: cellEnd });
          if (color === null) {
            chain.unsetColor().setTextSelection($from.pos).run();
          } else {
            chain.setColor(color).setTextSelection($from.pos).run();
          }
          onClose();
          return;
        }
      }
    }
    const chain = editor.chain().focus();
    if (color === null) {
      chain.unsetColor().run();
    } else {
      chain.setColor(color).run();
    }
    onClose();
  }

  return (
    <div
      ref={menuRef}
      className="df-context-menu"
      style={{ left, top, width: menuWidth }}
      role="menu"
      aria-label="Document context menu"
    >
      <button
        type="button"
        role="menuitem"
        className="df-context-item"
        disabled={!hasSelection}
        onClick={() => void handleCut()}
      >
        <span>Cut</span>
        <span className="df-context-shortcut">Ctrl+X</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="df-context-item"
        disabled={!hasSelection}
        onClick={() => void handleCopy()}
      >
        <span>Copy</span>
        <span className="df-context-shortcut">Ctrl+C</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="df-context-item"
        onClick={() => void handlePaste()}
      >
        <span>Paste</span>
        <span className="df-context-shortcut">Ctrl+V</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="df-context-item"
        disabled={!hasSelection}
        onClick={() => runAction(() => editor.chain().focus().deleteSelection().run())}
      >
        <span>Delete</span>
        <span className="df-context-shortcut">Del</span>
      </button>

      {menu.inTable && (
        <>
          <div className="df-context-divider" />
          <button
            type="button"
            role="menuitem"
            className="df-context-item"
            onClick={() => runAction(() => editor.chain().focus().addRowBefore().run())}
          >
            <span>Add Row Above</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="df-context-item"
            onClick={() => runAction(() => editor.chain().focus().addRowAfter().run())}
          >
            <span>Add Row Below</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="df-context-item"
            onClick={() => runAction(() => editor.chain().focus().addColumnBefore().run())}
          >
            <span>Add Column Left</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="df-context-item"
            onClick={() => runAction(() => editor.chain().focus().addColumnAfter().run())}
          >
            <span>Add Column Right</span>
          </button>

          <div className="df-context-divider" />
          <button
            type="button"
            role="menuitem"
            className="df-context-item"
            disabled={!canMerge}
            onClick={() => runAction(() => editor.chain().focus().mergeCells().run())}
          >
            <span>Merge Cells</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="df-context-item"
            disabled={!canSplit}
            onClick={() => runAction(() => editor.chain().focus().splitCell().run())}
          >
            <span>Split Cell</span>
          </button>
          <div className="df-context-swatch-row" aria-label="Cell Fill">
            <span className="df-context-swatch-label">Fill</span>
            <div className="df-context-swatches">
              {CELL_SHADING_SWATCHES.map((swatch) => (
                <button
                  key={swatch.label}
                  type="button"
                  title={swatch.label}
                  className="df-swatch-btn df-swatch-btn-sm"
                  style={{ backgroundColor: swatch.value ?? "var(--df-page-surface)" }}
                  onClick={() =>
                    runAction(() =>
                      editor.chain().focus().setCellAttribute("backgroundColor", swatch.value).run(),
                    )
                  }
                >
                  {swatch.value === null ? "×" : ""}
                </button>
              ))}
            </div>
          </div>
          <div className="df-context-swatch-row" aria-label="Cell Text Color">
            <span className="df-context-swatch-label">Text</span>
            <div className="df-context-swatches">
              {CELL_TEXT_SWATCHES.map((swatch) => (
                <button
                  key={swatch.label}
                  type="button"
                  title={`Text color: ${swatch.label}`}
                  className="df-swatch-btn df-swatch-btn-sm"
                  style={{
                    backgroundColor: swatch.value ?? "var(--df-page-surface)",
                    color: swatch.value === null ? "var(--df-text)" : swatch.value === "#ffffff" ? "#0f172a" : "#ffffff",
                  }}
                  onClick={() => applyCellFontColor(swatch.value)}
                >
                  {swatch.value === null ? "A" : ""}
                </button>
              ))}
            </div>
          </div>

          <div className="df-context-divider" />
          <button
            type="button"
            role="menuitem"
            className="df-context-item df-context-item-danger"
            onClick={() => runAction(() => editor.chain().focus().deleteRow().run())}
          >
            <span>Delete Row</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="df-context-item df-context-item-danger"
            onClick={() => runAction(() => editor.chain().focus().deleteColumn().run())}
          >
            <span>Delete Column</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="df-context-item df-context-item-danger"
            onClick={() => runAction(() => editor.chain().focus().deleteTable().run())}
          >
            <span>Delete Table</span>
          </button>
        </>
      )}
    </div>
  );
}
