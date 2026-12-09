import { useEffect, useRef, useState } from "react";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../slideOps";
import type { SlideData } from "../types";
import { SlideElementView } from "./SlideElementView";

interface PresenterOverlayProps {
  slides: SlideData[];
  initialIndex: number;
  onClose: () => void;
}

export function PresenterOverlay({ slides, initialIndex, onClose }: PresenterOverlayProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [idx, setIdx] = useState(Math.max(0, Math.min(initialIndex, slides.length - 1)));
  const [showNotes, setShowNotes] = useState(false);
  const [scale, setScale] = useState(1);

  const slide = slides[idx] ?? slides[0];

  useEffect(() => {
    const node = rootRef.current;
    if (node && node.requestFullscreen) {
      void node.requestFullscreen().catch(() => undefined);
    }
    return () => {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);

  useEffect(() => {
    function recompute() {
      const s = Math.min(
        (window.innerWidth - 32) / CANVAS_WIDTH,
        (window.innerHeight - 64) / CANVAS_HEIGHT,
      );
      setScale(Math.max(0.3, s));
    }
    recompute();
    window.addEventListener("resize", recompute);
    return () => window.removeEventListener("resize", recompute);
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        setIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setIdx((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === "n") {
        setShowNotes((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [slides.length, onClose]);

  return (
    <div ref={rootRef} className="df-presenter-backdrop" role="dialog" aria-label="Slideshow presenter">
      <div
        className="df-presenter-stage-wrap"
        onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
      >
        <div
          className="df-slide-canvas"
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            background: slide.background || "#ffffff",
            transform: `scale(${scale})`,
            transformOrigin: "center center",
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
              }}
            >
              <SlideElementView element={el} />
            </div>
          ))}
        </div>
      </div>

      {showNotes && slide.notes && (
        <div className="df-presenter-notes" onClick={(e) => e.stopPropagation()}>
          <strong>Speaker Notes:</strong> {slide.notes}
        </div>
      )}

      <div className="df-presenter-hud" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="df-presenter-btn"
          disabled={idx === 0}
          onClick={() => setIdx((i) => Math.max(0, i - 1))}
        >
          ‹ Prev
        </button>
        <span className="df-presenter-counter">
          Slide {idx + 1} / {slides.length}
        </span>
        <button
          type="button"
          className="df-presenter-btn"
          disabled={idx === slides.length - 1}
          onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
        >
          Next ›
        </button>
        <button
          type="button"
          className="df-presenter-btn"
          onClick={() => setShowNotes((prev) => !prev)}
        >
          {showNotes ? "Hide Notes" : "Notes (N)"}
        </button>
        <button type="button" className="df-presenter-btn" onClick={onClose}>
          Exit (Esc)
        </button>
      </div>
    </div>
  );
}
