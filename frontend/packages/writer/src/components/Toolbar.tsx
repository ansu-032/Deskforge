import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import type { StarterTemplate } from "@deskforge/core-ui";
import type { BulletStyle, NumberStyle } from "../extensions/styledLists";
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AutoCorrectIcon,
  BulletListIcon,
  ChecklistIcon,
  ClearFormatIcon,
  HeaderFooterIcon,
  HighlightIcon,
  HorizontalRuleIcon,
  ImageIcon,
  LineSpacingIcon,
  LinkIcon,
  NumberedListIcon,
  PageBreakIcon,
  PageSetupIcon,
  QuoteIcon,
  RedoIcon,
  SearchIcon,
  SpellcheckIcon,
  TableIcon,
  UndoIcon,
} from "./ToolbarIcons";

interface ToolbarProps {
  editor: Editor | null;
  hasBridge: boolean;
  saving: boolean;
  exportingPdf: boolean;
  findOpen: boolean;
  spellcheck: boolean;
  autoCorrect: boolean;
  templates: StarterTemplate[];
  linkRequestId: number;
  onNewWindow: () => void;
  onNewFromTemplate: (templateId: string) => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onExportPdf: () => void;
  onInsertImage: () => void;
  onOpenUrl: (url: string) => void;
  onOpenPageSetup: () => void;
  onApplyMarginPreset: (top: number, bottom: number, left: number, right: number) => void;
  onOpenHeaderFooter: () => void;
  onOpenShortcuts: () => void;
  onToggleSpellcheck: () => void;
  onToggleAutoCorrect: () => void;
  onToggleFind: () => void;
}

type BlockStyleValue = "paragraph" | "h1" | "h2" | "h3";

interface DropdownOption {
  value: string;
  label: string;
  fontFamily?: string;
}

const BLOCK_STYLE_OPTIONS: readonly DropdownOption[] = [
  { value: "paragraph", label: "Normal" },
  { value: "h1", label: "Heading 1" },
  { value: "h2", label: "Heading 2" },
  { value: "h3", label: "Heading 3" },
];

const OFFICE_FONT_NAMES: readonly string[] = [
  "Arial",
  "Arial Black",
  "Calibri",
  "Cambria",
  "Comic Sans MS",
  "Consolas",
  "Courier New",
  "EB Garamond",
  "Garamond",
  "Georgia",
  "Impact",
  "Inter",
  "Lato",
  "Lexend",
  "Lobster",
  "Lora",
  "Merriweather",
  "Montserrat",
  "Nunito",
  "Open Sans",
  "Oswald",
  "Pacifico",
  "Playfair Display",
  "Poppins",
  "PT Sans",
  "PT Serif",
  "Raleway",
  "Roboto",
  "Roboto Mono",
  "Roboto Serif",
  "Segoe UI",
  "Tahoma",
  "Times New Roman",
  "Trebuchet MS",
  "Ubuntu",
  "Verdana",
];

const FONT_SIZE_OPTIONS: readonly DropdownOption[] = [
  { value: "", label: "Size" },
  { value: "10pt", label: "10 pt" },
  { value: "11pt", label: "11 pt" },
  { value: "12pt", label: "12 pt" },
  { value: "14pt", label: "14 pt" },
  { value: "16pt", label: "16 pt" },
  { value: "18pt", label: "18 pt" },
  { value: "24pt", label: "24 pt" },
  { value: "32pt", label: "32 pt" },
  { value: "48pt", label: "48 pt" },
];

const LINE_HEIGHT_OPTIONS: readonly DropdownOption[] = [
  { value: "", label: "Spacing" },
  { value: "1.0", label: "1.0" },
  { value: "1.15", label: "1.15" },
  { value: "1.5", label: "1.5" },
  { value: "2.0", label: "2.0" },
];

const DEFAULT_FONT_SIZE_PT = 11;
const MIN_FONT_SIZE_PT = 8;
const MAX_FONT_SIZE_PT = 72;

function parseFontSizePt(value: string): number {
  if (!value) return DEFAULT_FONT_SIZE_PT;
  const parsed = Number.parseFloat(value.replace(/pt$/i, "").trim());
  if (!Number.isFinite(parsed)) return DEFAULT_FONT_SIZE_PT;
  return Math.round(parsed);
}

const TEXT_COLORS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: "#1b212c", label: "Ink Black" },
  { hex: "#4b5563", label: "Slate Gray" },
  { hex: "#b91c1c", label: "Crimson" },
  { hex: "#c2410c", label: "Burnt Orange" },
  { hex: "#15803d", label: "Forest Green" },
  { hex: "#1d4ed8", label: "Royal Blue" },
  { hex: "#6d28d9", label: "Deep Purple" },
  { hex: "#be185d", label: "Rose" },
];

const HIGHLIGHT_COLORS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: "#fef08a", label: "Yellow" },
  { hex: "#bbf7d0", label: "Green" },
  { hex: "#bae6fd", label: "Blue" },
  { hex: "#fbcfe8", label: "Pink" },
  { hex: "#fecaca", label: "Red" },
  { hex: "#e5e7eb", label: "Gray" },
];

