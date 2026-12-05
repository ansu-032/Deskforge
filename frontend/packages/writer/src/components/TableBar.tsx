import type { Editor } from "@tiptap/react";

interface TableBarProps {
  editor: Editor | null;
}

export function TableBar({ editor }: TableBarProps) {
  if (!editor || !editor.isActive("table")) {
    return null;
  }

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
