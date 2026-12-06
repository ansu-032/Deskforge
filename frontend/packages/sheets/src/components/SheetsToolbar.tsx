import { useEffect, useRef, useState } from "react";
import type { StarterTemplate } from "@deskforge/core-ui";
import type { BorderPreset } from "../engine/sheetOps";
import type { CellAlign, CellStyle, ChartType, NumberFormatKind } from "../types";

const TEXT_COLORS = ["#1b212c", "#475569", "#b91c1c", "#1d4ed8", "#15803d", "#7c3aed"];
const FILL_COLORS: Array<{ label: string; value: string | undefined }> = [
  { label: "None", value: undefined },
  { label: "Slate", value: "#f1f5f9" },
  { label: "Blue", value: "#dbeafe" },
  { label: "Green", value: "#dcfce7" },
  { label: "Amber", value: "#fef3c7" },
  { label: "Rose", value: "#ffe4e6" },
];

const NUMBER_FORMAT_OPTIONS: Array<{ value: NumberFormatKind; label: string }> = [
  { value: "auto", label: "Automatic" },
  { value: "number", label: "Number (1,000.00)" },
  { value: "currency_usd", label: "Currency ($)" },
  { value: "currency_inr", label: "Currency (₹)" },
  { value: "percent", label: "Percent (%)" },
  { value: "date", label: "Date (YYYY-MM-DD)" },
  { value: "text", label: "Plain Text" },
];

interface SheetsToolbarProps {
  hasBridge: boolean;
  saving: boolean;
  exportingPdf: boolean;
  canUndo: boolean;
  canRedo: boolean;
  activeStyle: CellStyle;
  isFrozenRows: boolean;
  isFrozenCols: boolean;
  hasFilter: boolean;
  hasMergeSelected: boolean;
  canMerge: boolean;
  findOpen: boolean;
  templates: StarterTemplate[];
  onNewWindow: () => void;
  onNewFromTemplate: (templateId: string) => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onExportPdf: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onApplyStyle: (patch: Partial<CellStyle>) => void;
  onApplyBorder: (preset: BorderPreset) => void;
  onToggleMerge: () => void;
  onToggleFreezeRow: () => void;
  onToggleFreezeCol: () => void;
  onToggleFilter: () => void;
  onInsertChart: (type: ChartType) => void;
  onOpenConditionalFormat: () => void;
  onSortAsc: () => void;
  onSortDesc: () => void;
  onInsertRow: () => void;
  onInsertCol: () => void;
  onToggleFind: () => void;
}

function usePopup() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return { open, setOpen, ref };
}

