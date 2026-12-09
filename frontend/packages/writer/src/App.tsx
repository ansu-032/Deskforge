import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import Color from "@tiptap/extension-color";
import FontFamily from "@tiptap/extension-font-family";
import Highlight from "@tiptap/extension-highlight";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import TextAlign from "@tiptap/extension-text-align";
import TextStyle from "@tiptap/extension-text-style";
import Underline from "@tiptap/extension-underline";
import {
  applyTheme,
  PrivacyNoticeModal,
  type StarterTemplate,
  type ThemeMode,
  ThemeToggleButton,
  type UpdateCheckResult,
  UpdateStatusControl,
  waitForDesktopApi,
} from "@deskforge/core-ui";
import { EditorContextMenu, type ContextMenuState } from "./components/EditorContextMenu";
import { FindReplaceBar } from "./components/FindReplaceBar";
import { HeaderFooterModal } from "./components/HeaderFooterModal";
import { ImageBar } from "./components/ImageBar";
import { PageSetupModal } from "./components/PageSetupModal";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { Ruler } from "./components/Ruler";
import { TableBar } from "./components/TableBar";
import { TableResizeOverlay } from "./components/TableResizeOverlay";
import { Toolbar } from "./components/Toolbar";
import { WordCountModal } from "./components/WordCountModal";
import { AutoCorrect } from "./extensions/autoCorrect";
import { FindReplace } from "./extensions/findReplace";
import { FontSize } from "./extensions/fontSize";
import { LineHeight } from "./extensions/lineHeight";
import { PageBreak } from "./extensions/pageBreak";
import { PAGE_GAP_PX, Pagination, recomputePagination } from "./extensions/pagination";
import { ParagraphIndent } from "./extensions/paragraphIndent";
import { ParagraphSpacing } from "./extensions/paragraphSpacing";
import {
  ResizableTable,
  ResizableTableRow,
  StyledTableCell,
  StyledTableHeader,
} from "./extensions/resizableTable";
import { RichImage } from "./extensions/richImage";
import { Subscript, Superscript } from "./extensions/scriptMarks";
import { StyledBulletList, StyledOrderedList } from "./extensions/styledLists";
import { TabIndent } from "./extensions/tabIndent";
import { prepareDocumentForDocx } from "./utils/bakeImage";
import {
  computePageMetrics,
  DEFAULT_HEADER_FOOTER,
  DEFAULT_PAGE_SETUP,
} from "./utils/pageGeometry";
import type {
  DocDefaults,
  HeaderFooterConfig,
  LoadDocumentResult,
  PageSetup,
  RecoveryDraft,
  SaveDocumentResult,
  WriterBridgeApi,
} from "./types";

function countStats(text: string): { words: number; chars: number } {
  const trimmed = text.trim();
  return {
    words: trimmed ? trimmed.split(/\s+/).length : 0,
    chars: text.length,
  };
}

