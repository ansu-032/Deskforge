import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";

interface ToolbarProps {
  editor: Editor | null;
  hasBridge: boolean;
  saving: boolean;
  onNewWindow: () => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
}

type BlockStyleValue = "paragraph" | "h1" | "h2" | "h3";

const BLOCK_STYLE_OPTIONS: ReadonlyArray<{ value: BlockStyleValue; label: string }> = [
  { value: "paragraph", label: "Normal" },
  { value: "h1", label: "Heading 1" },
  { value: "h2", label: "Heading 2" },
  { value: "h3", label: "Heading 3" },
];

function currentBlockStyle(editor: Editor | null): BlockStyleValue {
  if (!editor) return "paragraph";
  if (editor.isActive("heading", { level: 1 })) return "h1";
  if (editor.isActive("heading", { level: 2 })) return "h2";
  if (editor.isActive("heading", { level: 3 })) return "h3";
  return "paragraph";
}

interface BlockStyleMenuProps {
  disabled: boolean;
  value: BlockStyleValue;
  onSelect: (value: BlockStyleValue) => void;
}

function BlockStyleMenu({ disabled, value, onSelect }: BlockStyleMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const activeLabel =
    BLOCK_STYLE_OPTIONS.find((option) => option.value === value)?.label ?? "Normal";

  return (
    <div className="df-dropdown" ref={containerRef}>
      <button
        type="button"
        aria-label="Text style"
        aria-haspopup="listbox"
        aria-expanded={open}
        className="df-dropdown-trigger"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{activeLabel}</span>
        <span className="df-dropdown-caret" aria-hidden="true" />
      </button>

      {open && (
        <ul className="df-dropdown-menu" role="listbox" aria-label="Text style options">
          {BLOCK_STYLE_OPTIONS.map((option) => {
            const selected = option.value === value;
            return (
              <li key={option.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  className={`df-dropdown-item df-dropdown-item-${option.value} ${selected ? "is-selected" : ""}`}
                  onClick={() => {
                    setOpen(false);
                    onSelect(option.value);
                  }}
                >
                  {option.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Toolbar({
  editor,
  hasBridge,
  saving,
  onNewWindow,
  onOpen,
  onSave,
  onSaveAs,
}: ToolbarProps) {
  function handleBlockStyleChange(value: BlockStyleValue) {
    if (!editor) return;
    if (value === "paragraph") {
      editor.chain().focus().setParagraph().run();
      return;
    }
    const level = Number(value.slice(1)) as 1 | 2 | 3;
    editor.chain().focus().setHeading({ level }).run();
  }

  return (
    <div className="df-toolbar" role="toolbar" aria-label="Document formatting">
      <div className="df-tool-group">
        <button
          type="button"
          className="df-tool-btn"
          disabled={!hasBridge}
          title="New Window (Ctrl+N)"
          onClick={onNewWindow}
        >
          New
        </button>
        <button
          type="button"
          className="df-tool-btn"
          disabled={!hasBridge}
          title="Open .docx (Ctrl+O)"
          onClick={onOpen}
        >
          Open
        </button>
        <button
          type="button"
          className="df-tool-btn df-tool-btn-primary"
          disabled={!hasBridge || !editor || saving}
          title="Save (Ctrl+S)"
          onClick={onSave}
        >
          {saving ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          className="df-tool-btn"
          disabled={!hasBridge || !editor || saving}
          title="Save As (Ctrl+Shift+S)"
          onClick={onSaveAs}
        >
          Save As
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          className="df-tool-btn"
          disabled={!editor || !editor.can().undo()}
          title="Undo (Ctrl+Z)"
          onClick={() => editor?.chain().focus().undo().run()}
        >
          Undo
        </button>
        <button
          type="button"
          className="df-tool-btn"
          disabled={!editor || !editor.can().redo()}
          title="Redo (Ctrl+Y)"
          onClick={() => editor?.chain().focus().redo().run()}
        >
          Redo
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <BlockStyleMenu
          disabled={!editor}
          value={currentBlockStyle(editor)}
          onSelect={handleBlockStyleChange}
        />
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          className={`df-tool-btn df-tool-mark ${editor?.isActive("bold") ? "is-active" : ""}`}
          disabled={!editor}
          title="Bold (Ctrl+B)"
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          className={`df-tool-btn df-tool-mark ${editor?.isActive("italic") ? "is-active" : ""}`}
          disabled={!editor}
          title="Italic (Ctrl+I)"
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <em>I</em>
        </button>
        <button
          type="button"
          className={`df-tool-btn df-tool-mark ${editor?.isActive("underline") ? "is-active" : ""}`}
          disabled={!editor}
          title="Underline (Ctrl+U)"
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <u>U</u>
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          className={`df-tool-btn ${editor?.isActive({ textAlign: "left" }) ? "is-active" : ""}`}
          disabled={!editor}
          title="Align Left"
          onClick={() => editor?.chain().focus().setTextAlign("left").run()}
        >
          Left
        </button>
        <button
          type="button"
          className={`df-tool-btn ${editor?.isActive({ textAlign: "center" }) ? "is-active" : ""}`}
          disabled={!editor}
          title="Align Center"
          onClick={() => editor?.chain().focus().setTextAlign("center").run()}
        >
          Center
        </button>
        <button
          type="button"
          className={`df-tool-btn ${editor?.isActive({ textAlign: "right" }) ? "is-active" : ""}`}
          disabled={!editor}
          title="Align Right"
          onClick={() => editor?.chain().focus().setTextAlign("right").run()}
        >
          Right
        </button>
        <button
          type="button"
          className={`df-tool-btn ${editor?.isActive({ textAlign: "justify" }) ? "is-active" : ""}`}
          disabled={!editor}
          title="Justify"
          onClick={() => editor?.chain().focus().setTextAlign("justify").run()}
        >
          Justify
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          className={`df-tool-btn ${editor?.isActive("bulletList") ? "is-active" : ""}`}
          disabled={!editor}
          title="Bulleted List"
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          Bullets
        </button>
        <button
          type="button"
          className={`df-tool-btn ${editor?.isActive("orderedList") ? "is-active" : ""}`}
          disabled={!editor}
          title="Numbered List"
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          Numbered
        </button>
      </div>
    </div>
  );
}
