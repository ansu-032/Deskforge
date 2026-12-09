import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { PresenterOverlay } from "./components/PresenterOverlay";
import { SlideCanvas } from "./components/SlideCanvas";
import { SlideContextMenu, type SlideContextMenuState } from "./components/SlideContextMenu";
import { SlideElementView } from "./components/SlideElementView";
import { SlideGridModal } from "./components/SlideGridModal";
import { SlidesToolbar } from "./components/SlidesToolbar";
import { SlideThumbnails } from "./components/SlideThumbnails";
import {
  addSlideAfter,
  alignElementsOnSlide,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  cloneElementsWithOffset,
  createSlide,
  deleteSlideAt,
  duplicateSlideAt,
  makeDefaultShapeElement,
  makeDefaultTableElement,
  makeDefaultTextElement,
  moveSlide,
  moveSlideTo,
  mutateTableElement,
  nextId,
  reorderElement,
  updateElementOnSlide,
  updateSlideAt,
} from "./slideOps";
import { applyThemeToDeck } from "./themes";
import type {
  AlignOperation,
  DeckData,
  ShapeKind,
  SlideData,
  SlideElement,
  SlideLayoutPreset,
  SlidesBridgeApi,
  SlidesRecoveryDraft,
  SlideTransition,
} from "./types";

const INITIAL_DECK: DeckData = {
  width: CANVAS_WIDTH,
  height: CANVAS_HEIGHT,
  activeSlideIndex: 0,
  footer: { showSlideNumber: false, text: "", color: "#64748b" },
  slides: [createSlide("title")],
};