function currentBlockStyle(editor: Editor | null): BlockStyleValue {
  if (!editor) return "paragraph";
  if (editor.isActive("heading", { level: 1 })) return "h1";
  if (editor.isActive("heading", { level: 2 })) return "h2";
  if (editor.isActive("heading", { level: 3 })) return "h3";
  return "paragraph";
}

function useDismissiblePopup() {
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

  return { open, setOpen, containerRef };
}

interface DropdownMenuProps {
  label: string;
  disabled: boolean;
  value: string;
  options: readonly DropdownOption[];
  minWidth?: number;
  maxWidth?: number;
  searchable?: boolean;
  triggerIcon?: ReactNode;
  hideLabelText?: boolean;
  onSelect: (value: string) => void;
}

function DropdownMenu({
  label,
  disabled,
  value,
  options,
  minWidth = 104,
  maxWidth,
  searchable = false,
  triggerIcon,
  hideLabelText = false,
  onSelect,
}: DropdownMenuProps) {
  const { open, setOpen, containerRef } = useDismissiblePopup();
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const activeOption = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (open && searchable) {
      setQuery("");
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [open, searchable]);

  const filteredOptions =
    searchable && query.trim()
      ? options.filter(
        (opt) =>
          opt.value === "" || opt.label.toLowerCase().includes(query.trim().toLowerCase()),
      )
      : options;

  return (
    <div className="df-dropdown" ref={containerRef}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={label}
        className={`df-dropdown-trigger ${hideLabelText ? "df-dropdown-trigger-icon" : ""}`}
        style={hideLabelText ? undefined : { minWidth, maxWidth }}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        {triggerIcon ? (
          <span className="df-dropdown-icon-wrap">{triggerIcon}</span>
        ) : null}
        {!hideLabelText && <span className="df-dropdown-label">{activeOption.label}</span>}
        <span className="df-dropdown-caret" aria-hidden="true" />
      </button>

      {open && (
        <div className="df-dropdown-popover">
          {searchable && (
            <div className="df-dropdown-search-wrap">
              <input
                ref={searchInputRef}
                type="text"
                className="df-dropdown-search"
                placeholder={`Filter ${label.toLowerCase()}...`}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          )}
          <ul className="df-dropdown-menu" role="listbox" aria-label={label}>
            {filteredOptions.length === 0 ? (
              <li className="df-dropdown-empty">No matching fonts</li>
            ) : (
              filteredOptions.map((option) => {
                const selected = option.value === value;
                return (
                  <li key={option.value || "__default"} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      className={`df-dropdown-item df-dropdown-item-${option.value || "default"} ${selected ? "is-selected" : ""}`}
                      style={option.fontFamily ? { fontFamily: option.fontFamily } : undefined}
                      onClick={() => {
                        setOpen(false);
                        onSelect(option.value);
                      }}
                    >
                      {option.label}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

interface ColorMenuProps {
  label: string;
  disabled: boolean;
  activeColor: string | null;
  swatches: ReadonlyArray<{ hex: string; label: string }>;
  resetLabel: string;
  triggerContent: ReactNode;
  onPick: (hex: string) => void;
  onReset: () => void;
}

function ColorMenu({
  label,
  disabled,
  activeColor,
  swatches,
  resetLabel,
  triggerContent,
  onPick,
  onReset,
}: ColorMenuProps) {
  const { open, setOpen, containerRef } = useDismissiblePopup();

  return (
    <div className="df-dropdown" ref={containerRef}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        title={label}
        className="df-tool-btn df-color-btn"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        {triggerContent}
      </button>

      {open && (
        <div className="df-color-popover" role="dialog" aria-label={label}>
          <div className="df-swatch-grid">
            {swatches.map((swatch) => {
              const selected = activeColor?.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.label}
                  aria-label={swatch.label}
                  className={`df-swatch ${selected ? "is-selected" : ""}`}
                  style={{ backgroundColor: swatch.hex }}
                  onClick={() => {
                    setOpen(false);
                    onPick(swatch.hex);
                  }}
                />
              );
            })}
          </div>
          <button
            type="button"
            className="df-color-reset"
            onClick={() => {
              setOpen(false);
              onReset();
            }}
          >
            {resetLabel}
          </button>
        </div>
      )}
    </div>
  );
}

const BULLET_STYLE_OPTIONS: ReadonlyArray<{ value: BulletStyle; label: string }> = [
  { value: "disc", label: "•  Disc (Default)" },
  { value: "circle", label: "◦  Circle" },
  { value: "square", label: "▪  Square" },
  { value: "dash", label: "–  Dash" },
];

const NUMBER_STYLE_OPTIONS: ReadonlyArray<{ value: NumberStyle; label: string }> = [
  { value: "decimal", label: "1, 2, 3  Decimal" },
  { value: "lower-alpha", label: "a, b, c  Lowercase" },
  { value: "upper-alpha", label: "A, B, C  Uppercase" },
  { value: "lower-roman", label: "i, ii, iii  Roman Lower" },
  { value: "upper-roman", label: "I, II, III  Roman Upper" },
];

interface SplitListMenuProps {
  label: string;
  icon: ReactNode;
  disabled: boolean;
  active: boolean;
  selectedStyle: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onToggle: () => void;
  onSelectStyle: (style: string) => void;
}

function SplitListMenu({
  label,
  icon,
  disabled,
  active,
  selectedStyle,
  options,
  onToggle,
  onSelectStyle,
}: SplitListMenuProps) {
  const { open, setOpen, containerRef } = useDismissiblePopup();

  return (
    <div className="df-dropdown df-split-group" ref={containerRef}>
      <button
        type="button"
        aria-label={label}
        className={`df-tool-btn df-icon-btn df-split-main ${active ? "is-active" : ""}`}
        disabled={disabled}
        title={label}
        onClick={onToggle}
      >
        {icon}
      </button>
      <button
        type="button"
        aria-label={`${label} style`}
        aria-expanded={open}
        title={`${label} style`}
        className={`df-tool-btn df-icon-btn df-split-caret ${active ? "is-active" : ""}`}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="df-dropdown-caret" aria-hidden="true" />
      </button>

      {open && (
        <div className="df-dropdown-popover">
          <ul className="df-dropdown-menu" role="listbox" aria-label={`${label} styles`}>
            {options.map((opt) => {
              const isSelected = active && selectedStyle === opt.value;
              return (
                <li key={opt.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    className={`df-dropdown-item ${isSelected ? "is-selected" : ""}`}
                    onClick={() => {
                      setOpen(false);
                      onSelectStyle(opt.value);
                    }}
                  >
                    {opt.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function TableInsertMenu({
  disabled,
  active,
  onInsert,
}: {
  disabled: boolean;
  active: boolean;
  onInsert: (rows: number, cols: number) => void;
}) {
  const { open, setOpen, containerRef } = useDismissiblePopup();
  const [hoverRow, setHoverRow] = useState(3);
  const [hoverCol, setHoverCol] = useState(3);
  const [customRows, setCustomRows] = useState("8");
  const [customCols, setCustomCols] = useState("6");

  function handleCustomInsert(event: React.FormEvent) {
    event.preventDefault();
    const rows = Math.min(50, Math.max(1, Number.parseInt(customRows, 10) || 1));
    const cols = Math.min(20, Math.max(1, Number.parseInt(customCols, 10) || 1));
    setOpen(false);
    onInsert(rows, cols);
  }

  return (
    <div className="df-dropdown" ref={containerRef}>
      <button
        type="button"
        aria-label="Insert table"
        aria-expanded={open}
        title="Insert Table"
        className={`df-tool-btn df-icon-btn ${active ? "is-active" : ""}`}
        disabled={disabled}
        onClick={() => {
          setHoverRow(3);
          setHoverCol(3);
          setOpen((prev) => !prev);
        }}
      >
        <TableIcon />
      </button>

      {open && (
        <div className="df-table-popover" role="dialog" aria-label="Insert table size">
          <div className="df-table-grid-title">
            Insert {hoverRow} × {hoverCol} table
          </div>
          <div className="df-table-grid">
            {Array.from({ length: 6 }, (_, rIdx) =>
              Array.from({ length: 6 }, (_, cIdx) => {
                const row = rIdx + 1;
                const col = cIdx + 1;
                const highlighted = row <= hoverRow && col <= hoverCol;
                return (
                  <button
                    key={`${row}-${col}`}
                    type="button"
                    aria-label={`${row} by ${col} table`}
                    className={`df-table-grid-cell ${highlighted ? "is-highlighted" : ""}`}
                    onMouseEnter={() => {
                      setHoverRow(row);
                      setHoverCol(col);
                    }}
                    onClick={() => {
                      setOpen(false);
                      onInsert(row, col);
                    }}
                  />
                );
              }),
            )}
          </div>

          <form className="df-table-custom-form" onSubmit={handleCustomInsert}>
            <span className="df-table-custom-label">Custom</span>
            <input
              type="number"
              min={1}
              max={50}
              aria-label="Custom table rows"
              className="df-table-custom-input"
              value={customRows}
              onChange={(event) => setCustomRows(event.target.value)}
            />
            <span className="df-table-custom-x">×</span>
            <input
              type="number"
              min={1}
              max={20}
              aria-label="Custom table columns"
              className="df-table-custom-input"
              value={customCols}
              onChange={(event) => setCustomCols(event.target.value)}
            />
            <button type="submit" className="df-tool-btn df-table-custom-btn">
              Add
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function normalizeHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

function LinkMenu({
  editor,
  requestId,
  onOpenUrl,
}: {
  editor: Editor | null;
  requestId: number;
  onOpenUrl: (url: string) => void;
}) {
  const { open, setOpen, containerRef } = useDismissiblePopup();
  const [urlInput, setUrlInput] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeHref = editor ? (editor.getAttributes("link").href as string | undefined) : undefined;
  const isActive = Boolean(editor?.isActive("link"));

  useEffect(() => {
    if (requestId > 0 && editor) {
      const href = (editor.getAttributes("link").href as string | undefined) ?? "";
      setUrlInput(href);
      setOpen(true);
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    }
  }, [requestId, editor, setOpen]);

  function handleOpenPopover() {
    if (!editor) return;
    setUrlInput(activeHref ?? "");
    setOpen((prev) => !prev);
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  }

  function handleApply(event: React.FormEvent) {
    event.preventDefault();
    if (!editor) return;
    const normalized = normalizeHref(urlInput);
    if (!normalized) {
      editor.chain().focus().unsetLink().run();
      setOpen(false);
      return;
    }

    const { from, to } = editor.state.selection;
    if (to > from || isActive) {
      editor.chain().focus().extendMarkRange("link").setLink({ href: normalized }).run();
    } else {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: urlInput.trim(),
          marks: [{ type: "link", attrs: { href: normalized } }],
        })
        .run();
    }
    setOpen(false);
  }

  return (
    <div className="df-dropdown" ref={containerRef}>
      <button
        type="button"
        aria-label="Insert or edit link"
        aria-expanded={open}
        title="Insert Link (Ctrl+K)"
        className={`df-tool-btn df-icon-btn ${isActive ? "is-active" : ""}`}
        disabled={!editor}
        onClick={handleOpenPopover}
      >
        <LinkIcon />
      </button>

      {open && (
        <form className="df-link-popover" onSubmit={handleApply}>
          <input
            ref={inputRef}
            type="text"
            className="df-link-input"
            placeholder="https://example.com"
            aria-label="Link URL"
            value={urlInput}
            onChange={(event) => setUrlInput(event.target.value)}
          />
          <div className="df-link-actions">
            <button type="submit" className="df-tool-btn df-tool-btn-primary">
              Apply
            </button>
            {activeHref && (
              <>
                <button
                  type="button"
                  className="df-tool-btn"
                  onClick={() => {
                    onOpenUrl(activeHref);
                    setOpen(false);
                  }}
                >
                  Open
                </button>
                <button
                  type="button"
                  className="df-tool-btn df-tool-btn-danger"
                  onClick={() => {
                    editor?.chain().focus().extendMarkRange("link").unsetLink().run();
                    setOpen(false);
                  }}
                >
                  Remove
                </button>
              </>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

const PARAGRAPH_SPACE_OPTIONS: readonly DropdownOption[] = [
  { value: "", label: "Auto" },
  { value: "0pt", label: "0 pt" },
  { value: "6pt", label: "6 pt" },
  { value: "12pt", label: "12 pt" },
  { value: "18pt", label: "18 pt" },
];

function SpacingMenu({
  editor,
  lineHeight,
  spaceBefore,
  spaceAfter,
  onSelectLineHeight,
}: {
  editor: Editor | null;
  lineHeight: string;
  spaceBefore: string;
  spaceAfter: string;
  onSelectLineHeight: (value: string) => void;
}) {
  const { open, setOpen, containerRef } = useDismissiblePopup();

  return (
    <div className="df-dropdown" ref={containerRef}>
      <button
        type="button"
        aria-label="Line & paragraph spacing"
        aria-expanded={open}
        title="Line & paragraph spacing"
        className="df-dropdown-trigger df-dropdown-trigger-icon"
        disabled={!editor}
        onClick={() => setOpen((prev) => !prev)}
      >
        <LineSpacingIcon />
        <span className="df-dropdown-caret">▾</span>
      </button>

      {open && (
        <div className="df-popover df-spacing-popover" role="dialog" aria-label="Line & paragraph spacing">
          <div className="df-spacing-section">
            <span className="df-spacing-heading">Line Spacing</span>
            <div className="df-spacing-chips">
              {LINE_HEIGHT_OPTIONS.map((opt) => (
                <button
                  key={`lh-${opt.value || "default"}`}
                  type="button"
                  className={`df-chip-btn ${lineHeight === opt.value ? "is-selected" : ""}`}
                  onClick={() => onSelectLineHeight(opt.value)}
                >
                  {opt.value === "" ? "Default" : opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="df-spacing-section">
            <span className="df-spacing-heading">Space Before Paragraph</span>
            <div className="df-spacing-chips">
              {PARAGRAPH_SPACE_OPTIONS.map((opt) => (
                <button
                  key={`sb-${opt.value || "auto"}`}
                  type="button"
                  className={`df-chip-btn ${spaceBefore === opt.value ? "is-selected" : ""}`}
                  onClick={() =>
                    editor
                      ?.chain()
                      .focus()
                      .setParagraphSpacing({ spaceBefore: opt.value || null })
                      .run()
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="df-spacing-section">
            <span className="df-spacing-heading">Space After Paragraph</span>
            <div className="df-spacing-chips">
              {PARAGRAPH_SPACE_OPTIONS.map((opt) => (
                <button
                  key={`sa-${opt.value || "auto"}`}
                  type="button"
                  className={`df-chip-btn ${spaceAfter === opt.value ? "is-selected" : ""}`}
                  onClick={() =>
                    editor
                      ?.chain()
                      .focus()
                      .setParagraphSpacing({ spaceAfter: opt.value || null })
                      .run()
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TemplateNewControl({
  hasBridge,
  templates,
  onNewWindow,
  onNewFromTemplate,
}: {
  hasBridge: boolean;
  templates: StarterTemplate[];
  onNewWindow: () => void;
  onNewFromTemplate: (templateId: string) => void;
}) {
  const { open, setOpen, containerRef } = useDismissiblePopup();

  return (
    <div className="df-split-btn" ref={containerRef}>
      <button
        type="button"
        className="df-tool-btn df-split-main"
        disabled={!hasBridge}
        title="New Blank Window (Ctrl+N)"
        onClick={onNewWindow}
      >
        New
      </button>
      {templates.length > 0 && (
        <button
          type="button"
          className="df-tool-btn df-split-caret"
          aria-label="New from template"
          aria-expanded={open}
          disabled={!hasBridge}
          title="New from Template"
          onClick={() => setOpen((prev) => !prev)}
        >
          ▾
        </button>
      )}
      {open && templates.length > 0 && (
        <div className="df-dropdown-popover df-template-popover" role="menu">
          <ul className="df-dropdown-menu">
            {templates.map((tpl) => (
              <li key={tpl.id}>
                <button
                  type="button"
                  role="menuitem"
                  title={tpl.description}
                  className="df-dropdown-item"
                  onClick={() => {
                    setOpen(false);
                    onNewFromTemplate(tpl.id);
                  }}
                >
                  {tpl.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function MarginPresetMenu({
  disabled,
  onApply,
}: {
  disabled: boolean;
  onApply: (top: number, bottom: number, left: number, right: number) => void;
}) {
  const { open, setOpen, containerRef } = useDismissiblePopup();
  const presets = [
    { label: 'Normal (0.75")', vals: [0.75, 0.75, 0.75, 0.75] as const },
    { label: 'Narrow (0.5")', vals: [0.5, 0.5, 0.5, 0.5] as const },
    { label: 'Moderate (1.0" / 0.75")', vals: [1.0, 1.0, 0.75, 0.75] as const },
    { label: 'Standard Word (1.0")', vals: [1.0, 1.0, 1.0, 1.0] as const },
    { label: 'Wide (1.25")', vals: [1.25, 1.25, 1.25, 1.25] as const },
  ];
  return (
    <div className="df-dropdown" ref={containerRef}>
      <button
        type="button"
        aria-label="Quick margin presets"
        aria-expanded={open}
        className="df-tool-btn"
        disabled={disabled}
        title="One-Click Margin Presets"
        onClick={() => setOpen((p) => !p)}
      >
        Margins ▾
      </button>
      {open && (
        <div className="df-dropdown-popover" role="menu">
          <ul className="df-dropdown-menu">
            {presets.map((p) => (
              <li key={p.label}>
                <button
                  type="button"
                  role="menuitem"
                  className="df-dropdown-item"
                  onClick={() => {
                    setOpen(false);
                    onApply(p.vals[0], p.vals[1], p.vals[2], p.vals[3]);
                  }}
                >
                  {p.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function Toolbar({
  editor,
  hasBridge,
  saving,
  exportingPdf,
  findOpen,
  spellcheck,
  autoCorrect,
  templates,
  linkRequestId,
  onNewWindow,
  onNewFromTemplate,
  onOpen,
  onSave,
  onSaveAs,
  onExportPdf,
  onInsertImage,
  onOpenUrl,
  onOpenPageSetup,
  onApplyMarginPreset,
  onOpenHeaderFooter,
  onOpenShortcuts,
  onToggleSpellcheck,
  onToggleAutoCorrect,
  onToggleFind,
}: ToolbarProps) {
  const textStyleAttrs = editor ? editor.getAttributes("textStyle") : {};
  const highlightAttrs = editor ? editor.getAttributes("highlight") : {};
  const paragraphAttrs = editor ? editor.getAttributes("paragraph") : {};
  const headingAttrs = editor ? editor.getAttributes("heading") : {};

  const currentFontFamily =
    typeof textStyleAttrs.fontFamily === "string" ? textStyleAttrs.fontFamily : "";
  const currentFontSize =
    typeof textStyleAttrs.fontSize === "string" ? textStyleAttrs.fontSize : "";
  const currentTextColor =
    typeof textStyleAttrs.color === "string" ? textStyleAttrs.color : null;
  const currentHighlight =
    typeof highlightAttrs.color === "string" ? highlightAttrs.color : null;
  const rawLineHeight = headingAttrs.lineHeight ?? paragraphAttrs.lineHeight;
  const currentLineHeight = typeof rawLineHeight === "string" ? rawLineHeight : "";
  const rawSpaceBefore = headingAttrs.spaceBefore ?? paragraphAttrs.spaceBefore;
  const currentSpaceBefore = typeof rawSpaceBefore === "string" ? rawSpaceBefore : "";
  const rawSpaceAfter = headingAttrs.spaceAfter ?? paragraphAttrs.spaceAfter;
  const currentSpaceAfter = typeof rawSpaceAfter === "string" ? rawSpaceAfter : "";
  const bulletAttrs = editor ? editor.getAttributes("bulletList") : {};
  const orderedAttrs = editor ? editor.getAttributes("orderedList") : {};
  const currentBulletStyle =
    typeof bulletAttrs.bulletStyle === "string" ? bulletAttrs.bulletStyle : "disc";
  const currentNumberStyle =
    typeof orderedAttrs.numberStyle === "string" ? orderedAttrs.numberStyle : "decimal";

  const fontNames =
    currentFontFamily && !OFFICE_FONT_NAMES.includes(currentFontFamily)
      ? [currentFontFamily, ...OFFICE_FONT_NAMES]
      : OFFICE_FONT_NAMES;

  const fontOptions: DropdownOption[] = [
    { value: "", label: "Font" },
    ...fontNames.map((name) => ({
      value: name,
      label: name,
      fontFamily: `"${name.replace(/"/g, '\\"')}"`,
    })),
  ];

  const sizeOptions: DropdownOption[] =
    currentFontSize && !FONT_SIZE_OPTIONS.some((opt) => opt.value === currentFontSize)
      ? [
        FONT_SIZE_OPTIONS[0],
        { value: currentFontSize, label: currentFontSize.replace(/pt$/i, " pt") },
        ...FONT_SIZE_OPTIONS.slice(1),
      ]
      : [...FONT_SIZE_OPTIONS];

  const currentSizePt = parseFontSizePt(currentFontSize);

  function handleStepFontSize(delta: -1 | 1) {
    if (!editor) return;
    const nextPt = Math.min(MAX_FONT_SIZE_PT, Math.max(MIN_FONT_SIZE_PT, currentSizePt + delta));
    editor.chain().focus().setFontSize(`${nextPt}pt`).run();
  }

  function handleBlockStyleChange(value: string) {
    if (!editor) return;
    if (value === "paragraph") {
      editor.chain().focus().setParagraph().run();
      return;
    }
    const level = Number(value.slice(1)) as 1 | 2 | 3;
    editor.chain().focus().setHeading({ level }).run();
  }

  function handleFontFamilyChange(value: string) {
    if (!editor) return;
    if (!value) {
      editor.chain().focus().unsetFontFamily().run();
      return;
    }
    editor.chain().focus().setFontFamily(value).run();
  }

  function handleFontSizeChange(value: string) {
    if (!editor) return;
    if (!value) {
      editor.chain().focus().unsetFontSize().run();
      return;
    }
    editor.chain().focus().setFontSize(value).run();
  }

  function handleLineHeightChange(value: string) {
    if (!editor) return;
    if (!value) {
      editor.chain().focus().unsetLineHeight().run();
      return;
    }
    editor.chain().focus().setLineHeight(value).run();
  }

  return (
    <div className="df-toolbar" role="toolbar" aria-label="Document formatting">
      <div className="df-tool-group">
        <TemplateNewControl
          hasBridge={hasBridge}
          templates={templates}
          onNewWindow={onNewWindow}
          onNewFromTemplate={onNewFromTemplate}
        />
        <button
          type="button"
          className="df-tool-btn"
          disabled={!hasBridge}
          title="Open Document (.docx, .txt, .md) (Ctrl+O)"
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
        <button
          type="button"
          className="df-tool-btn"
          disabled={!hasBridge || !editor || exportingPdf}
          title="Export document as PDF"
          onClick={onExportPdf}
        >
          {exportingPdf ? "Exporting..." : "Export PDF"}
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          aria-label="Undo"
          className="df-tool-btn df-icon-btn"
          disabled={!editor || !editor.can().undo()}
          title="Undo (Ctrl+Z)"
          onClick={() => editor?.chain().focus().undo().run()}
        >
          <UndoIcon />
        </button>
        <button
          type="button"
          aria-label="Redo"
          className="df-tool-btn df-icon-btn"
          disabled={!editor || !editor.can().redo()}
          title="Redo (Ctrl+Y)"
          onClick={() => editor?.chain().focus().redo().run()}
        >
          <RedoIcon />
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <DropdownMenu
          label="Text style"
          disabled={!editor}
          value={currentBlockStyle(editor)}
          options={BLOCK_STYLE_OPTIONS}
          minWidth={102}
          onSelect={handleBlockStyleChange}
        />
        <DropdownMenu
          label="Font family"
          disabled={!editor}
          value={currentFontFamily}
          options={fontOptions}
          minWidth={136}
          maxWidth={168}
          searchable
          onSelect={handleFontFamilyChange}
        />
        <div className="df-size-stepper" aria-label="Font size controls">
          <button
            type="button"
            className="df-tool-btn df-size-step-btn"
            disabled={!editor || currentSizePt <= MIN_FONT_SIZE_PT}
            title="Decrease font size"
            aria-label="Decrease font size"
            onClick={() => handleStepFontSize(-1)}
          >
            −
          </button>
          <DropdownMenu
            label="Font size"
            disabled={!editor}
            value={currentFontSize}
            options={sizeOptions}
            minWidth={68}
            onSelect={handleFontSizeChange}
          />
          <button
            type="button"
            className="df-tool-btn df-size-step-btn"
            disabled={!editor || currentSizePt >= MAX_FONT_SIZE_PT}
            title="Increase font size"
            aria-label="Increase font size"
            onClick={() => handleStepFontSize(1)}
          >
            +
          </button>
        </div>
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
        <button
          type="button"
          className={`df-tool-btn df-tool-mark ${editor?.isActive("strike") ? "is-active" : ""}`}
          disabled={!editor}
          title="Strikethrough"
          onClick={() => editor?.chain().focus().toggleStrike().run()}
        >
          <s>S</s>
        </button>
        <button
          type="button"
          className={`df-tool-btn df-tool-mark ${editor?.isActive("subscript") ? "is-active" : ""}`}
          disabled={!editor}
          title="Subscript (Ctrl+,)"
          onClick={() => editor?.chain().focus().toggleSubscript().run()}
        >
          <span>
            X<sub>2</sub>
          </span>
        </button>
        <button
          type="button"
          className={`df-tool-btn df-tool-mark ${editor?.isActive("superscript") ? "is-active" : ""}`}
          disabled={!editor}
          title="Superscript (Ctrl+.)"
          onClick={() => editor?.chain().focus().toggleSuperscript().run()}
        >
          <span>
            X<sup>2</sup>
          </span>
        </button>

        <ColorMenu
          label="Text Color"
          disabled={!editor}
          activeColor={currentTextColor}
          swatches={TEXT_COLORS}
          resetLabel="Default color"
          triggerContent={
            <span className="df-color-glyph">
              <span>A</span>
              <span
                className="df-color-bar"
                style={{ backgroundColor: currentTextColor ?? "var(--df-text)" }}
              />
            </span>
          }
          onPick={(hex) => editor?.chain().focus().setColor(hex).run()}
          onReset={() => editor?.chain().focus().unsetColor().run()}
        />

        <ColorMenu
          label="Highlight Color"
          disabled={!editor}
          activeColor={currentHighlight}
          swatches={HIGHLIGHT_COLORS}
          resetLabel="No highlight"
          triggerContent={
            <span className="df-color-glyph">
              <HighlightIcon />
              <span
                className="df-color-bar"
                style={{ backgroundColor: currentHighlight ?? "transparent" }}
              />
            </span>
          }
          onPick={(hex) => editor?.chain().focus().setHighlight({ color: hex }).run()}
          onReset={() => editor?.chain().focus().unsetHighlight().run()}
        />

        <button
          type="button"
          aria-label="Clear formatting"
          className="df-tool-btn df-icon-btn"
          disabled={!editor}
          title="Clear formatting"
          onClick={() => editor?.chain().focus().unsetAllMarks().run()}
        >
          <ClearFormatIcon />
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          aria-label="Align Left"
          className={`df-tool-btn df-icon-btn ${editor?.isActive({ textAlign: "left" }) ? "is-active" : ""}`}
          disabled={!editor}
          title="Align Left"
          onClick={() => editor?.chain().focus().setTextAlign("left").run()}
        >
          <AlignLeftIcon />
        </button>
        <button
          type="button"
          aria-label="Align Center"
          className={`df-tool-btn df-icon-btn ${editor?.isActive({ textAlign: "center" }) ? "is-active" : ""}`}
          disabled={!editor}
          title="Align Center"
          onClick={() => editor?.chain().focus().setTextAlign("center").run()}
        >
          <AlignCenterIcon />
        </button>
        <button
          type="button"
          aria-label="Align Right"
          className={`df-tool-btn df-icon-btn ${editor?.isActive({ textAlign: "right" }) ? "is-active" : ""}`}
          disabled={!editor}
          title="Align Right"
          onClick={() => editor?.chain().focus().setTextAlign("right").run()}
        >
          <AlignRightIcon />
        </button>
        <button
          type="button"
          aria-label="Justify"
          className={`df-tool-btn df-icon-btn ${editor?.isActive({ textAlign: "justify" }) ? "is-active" : ""}`}
          disabled={!editor}
          title="Justify"
          onClick={() => editor?.chain().focus().setTextAlign("justify").run()}
        >
          <AlignJustifyIcon />
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          aria-label="Checklist"
          className={`df-tool-btn df-icon-btn ${editor?.isActive("taskList") ? "is-active" : ""}`}
          disabled={!editor}
          title="Checklist"
          onClick={() => editor?.chain().focus().toggleTaskList().run()}
        >
          <ChecklistIcon />
        </button>
        <SplitListMenu
          label="Bulleted List"
          icon={<BulletListIcon />}
          disabled={!editor}
          active={Boolean(editor?.isActive("bulletList"))}
          selectedStyle={currentBulletStyle}
          options={BULLET_STYLE_OPTIONS}
          onToggle={() => editor?.chain().focus().toggleBulletList().run()}
          onSelectStyle={(style) =>
            editor?.chain().focus().setBulletListStyle(style as BulletStyle).run()
          }
        />
        <SplitListMenu
          label="Numbered List"
          icon={<NumberedListIcon />}
          disabled={!editor}
          active={Boolean(editor?.isActive("orderedList"))}
          selectedStyle={currentNumberStyle}
          options={NUMBER_STYLE_OPTIONS}
          onToggle={() => editor?.chain().focus().toggleOrderedList().run()}
          onSelectStyle={(style) =>
            editor?.chain().focus().setOrderedListStyle(style as NumberStyle).run()
          }
        />
        <SpacingMenu
          editor={editor}
          lineHeight={currentLineHeight}
          spaceBefore={currentSpaceBefore}
          spaceAfter={currentSpaceAfter}
          onSelectLineHeight={handleLineHeightChange}
        />
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <LinkMenu editor={editor} requestId={linkRequestId} onOpenUrl={onOpenUrl} />
        <button
          type="button"
          aria-label="Insert image"
          className="df-tool-btn df-icon-btn"
          disabled={!editor || !hasBridge}
          title="Insert Image"
          onClick={onInsertImage}
        >
          <ImageIcon />
        </button>
        <TableInsertMenu
          disabled={!editor}
          active={Boolean(editor?.isActive("table"))}
          onInsert={(rows, cols) =>
            editor?.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run()
          }
        />
        <button
          type="button"
          aria-label="Blockquote"
          className={`df-tool-btn df-icon-btn ${editor?.isActive("blockquote") ? "is-active" : ""}`}
          disabled={!editor}
          title="Quote"
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
        >
          <QuoteIcon />
        </button>
        <button
          type="button"
          aria-label="Insert horizontal line"
          className="df-tool-btn df-icon-btn"
          disabled={!editor}
          title="Horizontal Line"
          onClick={() => editor?.chain().focus().setHorizontalRule().run()}
        >
          <HorizontalRuleIcon />
        </button>
        <button
          type="button"
          aria-label="Insert page break"
          className="df-tool-btn df-icon-btn"
          disabled={!editor}
          title="Page Break (Ctrl+Enter)"
          onClick={() => editor?.chain().focus().insertPageBreak().run()}
        >
          <PageBreakIcon />
        </button>
      </div>

      <span className="df-tool-divider" />

      <div className="df-tool-group">
        <button
          type="button"
          aria-label="Page Setup"
          className="df-tool-btn df-icon-btn"
          disabled={!editor}
          title="Page Setup"
          onClick={onOpenPageSetup}
        >
          <PageSetupIcon />
        </button>
        <MarginPresetMenu disabled={!editor} onApply={onApplyMarginPreset} />
        <button
          type="button"
          aria-label="Header and Footer"
          className="df-tool-btn df-icon-btn"
          disabled={!editor}
          title="Header & Footer"
          onClick={onOpenHeaderFooter}
        >
          <HeaderFooterIcon />
        </button>
        <button
          type="button"
          aria-label="Toggle Spellcheck"
          aria-pressed={spellcheck}
          className={`df-tool-btn df-icon-btn ${spellcheck ? "is-active" : ""}`}
          disabled={!editor}
          title={spellcheck ? "Spellcheck: On" : "Spellcheck: Off"}
          onClick={onToggleSpellcheck}
        >
          <SpellcheckIcon />
        </button>
        <button
          type="button"
          aria-label="Toggle AutoCorrect"
          aria-pressed={autoCorrect}
          className={`df-tool-btn df-icon-btn ${autoCorrect ? "is-active" : ""}`}
          disabled={!editor}
          title={autoCorrect ? "AutoCorrect: On (typos & arrows)" : "AutoCorrect: Off"}
          onClick={onToggleAutoCorrect}
        >
          <AutoCorrectIcon />
        </button>
        <button
          type="button"
          aria-label="Find and replace"
          className={`df-tool-btn df-icon-btn ${findOpen ? "is-active" : ""}`}
          disabled={!editor}
          title="Find & Replace (Ctrl+F)"
          onClick={onToggleFind}
        >
          <SearchIcon />
        </button>
        <button
          type="button"
          aria-label="Keyboard Shortcuts"
          className="df-tool-btn"
          title="Keyboard Shortcuts (Ctrl+/)"
          onClick={onOpenShortcuts}
        >
          ?
        </button>
      </div>
    </div>
  );
}
