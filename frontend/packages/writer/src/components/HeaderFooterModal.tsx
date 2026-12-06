import { useEffect, useState } from "react";
import type { HeaderFooterConfig } from "../types";

interface HeaderFooterModalProps {
  open: boolean;
  value: HeaderFooterConfig;
  onApply: (next: HeaderFooterConfig) => void;
  onClose: () => void;
}

export function HeaderFooterModal({ open, value, onApply, onClose }: HeaderFooterModalProps) {
  const [headerText, setHeaderText] = useState(value.headerText);
  const [footerText, setFooterText] = useState(value.footerText);
  const [showPageNumber, setShowPageNumber] = useState(value.showPageNumber);

  useEffect(() => {
    if (!open) return;
    setHeaderText(value.headerText);
    setFooterText(value.footerText);
    setShowPageNumber(value.showPageNumber);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    onApply({
      headerText: headerText.trim(),
      footerText: footerText.trim(),
      showPageNumber,
    });
    onClose();
  }

  return (
    <div className="df-modal-backdrop" onMouseDown={onClose}>
      <form
        className="df-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Header and Footer"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h2 className="df-modal-title">Header &amp; Footer</h2>

        <div className="df-modal-field">
          <label htmlFor="df-header-text">Header text</label>
          <input
            id="df-header-text"
            type="text"
            className="df-modal-input"
            placeholder="Document title or author..."
            value={headerText}
            onChange={(event) => setHeaderText(event.target.value)}
          />
        </div>

        <div className="df-modal-field">
          <label htmlFor="df-footer-text">Footer text</label>
          <input
            id="df-footer-text"
            type="text"
            className="df-modal-input"
            placeholder="Confidential, date, or notes..."
            value={footerText}
            onChange={(event) => setFooterText(event.target.value)}
          />
        </div>

        <label className="df-modal-checkbox">
          <input
            type="checkbox"
            checked={showPageNumber}
            onChange={(event) => setShowPageNumber(event.target.checked)}
          />
          <span>Show page numbers in footer</span>
        </label>

        <div className="df-modal-actions">
          <button type="button" className="df-tool-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="df-tool-btn df-tool-btn-primary">
            Apply
          </button>
        </div>
      </form>
    </div>
  );
}
