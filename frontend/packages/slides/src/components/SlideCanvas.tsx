import { useEffect, useRef, useState } from "react";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../slideOps";
import type { SlideData, SlideElement } from "../types";
import { SlideElementView } from "./SlideElementView";

interface SlideCanvasProps {
  slide: SlideData;
  selectedId: string | null;
  editingId: string | null;
  zoom: number;
  onSelectElement: (id: string | null) => void;
  onStartEditElement: (id: string) => void;
  onFinishEdit: () => void;
  onUpdateElement: (id: string, patch: Partial<SlideElement>, recordHistory?: boolean) => void;
  onCommitSnapshot: (prevSlide: SlideData) => void;
}

type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const HANDLES: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export function SlideCanvas({
  slide,
  selectedId,
  editingId,
  zoom,
  onSelectElement,
  onStartEditElement,
  onFinishEdit,
  onUpdateElement,
  onCommitSnapshot,
}: SlideCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(0.85);
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const recompute = () => {
      const availW = Math.max(320, el.clientWidth - 48);
      const availH = Math.max(200, el.clientHeight - 40);
      const next = Math.min(availW / CANVAS_WIDTH, availH / CANVAS_HEIGHT, 1.35);
      setFitScale(Math.max(0.35, next));
    };
    recompute();
    const ro = new ResizeObserver(recompute);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = fitScale * zoom;

  function beginDrag(el: SlideElement, startClientX: number, startClientY: number) {
    const startSlideSnapshot = JSON.parse(JSON.stringify(slide)) as SlideData;
    const startX = el.x;
    const startY = el.y;
    let moved = false;

    function onMove(ev: MouseEvent) {
      const dx = (ev.clientX - startClientX) / scale;
      const dy = (ev.clientY - startClientY) / scale;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) moved = true;

      let nextX = Math.round(startX + dx);
      let nextY = Math.round(startY + dy);

      const centerX = nextX + el.w / 2;
      const centerY = nextY + el.h / 2;
      const snapV = Math.abs(centerX - CANVAS_WIDTH / 2) <= 7;
      const snapH = Math.abs(centerY - CANVAS_HEIGHT / 2) <= 7;
      if (snapV) nextX = Math.round(CANVAS_WIDTH / 2 - el.w / 2);
      if (snapH) nextY = Math.round(CANVAS_HEIGHT / 2 - el.h / 2);

      setGuides({ v: snapV, h: snapH });
      onUpdateElement(el.id, { x: nextX, y: nextY }, false);
    }

    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      setGuides({ v: false, h: false });
      if (moved) {
        onCommitSnapshot(startSlideSnapshot);
      }
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function beginResize(
    el: SlideElement,
    handle: ResizeHandle,
    startClientX: number,
    startClientY: number,
  ) {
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

      if (handle.includes("e")) nextW = Math.max(32, Math.round(sw + dx));
      if (handle.includes("s")) nextH = Math.max(24, Math.round(sh + dy));
      if (handle.includes("w")) {
        const w = Math.max(32, Math.round(sw - dx));
        nextX = Math.round(sx + (sw - w));
        nextW = w;
      }
      if (handle.includes("n")) {
        const h = Math.max(24, Math.round(sh - dy));
        nextY = Math.round(sy + (sh - h));
        nextH = h;
      }

      onUpdateElement(el.id, { x: nextX, y: nextY, w: nextW, h: nextH }, false);
    }

    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (changed) {
        onCommitSnapshot(startSlideSnapshot);
      }
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  return (
    <div
      ref={viewportRef}
      className="df-slide-stage-viewport"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onFinishEdit();
          onSelectElement(null);
        }
      }}
    >
      <div
        className="df-slide-stage-frame"
        style={{
          width: Math.round(CANVAS_WIDTH * scale),
          height: Math.round(CANVAS_HEIGHT * scale),
        }}
      >
        <div
          className="df-slide-canvas"
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            background: slide.background || "#ffffff",
            transform: `scale(${scale})`,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              onFinishEdit();
              onSelectElement(null);
            }
          }}
        >
          {guides.v && <div className="df-slide-guide-v" />}
          {guides.h && <div className="df-slide-guide-h" />}

          {slide.elements.map((el) => {
            const isSelected = el.id === selectedId;
            const isEditing = el.id === editingId && el.type !== "image";
            return (
              <div
                key={el.id}
                className={`df-slide-element ${isSelected ? "is-selected" : ""}`}
                style={{
                  left: el.x,
                  top: el.y,
                  width: el.w,
                  height: el.h,
                  cursor: isEditing ? "text" : "move",
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  if (isEditing) return;
                  if (editingId && editingId !== el.id) onFinishEdit();
                  onSelectElement(el.id);
                  beginDrag(el, e.clientX, e.clientY);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (el.type !== "image") {
                    onSelectElement(el.id);
                    onStartEditElement(el.id);
                  }
                }}
              >
                <SlideElementView
                  element={el}
                  editing={isEditing}
                  onChangeText={(nextText) =>
                    onUpdateElement(el.id, { text: nextText } as Partial<SlideElement>, false)
                  }
                  onFinishEdit={onFinishEdit}
                />

                {isSelected && !isEditing && (
                  <>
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
        </div>
      </div>
    </div>
  );
}
