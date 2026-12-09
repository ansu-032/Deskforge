import { useEffect } from "react";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string; action: string }>;
}> = [
  {
    title: "File & Workspace",
    items: [
      { keys: "Ctrl + N", action: "New blank document window" },
      { keys: "Ctrl + O", action: "Open .docx, .md, or .txt file" },
      { keys: "Ctrl + S", action: "Save document" },
      { keys: "Ctrl + Shift + S", action: "Save document as..." },
      { keys: "Ctrl + F", action: "Find in document" },
      { keys: "Ctrl + H", action: "Find & Replace" },
    ],
  },
  {
    title: "Text & Formatting",
    items: [
      { keys: "Ctrl + B", action: "Bold" },
      { keys: "Ctrl + I", action: "Italic" },
      { keys: "Ctrl + U", action: "Underline" },
      { keys: "Ctrl + K", action: "Insert or edit hyperlink" },
      { keys: "Ctrl + . / Ctrl + ,", action: "Superscript / Subscript" },
      { keys: "Ctrl + Shift + C", action: "Open Word Count statistics" },
    ],
  },
  {
    title: "Structure & Editing",
    items: [
      { keys: "Ctrl + Z / Ctrl + Y", action: "Undo / Redo" },
      { keys: "Ctrl + Enter", action: "Insert manual Page Break" },
      { keys: "Tab / Shift + Tab", action: "Indent / Outdent list or cell" },
      { keys: "Ctrl + /", action: "Toggle Keyboard Shortcuts" },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  useEffect(() => {
    if (!open) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="df-modal-backdrop" onMouseDown={onClose}>
      <div
        className="df-modal df-shortcuts-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard Shortcuts"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="df-shortcuts-head">
          <h2 className="df-modal-title" style={{ margin: 0 }}>
            Keyboard Shortcuts
          </h2>
          <button type="button" className="df-tool-btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="df-shortcuts-grid">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="df-shortcuts-group">
              <h3 className="df-shortcuts-group-title">{group.title}</h3>
              <div className="df-shortcuts-list">
                {group.items.map((item) => (
                  <div key={item.keys} className="df-shortcut-row">
                    <span className="df-shortcut-action">{item.action}</span>
                    <kbd className="df-shortcut-kbd">{item.keys}</kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
