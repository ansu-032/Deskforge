import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import Color from "@tiptap/extension-color";
import FontFamily from "@tiptap/extension-font-family";
import Highlight from "@tiptap/extension-highlight";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import TextAlign from "@tiptap/extension-text-align";
import TextStyle from "@tiptap/extension-text-style";
import Underline from "@tiptap/extension-underline";
import { applyTheme, waitForDesktopApi } from "@deskforge/core-ui";
import { EditorContextMenu, type ContextMenuState } from "./components/EditorContextMenu";
import { FindReplaceBar } from "./components/FindReplaceBar";
import { ImageBar } from "./components/ImageBar";
import { Ruler } from "./components/Ruler";
import { TableBar } from "./components/TableBar";
import { TableResizeOverlay } from "./components/TableResizeOverlay";
import { Toolbar } from "./components/Toolbar";
import { FindReplace } from "./extensions/findReplace";
import { FontSize } from "./extensions/fontSize";
import { LineHeight } from "./extensions/lineHeight";
import { ParagraphIndent } from "./extensions/paragraphIndent";
import { ResizableTable, ResizableTableRow } from "./extensions/resizableTable";
import { RichImage } from "./extensions/richImage";
import { StyledBulletList, StyledOrderedList } from "./extensions/styledLists";
import { prepareDocumentForDocx } from "./utils/bakeImage";
import type { SaveDocumentResult, WriterBridgeApi } from "./types";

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
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<{ words: number; chars: number }>({ words: 0, chars: 0 });
  const [findOpen, setFindOpen] = useState<boolean>(false);
  const [showReplace, setShowReplace] = useState<boolean>(false);
  const [findInitialQuery, setFindInitialQuery] = useState<string>("");
  const [findFocusId, setFindFocusId] = useState<number>(0);
  const [linkRequestId, setLinkRequestId] = useState<number>(0);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const apiRef = useRef<WriterBridgeApi | null>(null);
  const dirtyRef = useRef<boolean>(false);
  const suppressUpdateRef = useRef<boolean>(false);
  const pageRef = useRef<HTMLDivElement | null>(null);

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
      TableHeader,
      TableCell,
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
      FindReplace,
    ],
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
        const [config, loaded] = await Promise.all([
          writerApi.get_config(),
          writerApi.load_document(),
        ]);
        if (!active) return;

        applyTheme(config.theme);
        setFilePath(loaded.file_path);
        setFileName(loaded.file_name);

        suppressUpdateRef.current = true;
        editor.commands.setContent(loaded.doc, false);
        suppressUpdateRef.current = false;

        dirtyRef.current = false;
        setIsDirty(false);
        setStats(countStats(editor.getText()));

        if (!loaded.ok && loaded.error) {
          setError(loaded.error);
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

  const handleSave = useCallback(async () => {
    if (!api || !editor || saving) return;
    setSaving(true);
    setError(null);
    try {
      const prepared = await prepareDocumentForDocx(editor.getJSON());
      const result = await api.save_document(prepared);
      applySaveResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save document.");
    } finally {
      setSaving(false);
    }
  }, [api, editor, saving, applySaveResult]);

  const handleSaveAs = useCallback(async () => {
    if (!api || !editor || saving) return;
    setSaving(true);
    setError(null);
    try {
      const prepared = await prepareDocumentForDocx(editor.getJSON());
      const result = await api.save_document_as(prepared);
      applySaveResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save document.");
    } finally {
      setSaving(false);
    }
  }, [api, editor, saving, applySaveResult]);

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

  const handleOpenExternalUrl = useCallback(
    (url: string) => {
      void api?.open_external_url(url);
    },
    [api],
  );

  const handleNewWindow = useCallback(async () => {
    if (!api) return;
    await api.open_app("writer");
  }, [api]);

  const handleOpen = useCallback(async () => {
    if (!api) return;
    const chosen = await api.open_file_dialog(["Word Documents (*.docx)"]);
    if (chosen) {
      await api.open_app("writer", chosen);
    }
  }, [api]);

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
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleNewWindow, handleOpen, handleSave, handleSaveAs, openFindBar]);

  return (
    <div className="df-writer">
      <header className="df-writer-header">
        <div className="df-writer-titlebar">
          <div className="df-writer-doc-info">
            <span className="df-writer-app-name">Deskforge Writer</span>
            <span className="df-writer-filename">
              {fileName}
              {isDirty ? " *" : ""}
            </span>
          </div>
          <span className="df-writer-save-state">
            {saving ? "Saving..." : isDirty ? "Unsaved changes" : "Saved locally"}
          </span>
        </div>

        <Toolbar
          editor={editor}
          hasBridge={Boolean(api)}
          saving={saving}
          findOpen={findOpen}
          linkRequestId={linkRequestId}
          onNewWindow={() => void handleNewWindow()}
          onOpen={() => void handleOpen()}
          onSave={() => void handleSave()}
          onSaveAs={() => void handleSaveAs()}
          onInsertImage={() => void handleInsertImage()}
          onOpenUrl={handleOpenExternalUrl}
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
        <Ruler editor={editor} />
        <div
          ref={pageRef}
          className="df-writer-page"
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
          <EditorContent editor={editor} className="df-editor-content" />
          <TableResizeOverlay editor={editor} pageRef={pageRef} />
        </div>
      </main>

      <EditorContextMenu
        editor={editor}
        menu={contextMenu}
        onClose={() => setContextMenu(null)}
        onError={(msg) => setError(msg)}
      />

      <footer className="df-writer-statusbar">
        <span>
          {stats.words} {stats.words === 1 ? "word" : "words"} · {stats.chars} chars
        </span>
        <span className="df-writer-path">{filePath ?? "Unsaved document"}</span>
      </footer>
    </div>
  );
}
