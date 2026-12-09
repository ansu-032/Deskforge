import type { SlideData } from "../types";
import { SlideElementView } from "./SlideElementView";

interface SlideThumbnailsProps {
  slides: SlideData[];
  canvasWidth: number;
  canvasHeight: number;
  activeIndex: number;
  onSelectSlide: (idx: number) => void;
  onAddSlide: () => void;
  onDuplicateSlide: (idx: number) => void;
  onDeleteSlide: (idx: number) => void;
  onMoveSlide: (idx: number, delta: number) => void;
}

const THUMB_WIDTH = 160;

export function SlideThumbnails({
  slides,
  canvasWidth,
  canvasHeight,
  activeIndex,
  onSelectSlide,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onMoveSlide,
}: SlideThumbnailsProps) {
  const thumbScale = THUMB_WIDTH / canvasWidth;
  const thumbHeight = Math.round(canvasHeight * thumbScale);
  return (
    <aside className="df-slides-sidebar" aria-label="Slide thumbnails">
      <div className="df-slides-sidebar-head">
        <span>Slides ({slides.length})</span>
        <button type="button" className="df-slide-mini-btn" title="Add slide" onClick={onAddSlide}>
          + New
        </button>
      </div>

      <div className="df-slides-thumb-list">
        {slides.map((slide, idx) => {
          const isActive = idx === activeIndex;
          return (
            <div
              key={slide.id}
              className={`df-slide-thumb-card ${isActive ? "is-active" : ""}`}
              onClick={() => onSelectSlide(idx)}
            >
              <div className="df-slide-thumb-row">
                <span className="df-slide-thumb-num">{idx + 1}</span>
                <div
                  className="df-slide-thumb-preview"
                  style={{ width: THUMB_WIDTH, height: thumbHeight }}
                >
                  <div
                    className="df-slide-thumb-stage"
                    style={{
                      width: canvasWidth,
                      height: canvasHeight,
                      background: slide.backgroundGradient || slide.background || "#ffffff",
                      transform: `scale(${thumbScale})`,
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
              </div>

              {isActive && (
                <div className="df-slide-thumb-actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="df-slide-mini-btn"
                    title="Move up"
                    disabled={idx === 0}
                    onClick={() => onMoveSlide(idx, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="df-slide-mini-btn"
                    title="Move down"
                    disabled={idx === slides.length - 1}
                    onClick={() => onMoveSlide(idx, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="df-slide-mini-btn"
                    title="Duplicate slide"
                    onClick={() => onDuplicateSlide(idx)}
                  >
                    Dup
                  </button>
                  <button
                    type="button"
                    className="df-slide-mini-btn df-slide-mini-danger"
                    title="Delete slide"
                    disabled={slides.length <= 1}
                    onClick={() => onDeleteSlide(idx)}
                  >
                    Del
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
