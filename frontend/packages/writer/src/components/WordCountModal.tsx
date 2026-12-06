import { useEffect } from "react";
import type { Editor } from "@tiptap/react";

interface WordCountModalProps {
  open: boolean;
  editor: Editor | null;
  onClose: () => void;
}

export function WordCountModal({ open, editor, onClose }: WordCountModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !editor) return null;

  const fullText = editor.getText();
  const trimmed = fullText.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const charsWithSpaces = fullText.length;
  const charsWithoutSpaces = fullText.replace(/\s+/g, "").length;
  const lines = trimmed ? fullText.split(/\r?\n/).filter((l) => l.length > 0).length : 0;
  let paragraphs = 0;
  editor.state.doc.descendants((node) => {
    if (node.isTextblock && node.textContent.trim().length > 0) {
      paragraphs += 1;
    }
  });
  const readingMinutes = Math.max(1, Math.ceil(words / 200));

  return (
    <div className="df-modal-backdrop" onMouseDown={onClose}>
      <div
        className="df-modal df-modal-narrow"
        role="dialog"
        aria-modal="true"
        aria-label="Word Count"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 className="df-modal-title">Document Statistics</h2>

        <dl className="df-stats-list">
          <div className="df-stats-row">
            <dt>Words</dt>
            <dd>{words}</dd>
          </div>
          <div className="df-stats-row">
            <dt>Characters (with spaces)</dt>
            <dd>{charsWithSpaces}</dd>
          </div>
          <div className="df-stats-row">
            <dt>Characters (no spaces)</dt>
            <dd>{charsWithoutSpaces}</dd>
          </div>
          <div className="df-stats-row">
            <dt>Paragraphs</dt>
            <dd>{paragraphs}</dd>
          </div>
          <div className="df-stats-row">
            <dt>Non-empty lines</dt>
            <dd>{lines}</dd>
          </div>
          <div className="df-stats-row">
            <dt>Estimated reading time</dt>
            <dd>{words === 0 ? "0 min" : `${readingMinutes} min`}</dd>
          </div>
        </dl>

        <div className="df-modal-actions">
          <button type="button" className="df-tool-btn df-tool-btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
