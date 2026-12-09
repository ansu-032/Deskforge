import { useEffect, useState } from "react";
import { cellKey, colIndexToLetter, parseCellRef } from "../engine/address";
import { formatDisplayValue } from "../engine/format";
import type { ChartConfig, ChartType, SheetData } from "../types";
import { ChartSvgPreview } from "./ChartOverlay";

interface ChartEditorModalProps {
  chart: ChartConfig | null;
  sheet: SheetData;
  selectionRangeText: string;
  onSave: (next: ChartConfig) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

function parseRangeBounds(rangeStr: string): { sr: number; sc: number; er: number; ec: number } {
  const parts = rangeStr.split(":");
  const a = parts[0] ? parseCellRef(parts[0]) : null;
  const b = parts[1] ? parseCellRef(parts[1]) : null;
  if (!a || !b) return { sr: 0, sc: 0, er: 4, ec: 2 };
  return {
    sr: Math.min(a.row, b.row),
    sc: Math.min(a.col, b.col),
    er: Math.max(a.row, b.row),
    ec: Math.max(a.col, b.col),
  };
}

function formatBounds(sr: number, sc: number, er: number, ec: number): string {
  const minR = Math.max(0, Math.min(sr, er));
  const maxR = Math.max(minR + 1, er);
  const minC = Math.max(0, Math.min(sc, ec));
  const maxC = Math.max(minC, ec);
  return `${colIndexToLetter(minC)}${minR + 1}:${colIndexToLetter(maxC)}${maxR + 1}`;
}

export function ChartEditorModal({
  chart,
  sheet,
  selectionRangeText,
  onSave,
  onDelete,
  onClose,
}: ChartEditorModalProps) {
  const [draft, setDraft] = useState<ChartConfig | null>(chart);

  useEffect(() => {
    setDraft(chart);
  }, [chart]);

  useEffect(() => {
    if (!chart) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [chart, onClose]);

  if (!draft) return null;

  const bounds = parseRangeBounds(draft.dataRange);
  const colOptions: Array<{ idx: number; label: string }> = [];
  const maxScanCols = Math.min(sheet.colCount, 20);
  for (let c = 0; c < maxScanCols; c += 1) {
    const cell = sheet.cells[cellKey(bounds.sr, c)] ?? sheet.cells[cellKey(0, c)];
    const txt = cell ? formatDisplayValue(cell.value, cell.style?.numberFormat).trim() : "";
    colOptions.push({ idx: c, label: txt ? `${colIndexToLetter(c)} — ${txt.slice(0, 18)}` : `Column ${colIndexToLetter(c)}` });
  }

  return (
    <div className="df-modal-backdrop" onMouseDown={onClose}>
      <div
        className="df-modal df-chart-editor-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Visual Chart Editor"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="df-modal-header">
          <h3 className="df-modal-title">Visual Chart Editor &amp; Preview</h3>
          <button type="button" className="df-tool-btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="df-chart-editor-grid">
          <div className="df-chart-editor-controls">
            <label className="df-cf-field">
              <span>Chart Title</span>
              <input
                type="text"
                className="df-cf-input"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>

            <div className="df-cf-field">
              <span>Chart Type</span>
              <div className="df-chart-type-pills">
                {(["bar", "line", "pie"] as ChartType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`df-tool-btn ${draft.type === t ? "is-active" : ""}`}
                    onClick={() => setDraft({ ...draft, type: t })}
                  >
                    {t.charAt(0).toUpperCase() + t.slice(1)} Chart
                  </button>
                ))}
              </div>
            </div>

            <div className="df-cf-field">
              <div className="df-chart-range-head">
                <span>Data Range</span>
                <button
                  type="button"
                  className="df-tool-btn"
                  onClick={() => setDraft({ ...draft, dataRange: selectionRangeText })}
                >
                  Use Selection ({selectionRangeText})
                </button>
              </div>
              <input
                type="text"
                className="df-cf-input"
                value={draft.dataRange}
                onChange={(e) => setDraft({ ...draft, dataRange: e.target.value.toUpperCase() })}
              />
            </div>

            <div className="df-chart-pickers-row">
              <label className="df-cf-field">
                <span>Start Column</span>
                <select
                  className="df-cf-input"
                  value={bounds.sc}
                  onChange={(e) => {
                    const nextSc = Number(e.target.value);
                    setDraft({
                      ...draft,
                      dataRange: formatBounds(bounds.sr, nextSc, bounds.er, Math.max(nextSc + 1, bounds.ec)),
                    });
                  }}
                >
                  {colOptions.map((c) => (
                    <option key={c.idx} value={c.idx}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="df-cf-field">
                <span>End Column</span>
                <select
                  className="df-cf-input"
                  value={bounds.ec}
                  onChange={(e) => {
                    const nextEc = Math.max(bounds.sc, Number(e.target.value));
                    setDraft({
                      ...draft,
                      dataRange: formatBounds(bounds.sr, bounds.sc, bounds.er, nextEc),
                    });
                  }}
                >
                  {colOptions.filter((c) => c.idx >= bounds.sc).map((c) => (
                    <option key={c.idx} value={c.idx}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="df-chart-pickers-row">
              <label className="df-cf-field">
                <span>Start Row</span>
                <input
                  type="number"
                  min={1}
                  max={sheet.rowCount}
                  className="df-cf-input"
                  value={bounds.sr + 1}
                  onChange={(e) => {
                    const nextSr = Math.max(0, Number.parseInt(e.target.value || "1", 10) - 1);
                    setDraft({
                      ...draft,
                      dataRange: formatBounds(nextSr, bounds.sc, Math.max(nextSr + 1, bounds.er), bounds.ec),
                    });
                  }}
                />
              </label>
              <label className="df-cf-field">
                <span>End Row</span>
                <input
                  type="number"
                  min={2}
                  max={sheet.rowCount}
                  className="df-cf-input"
                  value={bounds.er + 1}
                  onChange={(e) => {
                    const nextEr = Math.max(bounds.sr + 1, Number.parseInt(e.target.value || "2", 10) - 1);
                    setDraft({
                      ...draft,
                      dataRange: formatBounds(bounds.sr, bounds.sc, nextEr, bounds.ec),
                    });
                  }}
                />
              </label>
            </div>

            <div className="df-cf-field">
              <span>Chart Size Preset</span>
              <div className="df-chart-type-pills">
                {[
                  { label: "Compact", w: 320, h: 220 },
                  { label: "Standard", w: 400, h: 260 },
                  { label: "Wide", w: 540, h: 320 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className={`df-tool-btn ${draft.width === preset.w && draft.height === preset.h ? "is-active" : ""}`}
                    onClick={() => setDraft({ ...draft, width: preset.w, height: preset.h })}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="df-chart-editor-preview">
            <div className="df-chart-preview-title">{draft.title || "Chart Preview"}</div>
            <ChartSvgPreview chart={draft} sheet={sheet} width={360} height={240} />
          </div>
        </div>

        <div className="df-modal-footer-actions">
          <button
            type="button"
            className="df-tool-btn df-sheet-mini-danger"
            onClick={() => {
              onDelete(draft.id);
              onClose();
            }}
          >
            Delete Chart
          </button>
          <div className="df-recovery-actions">
            <button type="button" className="df-tool-btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="df-tool-btn df-tool-btn-primary"
              onClick={() => {
                onSave({
                  ...draft,
                  title: draft.title.trim() || "Chart",
                  dataRange: draft.dataRange.trim() || chart?.dataRange || "A1:C5",
                });
                onClose();
              }}
            >
              Apply Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