export function SheetsToolbar({
  hasBridge,
  saving,
  exportingPdf,
  canUndo,
  canRedo,
  activeStyle,
  isFrozenRows,
  isFrozenCols,
  hasFilter,
  hasMergeSelected,
  canMerge,
  findOpen,
  templates,
  onNewWindow,
  onNewFromTemplate,
  onOpen,
  onSave,
  onSaveAs,
  onExportPdf,
  onUndo,
  onRedo,
  onApplyStyle,
  onApplyBorder,
  onToggleMerge,
  onToggleFreezeRow,
  onToggleFreezeCol,
  onToggleFilter,
  onInsertChart,
  onOpenConditionalFormat,
  onSortAsc,
  onSortDesc,
  onInsertRow,
  onInsertCol,
  onToggleFind,
}: SheetsToolbarProps) {
  const tplMenu = usePopup();
  const fmtMenu = usePopup();
  const textColorMenu = usePopup();
  const fillMenu = usePopup();
  const borderMenu = usePopup();
  const chartMenu = usePopup();

  const activeFormat = activeStyle.numberFormat ?? "auto";
  const formatLabel = NUMBER_FORMAT_OPTIONS.find((f) => f.value === activeFormat)?.label ?? "Automatic";

  return (
    <div className="df-toolbar" role="toolbar" aria-label="Spreadsheet formatting">
      <div className="df-tool-group">
        <div className="df-split-btn" ref={tplMenu.ref}>
          <button
            type="button"
            className="df-tool-btn df-split-main"
            disabled={!hasBridge}
            title="New Workbook (Ctrl+N)"
            onClick={onNewWindow}
          >
            New
          </button>
          {templates.length > 0 && (
            <button
              type="button"
              className="df-tool-btn df-split-caret"
              disabled={!hasBridge}
              title="New from Template"
              aria-expanded={tplMenu.open}
              onClick={() => tplMenu.setOpen((p) => !p)}
            >
              ▾
            </button>
          )}
          {tplMenu.open && (
            <div className="df-dropdown-menu df-template-menu" role="menu">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  role="menuitem"
                  className="df-dropdown-option df-template-option"
                  onClick={() => {
                    tplMenu.setOpen(false);
                    onNewFromTemplate(tpl.id);
                  }}
                >
                  <span className="df-template-opt-name">{tpl.name}</span>
                  <span className="df-template-opt-desc">{tpl.description}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="df-tool-btn"
          disabled={!hasBridge}
          title="Open .xlsx or .csv (Ctrl+O)"
          onClick={onOpen}
        >
          Open
        </button>
        <button
          type="button"
          className="df-tool-btn df-tool-btn-primary"
          disabled={!hasBridge || saving}
          title="Save (Ctrl+S)"
          onClick={onSave}
        >
          {saving ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          className="df-tool-btn"
          disabled={!hasBridge || saving}
          title="Save As (Ctrl+Shift+S)"
          onClick={onSaveAs}
        >
          Save As
        </button>
        <button
          type="button"
          className="df-tool-btn"
          disabled={!hasBridge || exportingPdf}
          title="Export sheet as PDF"
          onClick={onExportPdf}
        >
          {exportingPdf ? "Exporting..." : "Export PDF"}
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          className="df-tool-btn"
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          onClick={onUndo}
        >
          ↶
        </button>
        <button
          type="button"
          className="df-tool-btn"
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          onClick={onRedo}
        >
          ↷
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          className={`df-tool-btn ${activeStyle.bold ? "is-active" : ""}`}
          title="Bold (Ctrl+B)"
          onClick={() => onApplyStyle({ bold: !activeStyle.bold })}
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          className={`df-tool-btn ${activeStyle.italic ? "is-active" : ""}`}
          title="Italic (Ctrl+I)"
          onClick={() => onApplyStyle({ italic: !activeStyle.italic })}
        >
          <em>I</em>
        </button>
        <button
          type="button"
          className={`df-tool-btn ${activeStyle.underline ? "is-active" : ""}`}
          title="Underline (Ctrl+U)"
          onClick={() => onApplyStyle({ underline: !activeStyle.underline })}
        >
          <span style={{ textDecoration: "underline" }}>U</span>
        </button>

        <div className="df-dropdown" ref={textColorMenu.ref}>
          <button
            type="button"
            className="df-tool-btn df-color-trigger"
            title="Text Color"
            onClick={() => textColorMenu.setOpen((p) => !p)}
          >
            <span>A</span>
            <span
              className="df-color-bar"
              style={{ backgroundColor: activeStyle.color ?? "var(--df-text)" }}
            />
          </button>
          {textColorMenu.open && (
            <div className="df-popover" role="dialog" aria-label="Text color">
              <div className="df-swatch-row">
                {TEXT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`df-swatch-btn ${activeStyle.color === hex ? "is-selected" : ""}`}
                    style={{ backgroundColor: hex }}
                    onClick={() => {
                      onApplyStyle({ color: hex });
                      textColorMenu.setOpen(false);
                    }}
                  />
                ))}
                <button
                  type="button"
                  className="df-swatch-btn"
                  title="Reset text color"
                  onClick={() => {
                    onApplyStyle({ color: undefined });
                    textColorMenu.setOpen(false);
                  }}
                >
                  ×
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="df-dropdown" ref={fillMenu.ref}>
          <button
            type="button"
            className="df-tool-btn df-tool-btn-has-swatch"
            title="Cell Fill Color"
            onClick={() => fillMenu.setOpen((p) => !p)}
          >
            <span>Fill</span>
            <span
              className="df-swatch-dot"
              style={{ backgroundColor: activeStyle.backgroundColor ?? "transparent" }}
            />
          </button>
          {fillMenu.open && (
            <div className="df-popover" role="dialog" aria-label="Cell fill color">
              <div className="df-swatch-row">
                {FILL_COLORS.map((sw) => (
                  <button
                    key={sw.label}
                    type="button"
                    title={sw.label}
                    className={`df-swatch-btn ${activeStyle.backgroundColor === sw.value ? "is-selected" : ""}`}
                    style={{ backgroundColor: sw.value ?? "var(--df-surface)" }}
                    onClick={() => {
                      onApplyStyle({ backgroundColor: sw.value });
                      fillMenu.setOpen(false);
                    }}
                  >
                    {sw.value === undefined ? "×" : ""}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="df-dropdown" ref={borderMenu.ref}>
          <button
            type="button"
            className="df-dropdown-trigger"
            title="Cell Borders"
            onClick={() => borderMenu.setOpen((p) => !p)}
          >
            <span>Borders</span>
            <span className="df-dropdown-caret">▾</span>
          </button>
          {borderMenu.open && (
            <div className="df-dropdown-menu" role="menu">
              {(
                [
                  ["all", "All Borders"],
                  ["outer", "Outside Box"],
                  ["bottom", "Bottom Border"],
                  ["bottom_double", "Bottom Double"],
                  ["top_bottom", "Top & Bottom"],
                  ["none", "Clear Borders"],
                ] as Array<[BorderPreset, string]>
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  role="menuitem"
                  className="df-dropdown-option"
                  onClick={() => {
                    onApplyBorder(preset);
                    borderMenu.setOpen(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        {(["left", "center", "right"] as CellAlign[]).map((align) => (
          <button
            key={align}
            type="button"
            className={`df-tool-btn ${activeStyle.textAlign === align ? "is-active" : ""}`}
            title={`Align ${align}`}
            onClick={() =>
              onApplyStyle({ textAlign: activeStyle.textAlign === align ? undefined : align })
            }
          >
            {align === "left" ? "L" : align === "center" ? "C" : "R"}
          </button>
        ))}
        <button
          type="button"
          className={`df-tool-btn ${activeStyle.wrapText ? "is-active" : ""}`}
          title="Wrap Text"
          onClick={() => onApplyStyle({ wrapText: !activeStyle.wrapText })}
        >
          Wrap
        </button>

        <div className="df-dropdown" ref={fmtMenu.ref}>
          <button
            type="button"
            className="df-dropdown-trigger"
            title="Number Format"
            aria-expanded={fmtMenu.open}
            onClick={() => fmtMenu.setOpen((p) => !p)}
          >
            <span>{formatLabel}</span>
            <span className="df-dropdown-caret">▾</span>
          </button>
          {fmtMenu.open && (
            <div className="df-dropdown-menu" role="listbox">
              {NUMBER_FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={activeFormat === opt.value}
                  className={`df-dropdown-option ${activeFormat === opt.value ? "is-selected" : ""}`}
                  onClick={() => {
                    onApplyStyle({ numberFormat: opt.value });
                    fmtMenu.setOpen(false);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          className={`df-tool-btn ${hasMergeSelected ? "is-active" : ""}`}
          disabled={!canMerge && !hasMergeSelected}
          title={hasMergeSelected ? "Unmerge cells" : "Merge selected cells"}
          onClick={onToggleMerge}
        >
          {hasMergeSelected ? "Unmerge" : "Merge"}
        </button>
        <button
          type="button"
          className={`df-tool-btn ${isFrozenRows ? "is-active" : ""}`}
          title="Freeze Top Row"
          onClick={onToggleFreezeRow}
        >
          Freeze Row
        </button>
        <button
          type="button"
          className={`df-tool-btn ${isFrozenCols ? "is-active" : ""}`}
          title="Freeze First Column"
          onClick={onToggleFreezeCol}
        >
          Freeze Col
        </button>
        <button
          type="button"
          className={`df-tool-btn ${hasFilter ? "is-active" : ""}`}
          title="Toggle Auto-Filter on Selection"
          onClick={onToggleFilter}
        >
          Filter
        </button>

        <div className="df-dropdown" ref={chartMenu.ref}>
          <button
            type="button"
            className="df-dropdown-trigger"
            title="Insert Chart from Selection"
            onClick={() => chartMenu.setOpen((p) => !p)}
          >
            <span>Chart</span>
            <span className="df-dropdown-caret">▾</span>
          </button>
          {chartMenu.open && (
            <div className="df-dropdown-menu" role="menu">
              {(
                [
                  ["bar", "Bar Chart"],
                  ["line", "Line Chart"],
                  ["pie", "Pie Chart"],
                ] as Array<[ChartType, string]>
              ).map(([cType, label]) => (
                <button
                  key={cType}
                  type="button"
                  role="menuitem"
                  className="df-dropdown-option"
                  onClick={() => {
                    onInsertChart(cType);
                    chartMenu.setOpen(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="df-tool-btn"
          title="Conditional Formatting Rules"
          onClick={onOpenConditionalFormat}
        >
          Cond. Format
        </button>
        <button type="button" className="df-tool-btn" title="Sort Ascending" onClick={onSortAsc}>
          A→Z
        </button>
        <button type="button" className="df-tool-btn" title="Sort Descending" onClick={onSortDesc}>
          Z→A
        </button>
        <button type="button" className="df-tool-btn" title="Insert Row Above" onClick={onInsertRow}>
          + Row
        </button>
        <button type="button" className="df-tool-btn" title="Insert Column Left" onClick={onInsertCol}>
          + Col
        </button>
        <button
          type="button"
          className={`df-tool-btn ${findOpen ? "is-active" : ""}`}
          title="Find & Replace (Ctrl+F)"
          onClick={onToggleFind}
        >
          Find
        </button>
      </div>
    </div>
  );
}
