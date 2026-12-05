import { useEffect, useState } from "react";
import type { PageOrientation, PageSetup, PaperSize } from "../types";

interface PageSetupModalProps {
  open: boolean;
  value: PageSetup;
  onApply: (next: PageSetup) => void;
  onClose: () => void;
}

function clampMargin(raw: string, fallback: number): number {
  const num = Number.parseFloat(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(2.5, Math.max(0.25, Math.round(num * 100) / 100));
}

export function PageSetupModal({ open, value, onApply, onClose }: PageSetupModalProps) {
  const [paperSize, setPaperSize] = useState<PaperSize>(value.paperSize);
  const [orientation, setOrientation] = useState<PageOrientation>(value.orientation);
  const [top, setTop] = useState(String(value.marginTopIn));
  const [bottom, setBottom] = useState(String(value.marginBottomIn));
  const [left, setLeft] = useState(String(value.marginLeftIn));
  const [right, setRight] = useState(String(value.marginRightIn));

  useEffect(() => {
    if (!open) return;
    setPaperSize(value.paperSize);
    setOrientation(value.orientation);
    setTop(String(value.marginTopIn));
    setBottom(String(value.marginBottomIn));
    setLeft(String(value.marginLeftIn));
    setRight(String(value.marginRightIn));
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

  function applyPreset(marginIn: number) {
    const val = String(marginIn);
    setTop(val);
    setBottom(val);
    setLeft(val);
    setRight(val);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    onApply({
      paperSize,
      orientation,
      marginTopIn: clampMargin(top, value.marginTopIn),
      marginBottomIn: clampMargin(bottom, value.marginBottomIn),
      marginLeftIn: clampMargin(left, value.marginLeftIn),
      marginRightIn: clampMargin(right, value.marginRightIn),
    });
    onClose();
  }

  return (
    <div className="df-modal-backdrop" onMouseDown={onClose}>
      <form
        className="df-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Page Setup"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h2 className="df-modal-title">Page Setup</h2>

        <div className="df-modal-row">
          <div className="df-modal-field">
            <label htmlFor="df-paper-size">Paper Size</label>
            <select
              id="df-paper-size"
              className="df-modal-input"
              value={paperSize}
              onChange={(event) => setPaperSize(event.target.value as PaperSize)}
            >
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="Letter">Letter (8.5 × 11 in)</option>
              <option value="Legal">Legal (8.5 × 14 in)</option>
            </select>
          </div>

          <div className="df-modal-field">
            <label htmlFor="df-orientation">Orientation</label>
            <select
              id="df-orientation"
              className="df-modal-input"
              value={orientation}
              onChange={(event) => setOrientation(event.target.value as PageOrientation)}
            >
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>
        </div>

        <div className="df-modal-presets">
          <span className="df-modal-label">Margin Presets:</span>
          <button type="button" className="df-tool-btn" onClick={() => applyPreset(0.75)}>
            Normal (0.75&quot;)
          </button>
          <button type="button" className="df-tool-btn" onClick={() => applyPreset(0.5)}>
            Narrow (0.5&quot;)
          </button>
          <button type="button" className="df-tool-btn" onClick={() => applyPreset(1.25)}>
            Wide (1.25&quot;)
          </button>
        </div>

        <div className="df-modal-margins-grid">
          <div className="df-modal-field">
            <label htmlFor="df-margin-top">Top (in)</label>
            <input
              id="df-margin-top"
              type="number"
              step="0.05"
              min="0.25"
              max="2.5"
              className="df-modal-input"
              value={top}
              onChange={(event) => setTop(event.target.value)}
            />
          </div>
          <div className="df-modal-field">
            <label htmlFor="df-margin-bottom">Bottom (in)</label>
            <input
              id="df-margin-bottom"
              type="number"
              step="0.05"
              min="0.25"
              max="2.5"
              className="df-modal-input"
              value={bottom}
              onChange={(event) => setBottom(event.target.value)}
            />
          </div>
          <div className="df-modal-field">
            <label htmlFor="df-margin-left">Left (in)</label>
            <input
              id="df-margin-left"
              type="number"
              step="0.05"
              min="0.25"
              max="2.5"
              className="df-modal-input"
              value={left}
              onChange={(event) => setLeft(event.target.value)}
            />
          </div>
          <div className="df-modal-field">
            <label htmlFor="df-margin-right">Right (in)</label>
            <input
              id="df-margin-right"
              type="number"
              step="0.05"
              min="0.25"
              max="2.5"
              className="df-modal-input"
              value={right}
              onChange={(event) => setRight(event.target.value)}
            />
          </div>
        </div>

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
