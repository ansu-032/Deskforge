import { useState } from "react";
import type { SheetData } from "../types";

interface SheetTabsProps {
  sheets: SheetData[];
  activeIndex: number;
  onSelectSheet: (index: number) => void;
  onAddSheet: () => void;
  onRenameSheet: (index: number, nextName: string) => void;
  onDuplicateSheet: (index: number) => void;
  onDeleteSheet: (index: number) => void;
}

export function SheetTabs({
  sheets,
  activeIndex,
  onSelectSheet,
  onAddSheet,
  onRenameSheet,
  onDuplicateSheet,
  onDeleteSheet,
}: SheetTabsProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draftName, setDraftName] = useState("");

  function commitRename() {
    if (editingIndex === null) return;
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameSheet(editingIndex, trimmed);
    }
    setEditingIndex(null);
  }

  return (
    <div className="df-sheet-tabs-bar" role="tablist" aria-label="Worksheets">
      <button
        type="button"
        className="df-sheet-add-btn"
        title="Add New Sheet"
        onClick={onAddSheet}
      >
        +
      </button>

      <div className="df-sheet-tabs-list">
        {sheets.map((sheet, idx) => {
          const isActive = idx === activeIndex;
          if (editingIndex === idx) {
            return (
              <input
                key={`edit-${idx}`}
                type="text"
                autoFocus
                className="df-sheet-tab-input"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitRename();
                  } else if (e.key === "Escape") {
                    setEditingIndex(null);
                  }
                }}
              />
            );
          }

          return (
            <div
              key={`${sheet.name}-${idx}`}
              className={`df-sheet-tab ${isActive ? "is-active" : ""}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                className="df-sheet-tab-btn"
                title="Click to switch, double-click to rename"
                onClick={() => onSelectSheet(idx)}
                onDoubleClick={() => {
                  setEditingIndex(idx);
                  setDraftName(sheet.name);
                }}
              >
                {sheet.name}
              </button>
              {isActive && (
                <div className="df-sheet-tab-actions">
                  <button
                    type="button"
                    className="df-sheet-mini-btn"
                    title="Duplicate sheet"
                    onClick={() => onDuplicateSheet(idx)}
                  >
                    ⧉
                  </button>
                  {sheets.length > 1 && (
                    <button
                      type="button"
                      className="df-sheet-mini-btn df-sheet-mini-danger"
                      title="Delete sheet"
                      onClick={() => onDeleteSheet(idx)}
                    >
                      ×
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