export function App() {
  const [api, setApi] = useState<SlidesBridgeApi | null>(null);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("Untitled.pptx");
  const [deck, setDeck] = useState<DeckData>(INITIAL_DECK);
  const [undoStack, setUndoStack] = useState<DeckData[]>([]);
  const [redoStack, setRedoStack] = useState<DeckData[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [clipboardElements, setClipboardElements] = useState<SlideElement[]>([]);
  const [contextMenu, setContextMenu] = useState<SlideContextMenuState | null>(null);
  const [gridSorterOpen, setGridSorterOpen] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [templates, setTemplates] = useState<StarterTemplate[]>([]);
  const [systemFonts, setSystemFonts] = useState<string[]>([]);
  const [recoveryDraft, setRecoveryDraft] = useState<SlidesRecoveryDraft | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [presenting, setPresenting] = useState<boolean>(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [checkUpdatesEnabled, setCheckUpdatesEnabled] = useState<boolean>(true);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState<boolean>(false);

  const apiRef = useRef<SlidesBridgeApi | null>(null);
  const deckRef = useRef<DeckData>(deck);
  deckRef.current = deck;

  const activeSlideIndex = Math.max(0, Math.min(deck.activeSlideIndex, deck.slides.length - 1));
  const activeSlide = deck.slides[activeSlideIndex] ?? INITIAL_DECK.slides[0];

  const selectedElements = useMemo(() => {
    const idSet = new Set(selectedIds);
    return activeSlide.elements.filter((el) => idSet.has(el.id));
  }, [activeSlide.elements, selectedIds]);

  const markDirty = useCallback(() => {
    setIsDirty(true);
    setStatusNotice(null);
    void apiRef.current?.set_dirty(true);
  }, []);

  const commitDeck = useCallback(
    (next: DeckData, recordUndo = true) => {
      if (recordUndo) {
        setUndoStack((prev) => [...prev.slice(-49), deckRef.current]);
        setRedoStack([]);
      }
      setDeck(next);
      markDirty();
    },
    [markDirty],
  );

  useEffect(() => {
    let active = true;
    waitForDesktopApi().then(async (desktopApi) => {
      if (!active || !desktopApi) return;
      const slidesApi = desktopApi as SlidesBridgeApi;
      apiRef.current = slidesApi;
      setApi(slidesApi);

      try {
        const [config, loaded, templateList, fontList] = await Promise.all([
          slidesApi.get_config(),
          slidesApi.load_presentation(),
          slidesApi.list_templates ? slidesApi.list_templates() : Promise.resolve([]),
          slidesApi.list_fonts ? slidesApi.list_fonts() : Promise.resolve([]),
        ]);
        if (!active) return;
        setTheme(config.theme);
        applyTheme(config.theme);
        setTemplates(templateList);
        setSystemFonts(fontList);
        setCheckUpdatesEnabled(config.check_updates ?? true);
        if (!config.privacy_notice_seen) {
          setPrivacyModalOpen(true);
        }
        setFilePath(loaded.file_path);
        setFileName(loaded.file_name);
        if (loaded.deck && Array.isArray(loaded.deck.slides) && loaded.deck.slides.length > 0) {
          setDeck(loaded.deck);
        }
        if (loaded.recovery_draft) {
          setRecoveryDraft(loaded.recovery_draft);
        }
        setIsDirty(false);
        if (!loaded.ok && loaded.error) {
          setError(loaded.error);
        }
        if (config.check_updates !== false && slidesApi.check_for_updates) {
          void slidesApi.check_for_updates(false).then((upd) => {
            if (active) setUpdateResult(upd);
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to initialize Deskforge Slides.");
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!api || !isDirty) return;
    const timer = window.setInterval(() => {
      void api.save_recovery_draft(deckRef.current);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [api, isDirty]);

  const handleSave = useCallback(async () => {
    if (!api || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.save_presentation(deckRef.current);
      if (res.cancelled) return;
      if (!res.ok) {
        setError(res.error ?? "Failed to save presentation.");
        return;
      }
      if (res.file_path !== undefined) setFilePath(res.file_path);
      if (res.file_name !== undefined) setFileName(res.file_name);
      setIsDirty(false);
      setStatusNotice(`Saved ${res.file_name ?? "presentation"}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save presentation.");
    } finally {
      setSaving(false);
    }
  }, [api, saving]);

  const handleSaveAs = useCallback(async () => {
    if (!api || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.save_presentation_as(deckRef.current);
      if (res.cancelled) return;
      if (!res.ok) {
        setError(res.error ?? "Failed to save presentation.");
        return;
      }
      if (res.file_path !== undefined) setFilePath(res.file_path);
      if (res.file_name !== undefined) setFileName(res.file_name);
      setIsDirty(false);
      setStatusNotice(`Saved ${res.file_name ?? "presentation"}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save presentation.");
    } finally {
      setSaving(false);
    }
  }, [api, saving]);

  const handleOpen = useCallback(async () => {
    if (!api) return;
    const chosen = await api.open_file_dialog(["PowerPoint Presentations (*.pptx)"]);
    if (!chosen) return;
    if (isDirty) {
      await api.open_app("slides", chosen);
      return;
    }
    const loaded = await api.open_file_in_window(chosen);
    if (!loaded.ok) {
      setError(loaded.error ?? "Could not open presentation.");
      return;
    }
    setError(null);
    setStatusNotice(null);
    setFilePath(loaded.file_path);
    setFileName(loaded.file_name);
    setDeck(loaded.deck);
    setSelectedIds([]);
    setEditingElementId(null);
    setUndoStack([]);
    setRedoStack([]);
    setIsDirty(false);
  }, [api, isDirty]);

  const handleExportPdf = useCallback(async () => {
    if (!api || exportingPdf) return;
    setExportingPdf(true);
    setError(null);
    try {
      const res = await api.export_pdf();
      if (!res.cancelled) {
        if (!res.ok) setError(res.error ?? "Failed to export PDF.");
        else if (res.file_name) setStatusNotice(`Exported PDF: ${res.file_name}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export PDF.");
    } finally {
      setExportingPdf(false);
    }
  }, [api, exportingPdf]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-49), deckRef.current]);
    setDeck(prev);
    setEditingElementId(null);
    setSelectedIds([]);
    markDirty();
  }, [undoStack, markDirty]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-49), deckRef.current]);
    setDeck(next);
    setEditingElementId(null);
    setSelectedIds([]);
    markDirty();
  }, [redoStack, markDirty]);

  const handleAddImage = useCallback(async () => {
    if (!api) return;
    const picked = await api.pick_image_file();
    if (picked.cancelled) return;
    if (!picked.ok || !picked.data_url) {
      setError(picked.error ?? "Could not insert image.");
      return;
    }
    const imgEl: SlideElement = {
      id: nextId("img"),
      type: "image",
      x: 240,
      y: 120,
      w: 440,
      h: 280,
      src: picked.data_url,
      alt: picked.name || "Slide image",
    };
    commitDeck(
      updateSlideAt(deckRef.current, activeSlideIndex, (slide) => ({
        ...slide,
        elements: [...slide.elements, imgEl],
      })),
    );
    setSelectedIds([imgEl.id]);
  }, [api, activeSlideIndex, commitDeck]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    commitDeck(
      updateSlideAt(deckRef.current, activeSlideIndex, (slide) => ({
        ...slide,
        elements: slide.elements.filter((el) => !idSet.has(el.id)),
      })),
    );
    setSelectedIds([]);
    setEditingElementId(null);
  }, [selectedIds, activeSlideIndex, commitDeck]);

  const handleCopySelected = useCallback(() => {
    if (selectedElements.length === 0) return;
    setClipboardElements(JSON.parse(JSON.stringify(selectedElements)) as SlideElement[]);
  }, [selectedElements]);

  const handleCutSelected = useCallback(() => {
    if (selectedElements.length === 0) return;
    setClipboardElements(JSON.parse(JSON.stringify(selectedElements)) as SlideElement[]);
    handleDeleteSelected();
  }, [selectedElements, handleDeleteSelected]);

  const handlePasteElements = useCallback(() => {
    if (clipboardElements.length === 0) return;
    const clones = cloneElementsWithOffset(clipboardElements, 20);
    commitDeck(
      updateSlideAt(deckRef.current, activeSlideIndex, (slide) => ({
        ...slide,
        elements: [...slide.elements, ...clones],
      })),
    );
    setSelectedIds(clones.map((c) => c.id));
  }, [clipboardElements, activeSlideIndex, commitDeck]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedElements.length === 0) return;
    const clones = cloneElementsWithOffset(selectedElements, 18);
    commitDeck(
      updateSlideAt(deckRef.current, activeSlideIndex, (slide) => ({
        ...slide,
        elements: [...slide.elements, ...clones],
      })),
    );
    setSelectedIds(clones.map((c) => c.id));
  }, [selectedElements, activeSlideIndex, commitDeck]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (presenting || gridSorterOpen) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "INPUT" ||
        target?.tagName === "SELECT";

      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (e.shiftKey) void handleSaveAs();
        else void handleSave();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "o") {
        e.preventDefault();
        void handleOpen();
        return;
      }
      if (e.key === "F5") {
        e.preventDefault();
        setEditingElementId(null);
        setPresenting(true);
        return;
      }
      if (inInput || editingElementId) return;

      if (ctrl && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "c") {
        e.preventDefault();
        handleCopySelected();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "x") {
        e.preventDefault();
        handleCutSelected();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "v") {
        e.preventDefault();
        handlePasteElements();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "d") {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setSelectedIds(activeSlide.elements.map((el) => el.id));
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }

      if (
        selectedIds.length > 0 &&
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 2;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        const idSet = new Set(selectedIds);
        commitDeck(
          updateSlideAt(deckRef.current, activeSlideIndex, (slide) => ({
            ...slide,
            elements: slide.elements.map((el) =>
              idSet.has(el.id) ? { ...el, x: el.x + dx, y: el.y + dy } : el,
            ),
          })),
        );
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    presenting,
    gridSorterOpen,
    editingElementId,
    selectedIds,
    activeSlide.elements,
    activeSlideIndex,
    handleSave,
    handleSaveAs,
    handleOpen,
    handleUndo,
    handleRedo,
    handleCopySelected,
    handleCutSelected,
    handlePasteElements,
    handleDuplicateSelected,
    handleDeleteSelected,
    commitDeck,
  ]);

  const showPrintFooter = Boolean(deck.footer?.showSlideNumber || deck.footer?.text?.trim());

  return (
    <div className="df-slides">
      <header className="df-slides-header">
        <div className="df-slides-titlebar">
          <span className="df-app-tag">Deskforge Slides</span>
          <span className="df-doc-name">{isDirty ? `*${fileName}` : fileName}</span>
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
              onOpenUrl={(url) => void api?.open_external_url?.(url)}
            />
            <span className="df-doc-status">
              {statusNotice ? statusNotice : isDirty ? "Unsaved changes" : "Saved locally"}
            </span>
          </div>
        </div>

        <SlidesToolbar
          hasBridge={Boolean(api)}
          saving={saving}
          exportingPdf={exportingPdf}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          templates={templates}
          slideBackground={activeSlide.background || "#ffffff"}
          slideTransition={(activeSlide.transition ?? "none") as SlideTransition}
          footer={deck.footer}
          selectedElements={selectedElements}
          systemFonts={systemFonts}
          onNewWindow={() => void api?.open_app("slides")}
          onNewFromTemplate={(tplId) => void api?.open_app("slides", null, tplId)}
          onOpen={() => void handleOpen()}
          onSave={() => void handleSave()}
          onSaveAs={() => void handleSaveAs()}
          onExportPdf={() => void handleExportPdf()}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onAddSlide={(preset: SlideLayoutPreset) => {
            setSelectedIds([]);
            setEditingElementId(null);
            commitDeck(addSlideAfter(deckRef.current, activeSlideIndex, preset));
          }}
          onChangeSlideBackground={(color) =>
            commitDeck(
              updateSlideAt(deckRef.current, activeSlideIndex, (s) => ({
                ...s,
                background: color,
                backgroundGradient: undefined,
              })),
            )
          }
          onChangeSlideTransition={(tr: SlideTransition) =>
            commitDeck(
              updateSlideAt(deckRef.current, activeSlideIndex, (s) => ({
                ...s,
                transition: tr,
              })),
            )
          }
          onApplyDeckTheme={(themeId) => commitDeck(applyThemeToDeck(deckRef.current, themeId))}
          onToggleSlideNumbers={() =>
            commitDeck({
              ...deckRef.current,
              footer: {
                text: deckRef.current.footer?.text ?? "",
                color: deckRef.current.footer?.color ?? "#64748b",
                showSlideNumber: !(deckRef.current.footer?.showSlideNumber ?? false),
              },
            })
          }
          onChangeFooterText={(text) =>
            commitDeck({
              ...deckRef.current,
              footer: {
                showSlideNumber: deckRef.current.footer?.showSlideNumber ?? false,
                color: deckRef.current.footer?.color ?? "#64748b",
                text,
              },
            })
          }
          onAddTextBox={() => {
            const el = makeDefaultTextElement();
            commitDeck(
              updateSlideAt(deckRef.current, activeSlideIndex, (s) => ({
                ...s,
                elements: [...s.elements, el],
              })),
            );
            setSelectedIds([el.id]);
            setEditingElementId(el.id);
          }}
          onAddShape={(kind: ShapeKind) => {
            const el = makeDefaultShapeElement(kind);
            commitDeck(
              updateSlideAt(deckRef.current, activeSlideIndex, (s) => ({
                ...s,
                elements: [...s.elements, el],
              })),
            );
            setSelectedIds([el.id]);
          }}
          onAddTable={() => {
            const tbl = makeDefaultTableElement();
            commitDeck(
              updateSlideAt(deckRef.current, activeSlideIndex, (s) => ({
                ...s,
                elements: [...s.elements, tbl],
              })),
            );
            setSelectedIds([tbl.id]);
          }}
          onAddImage={() => void handleAddImage()}
          onOpenGridSorter={() => setGridSorterOpen(true)}
          onUpdateSelectedElement={(patch) => {
            if (selectedIds.length !== 1) return;
            commitDeck(
              updateElementOnSlide(
                deckRef.current,
                activeSlideIndex,
                selectedIds[0],
                (el) => {
                  const next = { ...el, ...patch } as SlideElement;
                  if (next.type === "text" || next.type === "shape") {
                    delete next.richParagraphs;
                  }
                  return next;
                },
              ),
            );
          }}
          onMutateTable={(act) => {
            if (selectedIds.length !== 1) return;
            const targetId = selectedIds[0];
            commitDeck(
              updateElementOnSlide(deckRef.current, activeSlideIndex, targetId, (el) => {
                if (el.type !== "table") return el;
                if (act === "toggleHeader") return { ...el, headerRow: !el.headerRow };
                return mutateTableElement(el, { type: act });
              }),
            );
          }}
          onAlignSelected={(op: AlignOperation) => {
            if (selectedIds.length === 0) return;
            commitDeck(
              updateSlideAt(deckRef.current, activeSlideIndex, (s) =>
                alignElementsOnSlide(
                  s,
                  selectedIds,
                  op,
                  deckRef.current.width || CANVAS_WIDTH,
                  deckRef.current.height || CANVAS_HEIGHT,
                ),
              ),
            );
          }}
          onReorderSelected={(dir) => {
            if (selectedIds.length !== 1) return;
            commitDeck(reorderElement(deckRef.current, activeSlideIndex, selectedIds[0], dir));
          }}
          onDuplicateSelected={handleDuplicateSelected}
          onDeleteSelected={handleDeleteSelected}
          onStartPresent={() => {
            setEditingElementId(null);
            setPresenting(true);
          }}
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
                onClick={() => {
                  setDeck(recoveryDraft.deck);
                  setRecoveryDraft(null);
                  markDirty();
                }}
              >
                Restore Draft
              </button>
              <button
                type="button"
                className="df-tool-btn"
                onClick={() => {
                  void api?.discard_recovery_draft(recoveryDraft.key);
                  setRecoveryDraft(null);
                }}
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="df-slides-error" role="alert">
            <span>{error}</span>
            <button type="button" className="df-error-dismiss" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        )}
      </header>

      <div className="df-slides-workspace">
        <SlideThumbnails
          slides={deck.slides}
          canvasWidth={deck.width || CANVAS_WIDTH}
          canvasHeight={deck.height || CANVAS_HEIGHT}
          activeIndex={activeSlideIndex}
          onSelectSlide={(idx) => {
            setSelectedIds([]);
            setEditingElementId(null);
            setDeck((prev) => ({ ...prev, activeSlideIndex: idx }));
          }}
          onAddSlide={() => {
            setSelectedIds([]);
            setEditingElementId(null);
            commitDeck(addSlideAfter(deckRef.current, activeSlideIndex, "titleContent"));
          }}
          onDuplicateSlide={(idx) => {
            setSelectedIds([]);
            setEditingElementId(null);
            commitDeck(duplicateSlideAt(deckRef.current, idx));
          }}
          onDeleteSlide={(idx) => {
            setSelectedIds([]);
            setEditingElementId(null);
            commitDeck(deleteSlideAt(deckRef.current, idx));
          }}
          onMoveSlide={(idx, delta) => {
            commitDeck(moveSlide(deckRef.current, idx, delta));
          }}
        />

        <main className="df-slides-center">
          <SlideCanvas
            slide={activeSlide}
            slideIndex={activeSlideIndex}
            canvasWidth={deck.width || CANVAS_WIDTH}
            canvasHeight={deck.height || CANVAS_HEIGHT}
            footer={deck.footer}
            selectedIds={selectedIds}
            editingId={editingElementId}
            zoom={zoom}
            onSelectIds={setSelectedIds}
            onStartEditElement={setEditingElementId}
            onFinishEdit={() => setEditingElementId(null)}
            onMoveSelected={(positions, recordHistory = false) => {
              const map = new Map(positions.map((p) => [p.id, p]));
              const nextDeck = updateSlideAt(deckRef.current, activeSlideIndex, (s) => ({
                ...s,
                elements: s.elements.map((el) => {
                  const p = map.get(el.id);
                  return p ? { ...el, x: p.x, y: p.y } : el;
                }),
              }));
              commitDeck(nextDeck, recordHistory);
            }}
            onUpdateElement={(id, patch, recordHistory = true) => {
              const nextDeck = updateElementOnSlide(
                deckRef.current,
                activeSlideIndex,
                id,
                (el) => {
                  const next = { ...el, ...patch } as SlideElement;
                  if ("text" in patch && (next.type === "text" || next.type === "shape")) {
                    delete next.richParagraphs;
                  }
                  return next;
                },
              );
              commitDeck(nextDeck, recordHistory);
            }}
            onCommitSnapshot={(prevSlide: SlideData) => {
              const snapshotDeck: DeckData = {
                ...deckRef.current,
                slides: deckRef.current.slides.map((s, idx) =>
                  idx === activeSlideIndex ? prevSlide : s,
                ),
              };
              setUndoStack((prev) => [...prev.slice(-49), snapshotDeck]);
              setRedoStack([]);
              markDirty();
            }}
            onContextMenu={(x, y) => setContextMenu({ x, y })}
          />

          <section className="df-speaker-notes" aria-label="Speaker notes">
            <label htmlFor="speaker-notes-input" className="df-speaker-notes-label">
              Speaker Notes (Slide {activeSlideIndex + 1})
            </label>
            <textarea
              id="speaker-notes-input"
              className="df-speaker-notes-input"
              placeholder="Add speaker notes for this slide..."
              value={activeSlide.notes}
              onChange={(e) => {
                const notes = e.target.value;
                commitDeck(
                  updateSlideAt(deckRef.current, activeSlideIndex, (s) => ({ ...s, notes })),
                  false,
                );
              }}
            />
          </section>
        </main>
      </div>

      {/* Hidden print-only deck rendering every slide full-page for WebKit PDF export */}
      <div className="df-print-deck" aria-hidden="true">
        {deck.slides.map((slide, sIdx) => (
          <div
            key={slide.id}
            className="df-print-slide"
            style={{
              width: deck.width || CANVAS_WIDTH,
              height: deck.height || CANVAS_HEIGHT,
              background: slide.backgroundGradient || slide.background || "#ffffff",
            }}
          >
            {slide.elements.map((el) => (
              <div
                key={el.id}
                style={{
                  position: "absolute",
                  left: el.x,
                  top: el.y,
                  width: el.w,
                  height: el.h,
                  opacity: el.opacity ?? 1,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                }}
              >
                <SlideElementView element={el} />
              </div>
            ))}
            {showPrintFooter && (
              <div className="df-slide-footer-bar" style={{ color: deck.footer?.color || "#64748b" }}>
                <span>{deck.footer?.text || ""}</span>
                {deck.footer?.showSlideNumber && <span>{sIdx + 1}</span>}
              </div>
            )}
          </div>
        ))}
      </div>

      <SlideContextMenu
        menu={contextMenu}
        hasSelection={selectedIds.length > 0}
        hasClipboard={clipboardElements.length > 0}
        onClose={() => setContextMenu(null)}
        onCopy={handleCopySelected}
        onCut={handleCutSelected}
        onPaste={handlePasteElements}
        onDuplicate={handleDuplicateSelected}
        onReorder={(dir) => {
          if (selectedIds.length === 1) {
            commitDeck(reorderElement(deckRef.current, activeSlideIndex, selectedIds[0], dir));
          }
        }}
        onAlign={(op) =>
          commitDeck(
            updateSlideAt(deckRef.current, activeSlideIndex, (s) =>
              alignElementsOnSlide(
                s,
                selectedIds,
                op,
                deckRef.current.width || CANVAS_WIDTH,
                deckRef.current.height || CANVAS_HEIGHT,
              ),
            ),
          )
        }
        onDelete={handleDeleteSelected}
      />

      <SlideGridModal
        open={gridSorterOpen}
        slides={deck.slides}
        canvasWidth={deck.width || CANVAS_WIDTH}
        canvasHeight={deck.height || CANVAS_HEIGHT}
        activeIndex={activeSlideIndex}
        onSelectSlide={(idx) => {
          setSelectedIds([]);
          setEditingElementId(null);
          setDeck((prev) => ({ ...prev, activeSlideIndex: idx }));
        }}
        onMoveSlideTo={(fromIdx, toIdx) => commitDeck(moveSlideTo(deckRef.current, fromIdx, toIdx))}
        onAddSlide={() => commitDeck(addSlideAfter(deckRef.current, activeSlideIndex, "titleContent"))}
        onDuplicateSlide={(idx) => commitDeck(duplicateSlideAt(deckRef.current, idx))}
        onDeleteSlide={(idx) => commitDeck(deleteSlideAt(deckRef.current, idx))}
        onClose={() => setGridSorterOpen(false)}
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

      {presenting && (
        <PresenterOverlay
          slides={deck.slides}
          canvasWidth={deck.width || CANVAS_WIDTH}
          canvasHeight={deck.height || CANVAS_HEIGHT}
          initialIndex={activeSlideIndex}
          footer={deck.footer}
          onClose={() => setPresenting(false)}
        />
      )}

      <footer className="df-slides-statusbar">
        <span>
          Slide {activeSlideIndex + 1} of {deck.slides.length}
          {selectedIds.length > 1 ? ` · ${selectedIds.length} selected` : ""}
        </span>
        <span className="df-slides-path">{filePath ?? "Unsaved presentation"}</span>
        <div className="df-statusbar-zoom" aria-label="Canvas zoom">
          <button
            type="button"
            className="df-status-btn"
            disabled={zoom <= 0.6}
            onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.1) * 100) / 100))}
          >
            −
          </button>
          <button type="button" className="df-status-btn" onClick={() => setZoom(1)}>
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="df-status-btn"
            disabled={zoom >= 1.6}
            onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.1) * 100) / 100))}
          >
            +
          </button>
        </div>
      </footer>
    </div>
  );
}
