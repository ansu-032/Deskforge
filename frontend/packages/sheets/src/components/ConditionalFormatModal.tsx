import { useState } from "react";
import { formatCellRef } from "../engine/address";
import type { ConditionalOperator, ConditionalRule, MergeRange } from "../types";

const HIGHLIGHT_PRESETS: Array<{ label: string; bg: string; fg: string }> = [
  { label: "Green Fill", bg: "#dcfce7", fg: "#166534" },
  { label: "Red Fill", bg: "#fee2e2", fg: "#991b1b" },
  { label: "Amber Fill", bg: "#fef3c7", fg: "#92400e" },
  { label: "Blue Fill", bg: "#dbeafe", fg: "#1e40af" },
];

interface ConditionalFormatModalProps {
  open: boolean;
  selectionRange: MergeRange;
  rules: ConditionalRule[];
  onAddRule: (rule: ConditionalRule) => void;
  onDeleteRule: (id: string) => void;
  onClose: () => void;
}

export function ConditionalFormatModal({
  open,
  selectionRange,
  rules,
  onAddRule,
  onDeleteRule,
  onClose,
}: ConditionalFormatModalProps) {
  const [operator, setOperator] = useState<ConditionalOperator>("gt");
  const [value1, setValue1] = useState("100");
  const [value2, setValue2] = useState("500");
  const [presetIdx, setPresetIdx] = useState(0);

  if (!open) return null;

  const selLabel = `${formatCellRef(selectionRange.startRow, selectionRange.startCol)}:${formatCellRef(
    selectionRange.endRow,
    selectionRange.endCol,
  )}`;

  function handleAdd() {
    if (!value1.trim()) return;
    const preset = HIGHLIGHT_PRESETS[presetIdx] ?? HIGHLIGHT_PRESETS[0];
    onAddRule({
      id: `cf_${Date.now()}`,
      range: selectionRange,
      operator,
      value1: value1.trim(),
      ...(operator === "between" ? { value2: value2.trim() } : {}),
      backgroundColor: preset.bg,
      color: preset.fg,
    });
  }

  return (
    <div className="df-modal-backdrop" role="dialog" aria-modal="true" aria-label="Conditional Formatting">
      <div className="df-modal">
        <div className="df-modal-header">
          <h3 className="df-modal-title">Conditional Formatting ({selLabel})</h3>
          <button type="button" className="df-tool-btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="df-modal-body">
          <div className="df-cf-form">
            <label className="df-cf-field">
              <span>Condition</span>
              <select
                className="df-cf-input"
                value={operator}
                onChange={(e) => setOperator(e.target.value as ConditionalOperator)}
              >
                <option value="gt">Greater than</option>
                <option value="lt">Less than</option>
                <option value="between">Between</option>
                <option value="equals">Equal to</option>
                <option value="contains">Text contains</option>
              </select>
            </label>

            <label className="df-cf-field">
              <span>{operator === "between" ? "Minimum" : "Value"}</span>
              <input
                type="text"
                className="df-cf-input"
                value={value1}
                onChange={(e) => setValue1(e.target.value)}
              />
            </label>

            {operator === "between" && (
              <label className="df-cf-field">
                <span>Maximum</span>
                <input
                  type="text"
                  className="df-cf-input"
                  value={value2}
                  onChange={(e) => setValue2(e.target.value)}
                />
              </label>
            )}

            <div className="df-cf-field">
              <span>Highlight Style</span>
              <div className="df-swatch-row">
                {HIGHLIGHT_PRESETS.map((p, idx) => (
                  <button
                    key={p.label}
                    type="button"
                    className={`df-cf-preset-btn ${presetIdx === idx ? "is-selected" : ""}`}
                    style={{ backgroundColor: p.bg, color: p.fg }}
                    onClick={() => setPresetIdx(idx)}
                  >
                    Aa
                  </button>
                ))}
              </div>
            </div>

            <button type="button" className="df-tool-btn df-tool-btn-primary" onClick={handleAdd}>
              Add Rule to {selLabel}
            </button>
          </div>

          {rules.length > 0 && (
            <div className="df-cf-list">
              <div className="df-cf-list-title">Active Rules</div>
              {rules.map((rule) => {
                const rngText = `${formatCellRef(rule.range.startRow, rule.range.startCol)}:${formatCellRef(
                  rule.range.endRow,
                  rule.range.endCol,
                )}`;
                return (
                  <div key={rule.id} className="df-cf-item">
                    <span
                      className="df-cf-badge"
                      style={{ backgroundColor: rule.backgroundColor, color: rule.color }}
                    >
                      {rngText}
                    </span>
                    <span className="df-cf-rule-desc">
                      {rule.operator} {rule.value1}
                      {rule.operator === "between" && rule.value2 ? ` and ${rule.value2}` : ""}
                    </span>
                    <button
                      type="button"
                      className="df-tool-btn"
                      onClick={() => onDeleteRule(rule.id)}
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
