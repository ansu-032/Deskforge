import { useEffect, useRef, useState } from "react";
import type { DeckFooterConfig, SlideData } from "../types";
import { SlideElementView } from "./SlideElementView";

interface PresenterOverlayProps {
  slides: SlideData[];
  canvasWidth: number;
  canvasHeight: number;
  initialIndex: number;
  footer?: DeckFooterConfig;
  onClose: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function PresenterOverlay({
  slides,
  canvasWidth,
  canvasHeight,
  initialIndex,
  footer,
  onClose,
}: PresenterOverlayProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [idx, setIdx] = useState(Math.max(0, Math.min(initialIndex, slides.length - 1)));
  const [showNotes, setShowNotes] = useState(false);
  const [laserEnabled, setLaserEnabled] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [scale, setScale] = useState(1);

  const slide = slides[idx] ?? slides[0];
  const transitionClass =
    slide.transition && slide.transition !== "none" ? `df-trans-${slide.transition}` : "";
  const showFooter = Boolean(footer?.showSlideNumber || footer?.text?.trim());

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
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    function recompute() {
      const s = Math.min(
        (window.innerWidth - 32) / canvasWidth,
        (window.innerHeight - 64) / canvasHeight,
      );
      setScale(Math.max(0.3, s));
    }
    recompute();
    window.addEventListener("resize", recompute);
    return () => window.removeEventListener("resize", recompute);
  }, [canvasWidth, canvasHeight]);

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
      } else if (e.key.toLowerCase() === "l") {
        setLaserEnabled((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [slides.length, onClose]);

  return (
    <div
      ref={rootRef}
      className={`df-presenter-backdrop ${laserEnabled ? "is-laser-active" : ""}`}
      role="dialog"
      aria-label="Slideshow presenter"
      onMouseMove={(e) => {
        if (laserEnabled) setLaserPos({ x: e.clientX, y: e.clientY });
      }}
    >
      <div
        className="df-presenter-stage-wrap"
        onClick={() => {
          if (!laserEnabled) setIdx((i) => Math.min(slides.length - 1, i + 1));
        }}
      >
        <div
          key={slide.id}
          className={`df-slide-canvas ${transitionClass}`}
          style={{
            width: canvasWidth,
            height: canvasHeight,
            background: slide.backgroundGradient || slide.background || "#ffffff",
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
                opacity: el.opacity ?? 1,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
              }}
            >
              <SlideElementView element={el} />
            </div>
          ))}

          {showFooter && (
            <div className="df-slide-footer-bar" style={{ color: footer?.color || "#64748b" }}>
              <span>{footer?.text || ""}</span>
              {footer?.showSlideNumber && <span>{idx + 1}</span>}
            </div>
          )}
        </div>
      </div>

      {laserEnabled && laserPos && (
        <div
          className="df-presenter-laser-dot"
          style={{ left: laserPos.x, top: laserPos.y }}
          aria-hidden="true"
        />
      )}

      {showNotes && slide.notes && (
        <div className="df-presenter-notes" onClick={(e) => e.stopPropagation()}>
          <strong>Speaker Notes:</strong> {slide.notes}
        </div>
      )}

      <div className="df-presenter-hud" onClick={(e) => e.stopPropagation()}>
        <span className="df-presenter-timer" title="Elapsed time — click to reset" onClick={() => setElapsedSec(0)}>
          {formatTimer(elapsedSec)}
        </span>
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
          className={`df-presenter-btn ${laserEnabled ? "is-active" : ""}`}
          onClick={() => setLaserEnabled((prev) => !prev)}
        >
          Laser (L)
        </button>
        <button
          type="button"
          className={`df-presenter-btn ${showNotes ? "is-active" : ""}`}
          onClick={() => setShowNotes((prev) => !prev)}
        >
          Notes (N)
        </button>
        <button type="button" className="df-presenter-btn" onClick={onClose}>
          Exit (Esc)
        </button>
      </div>
    </div>
  );
}
