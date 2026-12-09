import { useState } from "react";
import type { SlideData, SlideTransition } from "../types";
import { SlideElementView } from "./SlideElementView";

interface SlideGridModalProps {
  open: boolean;
  slides: SlideData[];
  canvasWidth: number;
  canvasHeight: number;
  activeIndex: number;
  onSelectSlide: (idx: number) => void;
  onMoveSlideTo: (fromIdx: number, toIdx: number) => void;
  onAddSlide: () => void;
  onDuplicateSlide: (idx: number) => void;
  onDeleteSlide: (idx: number) => void;
  onClose: () => void;
}

const TRANSITION_LABELS: Record<SlideTransition, string> = {
  none: "",
  fade: "Fade",
  slide: "Slide",
  zoom: "Zoom",
};

export function SlideGridModal({
  open,
  slides,
  canvasWidth,
  canvasHeight,
  activeIndex,
  onSelectSlide,
  onMoveSlideTo,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onClose,
}: SlideGridModalProps) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  if (!open) return null;

  const gridScale = 216 / canvasWidth;
  const gridHeight = Math.round(canvasHeight * gridScale);

  return (
    <div className="df-modal-backdrop" role="dialog" aria-label="Slide Grid Sorter" onClick={onClose}>
      <div className="df-grid-modal" onClick={(e) => e.stopPropagation()}>
        <div className="df-modal-header">
          <h3 className="df-modal-title">Slide Sorter ({slides.length} slides) — Drag to reorder</h3>
          <div className="df-grid-head-actions">
            <button type="button" className="df-tool-btn" onClick={onAddSlide}>
              + Add Slide
            </button>
            <button type="button" className="df-tool-btn df-tool-btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>

        <div className="df-grid-cards">
          {slides.map((slide, idx) => {
            const isActive = idx === activeIndex;
            const tr = slide.transition ?? "none";
            return (
              <div
                key={slide.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== idx) {
                    onMoveSlideTo(dragIdx, idx);
                  }
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
                className={`df-grid-card ${isActive ? "is-active" : ""}`}
                onClick={() => {
                  onSelectSlide(idx);
                  onClose();
                }}
              >
                <div className="df-grid-preview" style={{ width: 216, height: gridHeight }}>
                  <div
                    className="df-slide-thumb-stage"
                    style={{
                      width: canvasWidth,
                      height: canvasHeight,
                      background: slide.backgroundGradient || slide.background || "#ffffff",
                      transform: `scale(${gridScale})`,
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
                  </div>
                </div>

                <div className="df-grid-card-meta" onClick={(e) => e.stopPropagation()}>
                  <span>
                    Slide {idx + 1}
                    {tr !== "none" ? ` · ${TRANSITION_LABELS[tr]}` : ""}
                  </span>
                  <div className="df-grid-card-btns">
                    <button
                      type="button"
                      className="df-slide-mini-btn"
                      onClick={() => onDuplicateSlide(idx)}
                      title="Duplicate slide"
                    >
                      Dup
                    </button>
                    <button
                      type="button"
                      className="df-slide-mini-btn df-slide-mini-danger"
                      disabled={slides.length <= 1}
                      onClick={() => onDeleteSlide(idx)}
                      title="Delete slide"
                    >
                      Del
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
