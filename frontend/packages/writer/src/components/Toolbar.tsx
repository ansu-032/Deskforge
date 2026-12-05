import { useEffect, useRef, useState, type ReactNode } from "react";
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
        className="df-dropdown-trigger"
        style={{ minWidth, maxWidth }}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="df-dropdown-label">{activeOption.label}</span>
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

export function Toolbar({
  editor,
  hasBridge,
  saving,
  onNewWindow,
  onOpen,
  onSave,
  onSaveAs,
}: ToolbarProps) {
  const textStyleAttrs = editor ? editor.getAttributes("textStyle") : {};
  const highlightAttrs = editor ? editor.getAttributes("highlight") : {};

  const currentFontFamily =
    typeof textStyleAttrs.fontFamily === "string" ? textStyleAttrs.fontFamily : "";
  const currentFontSize =
    typeof textStyleAttrs.fontSize === "string" ? textStyleAttrs.fontSize : "";
  const currentTextColor =
    typeof textStyleAttrs.color === "string" ? textStyleAttrs.color : null;
  const currentHighlight =
    typeof highlightAttrs.color === "string" ? highlightAttrs.color : null;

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
              <span>HL</span>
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
          className="df-tool-btn"
          disabled={!editor}
          title="Clear text formatting"
          onClick={() => editor?.chain().focus().unsetAllMarks().run()}
        >
          Clear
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