export function App() {
  const [api, setApi] = useState<WriterBridgeApi | null>(null);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("Untitled.docx");
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [stats, setStats] = useState<{ words: number; chars: number }>({ words: 0, chars: 0 });
  const [findOpen, setFindOpen] = useState<boolean>(false);
  const [showReplace, setShowReplace] = useState<boolean>(false);
  const [findInitialQuery, setFindInitialQuery] = useState<string>("");
  const [findFocusId, setFindFocusId] = useState<number>(0);
  const [linkRequestId, setLinkRequestId] = useState<number>(0);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [pageSetup, setPageSetup] = useState<PageSetup>(DEFAULT_PAGE_SETUP);
  const [headerFooter, setHeaderFooter] = useState<HeaderFooterConfig>(DEFAULT_HEADER_FOOTER);
  const [docDefaults, setDocDefaults] = useState<DocDefaults>({});
  const [pageSetupOpen, setPageSetupOpen] = useState<boolean>(false);
  const [headerFooterOpen, setHeaderFooterOpen] = useState<boolean>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [wordCountOpen, setWordCountOpen] = useState<boolean>(false);
  const [spellcheck, setSpellcheck] = useState<boolean>(true);
  const [autoCorrect, setAutoCorrect] = useState<boolean>(true);
  const [templates, setTemplates] = useState<StarterTemplate[]>([]);
  const [pageZoom, setPageZoom] = useState<number>(1);
  const [pageCount, setPageCount] = useState<number>(1);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [recoveryDraft, setRecoveryDraft] = useState<RecoveryDraft | null>(null);
  const [privacyModalOpen, setPrivacyModalOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [checkUpdatesEnabled, setCheckUpdatesEnabled] = useState<boolean>(true);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState<boolean>(false);

  const apiRef = useRef<WriterBridgeApi | null>(null);
  const dirtyRef = useRef<boolean>(false);
  const suppressUpdateRef = useRef<boolean>(false);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const paginationRafRef = useRef<number | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        bulletList: false,
        orderedList: false,
      }),
      StyledBulletList,
      StyledOrderedList,
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      ResizableTable.configure({
        resizable: true,
      }),
      ResizableTableRow,
      StyledTableHeader,
      StyledTableCell,
      RichImage,
      Link.configure({
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: {
          class: "df-doc-link",
        },
      }),
      Underline,
      Subscript,
      Superscript,
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      Highlight.configure({
        multicolor: true,
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      LineHeight,
      ParagraphIndent,
      ParagraphSpacing,
      PageBreak,
      TabIndent,
      AutoCorrect,
      Pagination,
      FindReplace,
    ],
    editorProps: {
      attributes: {
        spellcheck: "true",
      },
    },
    content: {
      type: "doc",
      content: [{ type: "paragraph" }],
    },
    onUpdate: ({ editor: activeEditor }) => {
      setStats(countStats(activeEditor.getText()));
      if (suppressUpdateRef.current) {
        return;
      }
      if (!dirtyRef.current) {
        dirtyRef.current = true;
        setIsDirty(true);
        void apiRef.current?.set_dirty(true);
      }
    },
  });

  useEffect(() => {
    let active = true;
    waitForDesktopApi().then(async (desktopApi) => {
      if (!active || !desktopApi || !editor) return;
      const writerApi = desktopApi as WriterBridgeApi;
      apiRef.current = writerApi;
      setApi(writerApi);

      try {
        const [config, loaded, templateList] = await Promise.all([
          writerApi.get_config(),
          writerApi.load_document(),
          writerApi.list_templates ? writerApi.list_templates() : Promise.resolve([]),
        ]);
        if (!active) return;

        setTemplates(templateList);
        setTheme(config.theme);
        applyTheme(config.theme);
        setCheckUpdatesEnabled(config.check_updates ?? true);
        if (!config.privacy_notice_seen) {
          setPrivacyModalOpen(true);
        }
        setFilePath(loaded.file_path);
        setFileName(loaded.file_name);
        if (loaded.doc.pageSetup) {
          setPageSetup(loaded.doc.pageSetup);
        }
        if (loaded.doc.headerFooter) {
          setHeaderFooter(loaded.doc.headerFooter);
        }
        if (loaded.doc.docDefaults) {
          setDocDefaults(loaded.doc.docDefaults);
        }
        if (loaded.recovery_draft) {
          setRecoveryDraft(loaded.recovery_draft);
        }

        suppressUpdateRef.current = true;
        editor.commands.setContent(loaded.doc, false);
        suppressUpdateRef.current = false;

        dirtyRef.current = false;
        setIsDirty(false);
        setStats(countStats(editor.getText()));

        if (!loaded.ok && loaded.error) {
          setError(loaded.error);
        }

        if (config.check_updates !== false && writerApi.check_for_updates) {
          void writerApi.check_for_updates(false).then((upd) => {
            if (active) setUpdateResult(upd);
          });
        }
      } catch (err) {
        suppressUpdateRef.current = false;
        setError(err instanceof Error ? err.message : "Failed to initialize Deskforge Writer.");
      }
    });

    return () => {
      active = false;
    };
  }, [editor]);

  const applySaveResult = useCallback((result: SaveDocumentResult) => {
    if (result.cancelled) {
      return;
    }
    if (!result.ok) {
      setError(result.error ?? "Failed to save document.");
      return;
    }
    setError(null);
    if (result.file_path !== undefined) {
      setFilePath(result.file_path);
    }
    if (result.file_name !== undefined) {
      setFileName(result.file_name);
    }
    dirtyRef.current = false;
    setIsDirty(false);
  }, []);

  useEffect(() => {
    if (!editor) return;
    editor.view.dom.setAttribute("spellcheck", spellcheck ? "true" : "false");
  }, [editor, spellcheck]);

  useEffect(() => {
    if (!editor) return;
    const storage = editor.storage as unknown as { autoCorrect?: { enabled: boolean } };
    if (storage.autoCorrect) {
      storage.autoCorrect.enabled = autoCorrect;
    }
  }, [editor, autoCorrect]);

  const buildDocumentPayload = useCallback(() => {
    if (!editor) return null;
    return {
      ...editor.getJSON(),
      pageSetup,
      headerFooter,
      docDefaults,
    };
  }, [editor, pageSetup, headerFooter, docDefaults]);

  useEffect(() => {
    if (!api || !editor || !isDirty) return;
    const timer = window.setInterval(() => {
      const payload = buildDocumentPayload();
      if (payload) {
        void api.save_recovery_draft(payload);
      }
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [api, editor, isDirty, buildDocumentPayload]);

  const markDirty = useCallback(() => {
    if (!dirtyRef.current) {
      dirtyRef.current = true;
      setIsDirty(true);
      void apiRef.current?.set_dirty(true);
    }
  }, []);

  const handleSave = useCallback(async () => {
    if (!api || !editor || saving) return;
    setSaving(true);
    setError(null);
    setStatusNotice(null);
    try {
      const payload = buildDocumentPayload();
      if (!payload) return;
      const prepared = await prepareDocumentForDocx(payload);
      const result = await api.save_document(prepared);
      applySaveResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save document.");
    } finally {
      setSaving(false);
    }
  }, [api, editor, saving, buildDocumentPayload, applySaveResult]);

  const handleSaveAs = useCallback(async () => {
    if (!api || !editor || saving) return;
    setSaving(true);
    setError(null);
    setStatusNotice(null);
    try {
      const payload = buildDocumentPayload();
      if (!payload) return;
      const prepared = await prepareDocumentForDocx(payload);
      const result = await api.save_document_as(prepared);
      applySaveResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save document.");
    } finally {
      setSaving(false);
    }
  }, [api, editor, saving, buildDocumentPayload, applySaveResult]);

  const handleExportPdf = useCallback(async () => {
    if (!api || !editor || exportingPdf) return;
    setExportingPdf(true);
    setError(null);
    setStatusNotice(null);
    try {
      const result = await api.export_pdf(pageSetup);
      if (!result.cancelled) {
        if (!result.ok) {
          setError(result.error ?? "Failed to export PDF.");
        } else if (result.file_name) {
          setStatusNotice(`Exported PDF: ${result.file_name}`);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export PDF.");
    } finally {
      setExportingPdf(false);
    }
  }, [api, editor, exportingPdf, pageSetup]);

  const handleInsertImage = useCallback(async () => {
    if (!api || !editor) return;
    setError(null);
    const picked = await api.pick_image_file();
    if (!picked.ok) {
      if (!picked.cancelled && picked.error) {
        setError(picked.error);
      }
      return;
    }
    if (picked.data_url) {
      editor
        .chain()
        .focus()
        .insertRichImage({
          src: picked.data_url,
          alt: picked.name ?? "",
        })
        .run();
    }
  }, [api, editor]);

  const handleReplaceImage = useCallback(async () => {
    if (!api || !editor) return;
    setError(null);
    const picked = await api.pick_image_file();
    if (!picked.ok) {
      if (!picked.cancelled && picked.error) {
        setError(picked.error);
      }
      return;
    }
    if (picked.data_url) {
      editor
        .chain()
        .focus()
        .updateAttributes("richImage", {
          src: picked.data_url,
          alt: picked.name ?? "",
          zoom: 1,
          panX: 50,
          panY: 50,
        })
        .run();
    }
  }, [api, editor]);

  const applyLoadedResult = useCallback(
    (loaded: LoadDocumentResult) => {
      if (!editor) return;
      if (!loaded.ok) {
        setError(loaded.error ?? "Could not open document.");
        return;
      }
      setError(null);
      setStatusNotice(null);
      setFilePath(loaded.file_path);
      setFileName(loaded.file_name);
      setPageSetup(loaded.doc.pageSetup ?? DEFAULT_PAGE_SETUP);
      setHeaderFooter(loaded.doc.headerFooter ?? DEFAULT_HEADER_FOOTER);
      setDocDefaults(loaded.doc.docDefaults ?? {});
      setRecoveryDraft(loaded.recovery_draft ?? null);

      suppressUpdateRef.current = true;
      editor.commands.setContent(loaded.doc, false);
      suppressUpdateRef.current = false;

      dirtyRef.current = false;
      setIsDirty(false);
      setStats(countStats(editor.getText()));
    },
    [editor],
  );

  const handleOpenExternalUrl = useCallback(
    (url: string) => {
      void api?.open_external_url?.(url);
    },
    [api],
  );

  const handleNewWindow = useCallback(async () => {
    if (!api) return;
    await api.open_app("writer");
  }, [api]);

  const handleNewFromTemplate = useCallback(
    async (templateId: string) => {
      if (!api) return;
      await api.open_app("writer", null, templateId);
    },
    [api],
  );

  const handleOpen = useCallback(async () => {
    if (!api) return;
    const chosen = await api.open_file_dialog([
      "Documents (*.docx;*.txt;*.md)",
      "Word Documents (*.docx)",
      "Text and Markdown (*.txt;*.md)",
    ]);
    if (!chosen) return;

    if (filePath === null) {
      if (isDirty && !window.confirm("Replace unsaved edits in this window with the selected file?")) {
        await api.open_app("writer", chosen);
        return;
      }
      const loaded = await api.open_file_in_window(chosen);
      applyLoadedResult(loaded);
      return;
    }

    await api.open_app("writer", chosen);
  }, [api, filePath, isDirty, applyLoadedResult]);

  const openFindBar = useCallback(
    (withReplace: boolean) => {
      if (editor) {
        const { from, to } = editor.state.selection;
        if (to > from) {
          const selected = editor.state.doc.textBetween(from, to, " ");
          if (selected && !selected.includes("\n") && selected.length <= 120) {
            setFindInitialQuery(selected);
          } else {
            setFindInitialQuery("");
          }
        } else {
          setFindInitialQuery("");
        }
      }
      setShowReplace(withReplace);
      setFindOpen(true);
      setFindFocusId((prev) => prev + 1);
    },
    [editor],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();

      if (key === "s" && event.shiftKey) {
        event.preventDefault();
        void handleSaveAs();
      } else if (key === "s") {
        event.preventDefault();
        void handleSave();
      } else if (key === "o") {
        event.preventDefault();
        void handleOpen();
      } else if (key === "n") {
        event.preventDefault();
        void handleNewWindow();
      } else if (key === "f") {
        event.preventDefault();
        openFindBar(false);
      } else if (key === "h") {
        event.preventDefault();
        openFindBar(true);
      } else if (key === "k") {
        event.preventDefault();
        setLinkRequestId((prev) => prev + 1);
      } else if (key === "c" && event.shiftKey) {
        event.preventDefault();
        setWordCountOpen(true);
      } else if (key === "/") {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleNewWindow, handleOpen, handleSave, handleSaveAs, openFindBar]);

  const pageMetrics = computePageMetrics(pageSetup);

  const schedulePagination = useCallback(() => {
    if (!editor) return;
    if (paginationRafRef.current !== null) {
      window.cancelAnimationFrame(paginationRafRef.current);
    }
    paginationRafRef.current = window.requestAnimationFrame(() => {
      paginationRafRef.current = null;
      recomputePagination(
        editor,
        {
          pageHeightPx: pageMetrics.minHeightPx,
          marginTopPx: pageMetrics.marginTopPx,
          marginBottomPx: pageMetrics.marginBottomPx,
        },
        (nextCount) => setPageCount(nextCount),
      );
    });
  }, [editor, pageMetrics.minHeightPx, pageMetrics.marginTopPx, pageMetrics.marginBottomPx]);

  useEffect(() => {
    if (!editor) return;
    schedulePagination();

    const onUpdate = () => schedulePagination();
    const onSelectionUpdate = () => {
      if (!pageRef.current) return;
      try {
        const coords = editor.view.coordsAtPos(editor.state.selection.from);
        const stackRect = pageRef.current.getBoundingClientRect();
        const relY = (coords.top - stackRect.top) / (pageZoom || 1);
        const stride = pageMetrics.minHeightPx + PAGE_GAP_PX;
        const pageIdx = Math.max(0, Math.floor(Math.max(0, relY) / stride));
        setCurrentPage(Math.min(pageCount, pageIdx + 1));
      } catch {
        // Ignore transient selection coords before layout
      }
    };

    editor.on("update", onUpdate);
    editor.on("selectionUpdate", onSelectionUpdate);
    const observer =
      typeof ResizeObserver !== "undefined" && pageRef.current
        ? new ResizeObserver(() => schedulePagination())
        : null;
    if (observer && pageRef.current) {
      observer.observe(pageRef.current);
    }

    return () => {
      editor.off("update", onUpdate);
      editor.off("selectionUpdate", onSelectionUpdate);
      observer?.disconnect();
      if (paginationRafRef.current !== null) {
        window.cancelAnimationFrame(paginationRafRef.current);
      }
    };
  }, [editor, schedulePagination, pageMetrics.minHeightPx, pageZoom, pageCount]);

  async function handleRestoreRecovery() {
    if (!editor || !recoveryDraft) return;
    suppressUpdateRef.current = true;
    editor.commands.setContent(recoveryDraft.doc, false);
    suppressUpdateRef.current = false;
    if (recoveryDraft.doc.pageSetup) {
      setPageSetup(recoveryDraft.doc.pageSetup);
    }
    if (recoveryDraft.doc.headerFooter) {
      setHeaderFooter(recoveryDraft.doc.headerFooter);
    }
    if (recoveryDraft.doc.docDefaults) {
      setDocDefaults(recoveryDraft.doc.docDefaults);
    }
    setStats(countStats(editor.getText()));
    markDirty();
    await api?.discard_recovery_draft(recoveryDraft.key);
    setRecoveryDraft(null);
  }

  async function handleDiscardRecovery() {
    if (!recoveryDraft) return;
    await api?.discard_recovery_draft(recoveryDraft.key);
    setRecoveryDraft(null);
  }

  return (
    <div className="df-writer">
      <style>
        {`@media print { @page { size: ${pageSetup.paperSize} ${pageSetup.orientation}; margin: ${pageSetup.marginTopIn}in ${pageSetup.marginRightIn}in ${pageSetup.marginBottomIn}in ${pageSetup.marginLeftIn}in; } }`}
      </style>

      <header className="df-writer-header">
        <div className="df-writer-titlebar">
          <div className="df-writer-doc-info">
            <span className="df-writer-app-name">Deskforge Writer</span>
            <span className="df-writer-filename">
              {fileName}
              {isDirty ? " *" : ""}
            </span>
          </div>
          <div className="df-titlebar-right">
            <ThemeToggleButton
              theme={theme}
              onToggle={(nextTheme) => {
                setTheme(nextTheme);
                applyTheme(nextTheme);
                void api?.set_theme(nextTheme);
              }}
            />
            <UpdateStatusControl
              update={updateResult}
              checking={checkingUpdates}
              onCheckNow={() => {
                if (!api?.check_for_updates || checkingUpdates) return;
                setCheckingUpdates(true);
                void api
                  .check_for_updates(true)
                  .then((res) => setUpdateResult(res))
                  .finally(() => setCheckingUpdates(false));
              }}
              onOpenUrl={handleOpenExternalUrl}
            />
            <span className="df-writer-save-state">
              {saving
                ? "Saving..."
                : statusNotice
                  ? statusNotice
                  : isDirty
                    ? "Unsaved changes"
                    : "Saved locally"}
            </span>
          </div>
        </div>

        <Toolbar
          editor={editor}
          hasBridge={Boolean(api)}
          saving={saving}
          exportingPdf={exportingPdf}
          findOpen={findOpen}
          spellcheck={spellcheck}
          autoCorrect={autoCorrect}
          templates={templates}
          linkRequestId={linkRequestId}
          onNewWindow={() => void handleNewWindow()}
          onNewFromTemplate={(tplId) => void handleNewFromTemplate(tplId)}
          onOpen={() => void handleOpen()}
          onSave={() => void handleSave()}
          onSaveAs={() => void handleSaveAs()}
          onExportPdf={() => void handleExportPdf()}
          onInsertImage={() => void handleInsertImage()}
          onOpenUrl={handleOpenExternalUrl}
          onOpenPageSetup={() => setPageSetupOpen(true)}
          onApplyMarginPreset={(top, bottom, left, right) => {
            setPageSetup((prev) => ({
              ...prev,
              marginTopIn: top,
              marginBottomIn: bottom,
              marginLeftIn: left,
              marginRightIn: right,
            }));
            markDirty();
          }}
          onOpenHeaderFooter={() => setHeaderFooterOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onToggleSpellcheck={() => setSpellcheck((prev) => !prev)}
          onToggleAutoCorrect={() => setAutoCorrect((prev) => !prev)}
          onToggleFind={() => {
            if (findOpen) {
              editor?.commands.clearFindSearch();
              setFindOpen(false);
            } else {
              openFindBar(false);
            }
          }}
        />

        <FindReplaceBar
          editor={editor}
          open={findOpen}
          showReplace={showReplace}
          initialQuery={findInitialQuery}
          focusRequestId={findFocusId}
          onToggleReplace={() => setShowReplace((prev) => !prev)}
          onClose={() => setFindOpen(false)}
        />

        <TableBar editor={editor} />

        <ImageBar
          editor={editor}
          hasBridge={Boolean(api)}
          onReplaceImage={() => void handleReplaceImage()}
        />

        {recoveryDraft && (
          <div className="df-recovery-banner" role="status">
            <span>
              An unsaved recovery draft was found from{" "}
              {new Date(recoveryDraft.saved_at * 1000).toLocaleString()}.
            </span>
            <div className="df-recovery-actions">
              <button
                type="button"
                className="df-tool-btn df-tool-btn-primary"
                onClick={() => void handleRestoreRecovery()}
              >
                Restore Draft
              </button>
              <button
                type="button"
                className="df-tool-btn"
                onClick={() => void handleDiscardRecovery()}
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="df-writer-error" role="alert">
            <span>{error}</span>
            <button type="button" className="df-error-dismiss" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        )}
      </header>

      <main className="df-writer-workspace">
        <Ruler
          editor={editor}
          pageWidthPx={pageMetrics.widthPx}
          marginLeftPx={pageMetrics.marginLeftPx}
          marginRightPx={pageMetrics.marginRightPx}
          pageZoom={pageZoom}
        />
        <div
          ref={pageRef}
          className="df-writer-page"
          style={{
            width: `min(${pageMetrics.widthPx}px, 100%)`,
            minHeight: `${pageCount * pageMetrics.minHeightPx + (pageCount - 1) * PAGE_GAP_PX}px`,
            zoom: pageZoom,
            ...(docDefaults.fontFamily ? { "--df-doc-font": `"${docDefaults.fontFamily}", var(--df-font-sans)` } : {}),
            ...(docDefaults.fontSizePt ? { "--df-doc-size": `${docDefaults.fontSizePt}pt` } : {}),
            ...(docDefaults.lineHeight ? { "--df-doc-line-height": String(docDefaults.lineHeight) } : {}),
            ...(docDefaults.spaceAfterPt !== undefined
              ? { "--df-doc-space-after": `${docDefaults.spaceAfterPt}pt` }
              : {}),
          } as CSSProperties}
          onClick={(event) => {
            if (!(event.ctrlKey || event.metaKey)) return;
            const anchor = (event.target as Element | null)?.closest("a.df-doc-link");
            const href = anchor?.getAttribute("href");
            if (href) {
              event.preventDefault();
              handleOpenExternalUrl(href);
            }
          }}
          onContextMenu={(event) => {
            if (!editor) return;
            event.preventDefault();

            const targetEl = event.target as Element | null;
            const tableEl = targetEl?.closest("table") ?? null;
            if (editor.state.selection.empty) {
              const coords = editor.view.posAtCoords({
                left: event.clientX,
                top: event.clientY,
              });
              if (coords) {
                editor.commands.setTextSelection(coords.pos);
              }
            }

            setContextMenu({
              x: event.clientX,
              y: event.clientY,
              inTable: Boolean(tableEl) || editor.isActive("table"),
            });
          }}
        >
          <div className="df-page-cards" aria-hidden="true">
            {Array.from({ length: pageCount }, (_, pageIdx) => (
              <div
                key={pageIdx}
                className="df-page-card"
                style={{
                  height: `${pageMetrics.minHeightPx}px`,
                  marginBottom: pageIdx < pageCount - 1 ? `${PAGE_GAP_PX}px` : undefined,
                }}
              >
                {headerFooter.headerText && (
                  <button
                    type="button"
                    className="df-page-header-band"
                    title="Edit Header & Footer"
                    onClick={() => setHeaderFooterOpen(true)}
                  >
                    {headerFooter.headerText}
                  </button>
                )}

                {(headerFooter.footerText || headerFooter.showPageNumber) && (
                  <button
                    type="button"
                    className="df-page-footer-band"
                    title="Edit Header & Footer"
                    onClick={() => setHeaderFooterOpen(true)}
                  >
                    <span>{headerFooter.footerText}</span>
                    {headerFooter.showPageNumber && (
                      <span className="df-page-num-preview">
                        Page {pageIdx + 1} of {pageCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>

          <EditorContent
            editor={editor}
            className="df-editor-content"
            style={{
              padding: `${pageMetrics.marginTopPx}px ${pageMetrics.marginRightPx}px ${pageMetrics.marginBottomPx}px ${pageMetrics.marginLeftPx}px`,
            }}
          />

          <TableResizeOverlay editor={editor} pageRef={pageRef} pageZoom={pageZoom} />
        </div>
      </main>

      <EditorContextMenu
        editor={editor}
        menu={contextMenu}
        onClose={() => setContextMenu(null)}
        onError={(msg) => setError(msg)}
      />

      <PageSetupModal
        open={pageSetupOpen}
        value={pageSetup}
        onApply={(next) => {
          setPageSetup(next);
          markDirty();
        }}
        onClose={() => setPageSetupOpen(false)}
      />

      <HeaderFooterModal
        open={headerFooterOpen}
        value={headerFooter}
        onApply={(next) => {
          setHeaderFooter(next);
          markDirty();
        }}
        onClose={() => setHeaderFooterOpen(false)}
      />

      <WordCountModal
        open={wordCountOpen}
        editor={editor}
        onClose={() => setWordCountOpen(false)}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <PrivacyNoticeModal
        open={privacyModalOpen}
        defaultCheckUpdates={checkUpdatesEnabled}
        onConfirm={(allowUpdates) => {
          setPrivacyModalOpen(false);
          setCheckUpdatesEnabled(allowUpdates);
          void api?.set_check_updates?.(allowUpdates);
          void api?.acknowledge_privacy_notice?.();
          if (allowUpdates && api?.check_for_updates) {
            void api.check_for_updates(true).then((res) => setUpdateResult(res));
          }
        }}
      />

      <footer className="df-writer-statusbar">
        <div className="df-statusbar-left">
          <button
            type="button"
            className="df-status-btn"
            title="View detailed document statistics (Ctrl+Shift+C)"
            onClick={() => setWordCountOpen(true)}
          >
            {stats.words} {stats.words === 1 ? "word" : "words"} · {stats.chars} chars
          </button>
          <span>
            Page {Math.min(currentPage, pageCount)} of {pageCount} · {pageSetup.paperSize} (
            {pageSetup.orientation})
          </span>
        </div>

        <span className="df-writer-path">{filePath ?? "Unsaved document"}</span>

        <div className="df-statusbar-zoom" aria-label="Page zoom">
          <button
            type="button"
            className="df-status-btn"
            disabled={pageZoom <= 0.75}
            title="Zoom out"
            onClick={() => setPageZoom((z) => Math.max(0.75, Math.round((z - 0.1) * 100) / 100))}
          >
            −
          </button>
          <button
            type="button"
            className="df-status-btn"
            title="Reset zoom to 100%"
            onClick={() => setPageZoom(1)}
          >
            {Math.round(pageZoom * 100)}%
          </button>
          <button
            type="button"
            className="df-status-btn"
            disabled={pageZoom >= 1.5}
            title="Zoom in"
            onClick={() => setPageZoom((z) => Math.min(1.5, Math.round((z + 0.1) * 100) / 100))}
          >
            +
          </button>
        </div>
      </footer>
    </div>
  );
}
