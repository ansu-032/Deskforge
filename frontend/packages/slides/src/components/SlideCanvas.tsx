import { useEffect, useRef, useState } from "react";
import { mutateTableElement } from "../slideOps";
import type { DeckFooterConfig, SlideData, SlideElement } from "../types";
import { SlideElementView } from "./SlideElementView";

interface SlideCanvasProps {
  slide: SlideData;
  slideIndex: number;
  canvasWidth: number;
  canvasHeight: number;
  footer?: DeckFooterConfig;
  selectedIds: string[];
  editingId: string | null;
  zoom: number;
  onSelectIds: (ids: string[]) => void;
  onStartEditElement: (id: string) => void;
  onFinishEdit: () => void;
  onMoveSelected: (deltas: Array<{ id: string; x: number; y: number }>, recordHistory?: boolean) => void;
  onUpdateElement: (id: string, patch: Partial<SlideElement>, recordHistory?: boolean) => void;
  onCommitSnapshot: (prevSlide: SlideData) => void;
  onContextMenu: (x: number, y: number) => void;
}

type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const HANDLES: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export function SlideCanvas({
  slide,
  slideIndex,
  canvasWidth,
  canvasHeight,
  footer,
  selectedIds,
  editingId,
  zoom,
  onSelectIds,
  onStartEditElement,
  onFinishEdit,
  onMoveSelected,
  onUpdateElement,
  onCommitSnapshot,
  onContextMenu,
}: SlideCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(0.85);
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [editingTableCell, setEditingTableCell] = useState<{
    id: string;
    row: number;
    col: number;
  } | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const recompute = () => {
      const availW = Math.max(320, el.clientWidth - 48);
      const availH = Math.max(200, el.clientHeight - 40);
      const next = Math.min(availW / canvasWidth, availH / canvasHeight, 1.35);
      setFitScale(Math.max(0.35, next));
    };
    recompute();
    const ro = new ResizeObserver(recompute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [canvasWidth, canvasHeight]);

  const scale = fitScale * zoom;
  const selectedSet = new Set(selectedIds);
  const singleSelectedId = selectedIds.length === 1 ? selectedIds[0] : null;

  function beginDrag(activeEl: SlideElement, idsToMove: string[], startClientX: number, startClientY: number) {
    const startSlideSnapshot = JSON.parse(JSON.stringify(slide)) as SlideData;
    const idSet = new Set(idsToMove);
    const initialOffsets = slide.elements
      .filter((e) => idSet.has(e.id))
      .map((e) => ({ id: e.id, x: e.x, y: e.y }));
    let moved = false;

    function onMove(ev: MouseEvent) {
      const rawDx = (ev.clientX - startClientX) / scale;
      const rawDy = (ev.clientY - startClientY) / scale;
      if (Math.abs(rawDx) > 1 || Math.abs(rawDy) > 1) moved = true;

      let dx = Math.round(rawDx);
      let dy = Math.round(rawDy);

      if (initialOffsets.length === 1) {
        const cx = activeEl.x + dx + activeEl.w / 2;
        const cy = activeEl.y + dy + activeEl.h / 2;
        const snapV = Math.abs(cx - canvasWidth / 2) <= 7;
        const snapH = Math.abs(cy - canvasHeight / 2) <= 7;
        if (snapV) dx = Math.round(canvasWidth / 2 - activeEl.w / 2 - activeEl.x);
        if (snapH) dy = Math.round(canvasHeight / 2 - activeEl.h / 2 - activeEl.y);
        setGuides({ v: snapV, h: snapH });
      }

      onMoveSelected(
        initialOffsets.map((o) => ({ id: o.id, x: o.x + dx, y: o.y + dy })),
        false,
      );
    }

    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      setGuides({ v: false, h: false });
      if (moved) onCommitSnapshot(startSlideSnapshot);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function beginResize(el: SlideElement, handle: ResizeHandle, startClientX: number, startClientY: number) {
    const startSlideSnapshot = JSON.parse(JSON.stringify(slide)) as SlideData;
    const { x: sx, y: sy, w: sw, h: sh } = el;
    let changed = false;

    function onMove(ev: MouseEvent) {
      const dx = (ev.clientX - startClientX) / scale;
      const dy = (ev.clientY - startClientY) / scale;
      changed = true;

      let nextX = sx;
      let nextY = sy;
      let nextW = sw;
      let nextH = sh;

      if (handle.includes("e")) nextW = Math.max(24, Math.round(sw + dx));
      if (handle.includes("s")) nextH = Math.max(16, Math.round(sh + dy));
      if (handle.includes("w")) {
        const w = Math.max(24, Math.round(sw - dx));
        nextX = Math.round(sx + (sw - w));
        nextW = w;
      }
      if (handle.includes("n")) {
        const h = Math.max(16, Math.round(sh - dy));
        nextY = Math.round(sy + (sh - h));
        nextH = h;
      }

      onUpdateElement(el.id, { x: nextX, y: nextY, w: nextW, h: nextH }, false);
    }

    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (changed) onCommitSnapshot(startSlideSnapshot);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function beginRotate(el: SlideElement) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const startSlideSnapshot = JSON.parse(JSON.stringify(slide)) as SlideData;
    const centerScreenX = rect.left + (el.x + el.w / 2) * scale;
    const centerScreenY = rect.top + (el.y + el.h / 2) * scale;
    let changed = false;

    function onMove(ev: MouseEvent) {
      changed = true;
      const rad = Math.atan2(ev.clientY - centerScreenY, ev.clientX - centerScreenX);
      let deg = Math.round((rad * 180) / Math.PI + 90);
      if (deg < 0) deg += 360;
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
      onUpdateElement(el.id, { rotation: deg % 360 }, false);
    }

    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (changed) onCommitSnapshot(startSlideSnapshot);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function beginMarquee(startClientX: number, startClientY: number) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = (startClientX - rect.left) / scale;
    const sy = (startClientY - rect.top) / scale;
    let dragged = false;

    function onMove(ev: MouseEvent) {
      if (!rect) return;
      const cx = (ev.clientX - rect.left) / scale;
      const cy = (ev.clientY - rect.top) / scale;
      if (Math.abs(cx - sx) > 4 || Math.abs(cy - sy) > 4) dragged = true;
      if (!dragged) return;
      setMarquee({
        x: Math.min(sx, cx),
        y: Math.min(sy, cy),
        w: Math.abs(cx - sx),
        h: Math.abs(cy - sy),
      });
    }

    function onUp(ev: MouseEvent) {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (dragged && rect) {
        const cx = (ev.clientX - rect.left) / scale;
        const cy = (ev.clientY - rect.top) / scale;
        const box = {
          x1: Math.min(sx, cx),
          y1: Math.min(sy, cy),
          x2: Math.max(sx, cx),
          y2: Math.max(sy, cy),
        };
        const hits = slide.elements
          .filter(
            (el) =>
              el.x + el.w >= box.x1 &&
              el.x <= box.x2 &&
              el.y + el.h >= box.y1 &&
              el.y <= box.y2,
          )
          .map((el) => el.id);
        onSelectIds(hits);
      }
      setMarquee(null);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  const showFooter = Boolean(footer?.showSlideNumber || footer?.text?.trim());

  return (
    <div
      ref={viewportRef}
      className="df-slide-stage-viewport"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onFinishEdit();
          setEditingTableCell(null);
          onSelectIds([]);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e.clientX, e.clientY);
      }}
    >
      <div
        className="df-slide-stage-frame"
        style={{
          width: Math.round(canvasWidth * scale),
          height: Math.round(canvasHeight * scale),
        }}
      >
        <div
          ref={canvasRef}
          className="df-slide-canvas"
          style={{
            width: canvasWidth,
            height: canvasHeight,
            background: slide.backgroundGradient || slide.background || "#ffffff",
            transform: `scale(${scale})`,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && e.button === 0) {
              onFinishEdit();
              setEditingTableCell(null);
              onSelectIds([]);
              beginMarquee(e.clientX, e.clientY);
            }
          }}
        >
          {guides.v && <div className="df-slide-guide-v" />}
          {guides.h && <div className="df-slide-guide-h" />}

          {marquee && (
            <div
              className="df-slide-marquee"
              style={{
                left: marquee.x,
                top: marquee.y,
                width: marquee.w,
                height: marquee.h,
              }}
            />
          )}

          {slide.elements.map((el) => {
            const isSelected = selectedSet.has(el.id);
            const isSingle = el.id === singleSelectedId;
            const isEditing = el.id === editingId && (el.type === "text" || el.type === "shape");
            const activeCell =
              editingTableCell && editingTableCell.id === el.id
                ? { row: editingTableCell.row, col: editingTableCell.col }
                : null;

            return (
              <div
                key={el.id}
                className={`df-slide-element ${isSelected ? "is-selected" : ""}`}
                style={{
                  left: el.x,
                  top: el.y,
                  width: el.w,
                  height: el.h,
                  opacity: el.opacity ?? 1,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  cursor: isEditing ? "text" : "move",
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  if (e.button === 2) {
                    if (!selectedSet.has(el.id)) onSelectIds([el.id]);
                    return;
                  }
                  if (isEditing || activeCell) return;
                  if (editingId && editingId !== el.id) onFinishEdit();
                  setEditingTableCell(null);

                  if (e.shiftKey) {
                    const next = selectedSet.has(el.id)
                      ? selectedIds.filter((id) => id !== el.id)
                      : [...selectedIds, el.id];
                    onSelectIds(next);
                    return;
                  }

                  const activeList = selectedSet.has(el.id) ? selectedIds : [el.id];
                  if (!selectedSet.has(el.id)) onSelectIds([el.id]);
                  beginDrag(el, activeList, e.clientX, e.clientY);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (el.type === "text" || el.type === "shape") {
                    onSelectIds([el.id]);
                    onStartEditElement(el.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!selectedSet.has(el.id)) onSelectIds([el.id]);
                  onContextMenu(e.clientX, e.clientY);
                }}
              >
                <SlideElementView
                  element={el}
                  editing={isEditing}
                  editingTableCell={activeCell}
                  onChangeText={(nextText) =>
                    onUpdateElement(el.id, { text: nextText } as Partial<SlideElement>, false)
                  }
                  onFinishEdit={() => {
                    onFinishEdit();
                    setEditingTableCell(null);
                  }}
                  onSelectTableCell={(row, col) => {
                    onSelectIds([el.id]);
                    setEditingTableCell({ id: el.id, row, col });
                  }}
                  onChangeTableCell={(row, col, value) => {
                    if (el.type !== "table") return;
                    const updated = mutateTableElement(el, { type: "cell", row, col, value });
                    onUpdateElement(el.id, { rows: updated.rows } as Partial<SlideElement>, true);
                  }}
                />

                {isSingle && !isEditing && !activeCell && (
                  <>
                    <div
                      className="df-slide-rotate-stem"
                      title="Drag to rotate (Shift snaps 15°)"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        beginRotate(el);
                      }}
                    >
                      <div className="df-slide-rotate-knob" />
                    </div>
                    {HANDLES.map((h) => (
                      <div
                        key={h}
                        className={`df-slide-handle df-handle-${h}`}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          beginResize(el, h, e.clientX, e.clientY);
                        }}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}

          {showFooter && (
            <div
              className="df-slide-footer-bar"
              style={{ color: footer?.color || "#64748b" }}
            >
              <span>{footer?.text || ""}</span>
              {footer?.showSlideNumber && <span>{slideIndex + 1}</span>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
