import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";

interface RulerProps {
  editor: Editor | null;
}

const DEFAULT_PAGE_WIDTH_PX = 794;
const PAGE_MARGIN_PX = 76;
const PX_PER_INCH = 96;
const PT_PER_INCH = 72;
const PX_PER_PT = PX_PER_INCH / PT_PER_INCH;
const PT_PER_PX = PT_PER_INCH / PX_PER_INCH;
const MIN_CONTENT_GAP_PX = 48;
const RULER_MAX_UNITS = 18;
const SUBDIVISIONS_PER_UNIT = 4;

type DragSide = "left" | "right";

function readIndentPt(editor: Editor | null): { leftPt: number; rightPt: number } {
  if (!editor) return { leftPt: 0, rightPt: 0 };
  const activeAttrs = editor.isActive("heading")
    ? editor.getAttributes("heading")
    : editor.getAttributes("paragraph");

  const leftPt = typeof activeAttrs.indentLeft === "number" ? activeAttrs.indentLeft : 0;
  const rightPt = typeof activeAttrs.indentRight === "number" ? activeAttrs.indentRight : 0;
  return { leftPt, rightPt };
}

function snapPt(rawPt: number, fine: boolean): number {
  if (fine) return Math.round(rawPt);
  return Math.round(rawPt / 3) * 3;
}

export function Ruler({ editor }: RulerProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [pageWidthPx, setPageWidthPx] = useState<number>(DEFAULT_PAGE_WIDTH_PX);
  const [dragging, setDragging] = useState<DragSide | null>(null);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.contentRect.width > 0) {
        setPageWidthPx(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const contentWidthPx = Math.max(120, pageWidthPx - PAGE_MARGIN_PX * 2);
  const { leftPt, rightPt } = readIndentPt(editor);

  const rawLeftPx = leftPt * PX_PER_PT;
  const rawRightPx = rightPt * PX_PER_PT;
  const maxTotalPx = Math.max(0, contentWidthPx - MIN_CONTENT_GAP_PX);

  const leftPx = Math.min(rawLeftPx, Math.max(0, maxTotalPx - rawRightPx));
  const rightPx = Math.min(rawRightPx, Math.max(0, maxTotalPx - leftPx));

  const leftHandleX = PAGE_MARGIN_PX + leftPx;
  const rightHandleX = PAGE_MARGIN_PX + contentWidthPx - rightPx;

  const unitPx = contentWidthPx / RULER_MAX_UNITS;

  const ticks = useMemo(() => {
    const result: Array<{ x: number; kind: "major" | "half" | "quarter"; label?: string }> = [];
    const totalSteps = RULER_MAX_UNITS * SUBDIVISIONS_PER_UNIT;
    const stepPx = contentWidthPx / totalSteps;

    for (let i = 0; i <= totalSteps; i += 1) {
      const x = PAGE_MARGIN_PX + i * stepPx;
      if (i % SUBDIVISIONS_PER_UNIT === 0) {
        result.push({ x, kind: "major", label: String(i / SUBDIVISIONS_PER_UNIT) });
      } else if (i % 2 === 0) {
        result.push({ x, kind: "half" });
      } else {
        result.push({ x, kind: "quarter" });
      }
    }
    return result;
  }, [contentWidthPx]);

  useEffect(() => {
    if (!dragging || !editor) return;

    function handlePointerMove(event: PointerEvent) {
      const el = trackRef.current;
      if (!el || !editor) return;

      const rect = el.getBoundingClientRect();
      const pointerX = event.clientX - rect.left;
      const fine = event.shiftKey;

      if (dragging === "left") {
        const maxLeftPx = Math.max(0, contentWidthPx - rightPx - MIN_CONTENT_GAP_PX);
        const clampedPx = Math.min(maxLeftPx, Math.max(0, pointerX - PAGE_MARGIN_PX));
        const nextPt = Math.max(0, snapPt(clampedPx * PT_PER_PX, fine));
        editor.commands.setParagraphIndent({ indentLeft: nextPt });
      } else {
        const rightMarginX = PAGE_MARGIN_PX + contentWidthPx;
        const maxRightPx = Math.max(0, contentWidthPx - leftPx - MIN_CONTENT_GAP_PX);
        const clampedPx = Math.min(maxRightPx, Math.max(0, rightMarginX - pointerX));
        const nextPt = Math.max(0, snapPt(clampedPx * PT_PER_PX, fine));
        editor.commands.setParagraphIndent({ indentRight: nextPt });
      }
    }

    function handlePointerUp() {
      setDragging(null);
      editor?.commands.focus();
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [dragging, editor, contentWidthPx, leftPx, rightPx]);

  const activeDragPt = dragging === "left" ? leftPt : dragging === "right" ? rightPt : 0;
  const activeDragPx = dragging === "left" ? leftPx : dragging === "right" ? rightPx : 0;
  const activeDragUnits = activeDragPx / unitPx;
  const activeDragX = dragging === "left" ? leftHandleX : rightHandleX;

  return (
    <div className="df-ruler-sticky">
      <div className="df-ruler-track" ref={trackRef} role="region" aria-label="Paragraph indent ruler">
        <div className="df-ruler-margin df-ruler-margin-left" style={{ width: PAGE_MARGIN_PX }} />
        <div
          className="df-ruler-margin df-ruler-margin-right"
          style={{ width: PAGE_MARGIN_PX }}
        />

        {ticks.map((tick, index) => (
          <div
            key={index}
            className={`df-ruler-tick df-ruler-tick-${tick.kind}`}
            style={{ left: tick.x }}
          >
            {tick.label !== undefined && <span className="df-ruler-num">{tick.label}</span>}
          </div>
        ))}

        {dragging && (
          <>
            <div className="df-ruler-guide" style={{ left: activeDragX }} />
            <div className="df-ruler-readout" style={{ left: activeDragX }}>
              {dragging === "left" ? "Left" : "Right"}: {activeDragUnits.toFixed(1)} ({activeDragPt}{" "}
              pt)
            </div>
          </>
        )}

        <button
          type="button"
          className={`df-ruler-handle df-ruler-handle-left ${dragging === "left" ? "is-dragging" : ""}`}
          style={{ left: leftHandleX }}
          disabled={!editor}
          title="Drag to set paragraph left indent (double-click to reset)"
          aria-label="Paragraph left indent handle"
          onPointerDown={(event) => {
            if (!editor) return;
            event.preventDefault();
            setDragging("left");
          }}
          onDoubleClick={() => {
            editor?.chain().focus().setParagraphIndent({ indentLeft: 0 }).run();
          }}
        >
          <span className="df-ruler-handle-pin" />
        </button>

        <button
          type="button"
          className={`df-ruler-handle df-ruler-handle-right ${dragging === "right" ? "is-dragging" : ""}`}
          style={{ left: rightHandleX }}
          disabled={!editor}
          title="Drag to set paragraph right indent (double-click to reset)"
          aria-label="Paragraph right indent handle"
          onPointerDown={(event) => {
            if (!editor) return;
            event.preventDefault();
            setDragging("right");
          }}
          onDoubleClick={() => {
            editor?.chain().focus().setParagraphIndent({ indentRight: 0 }).run();
          }}
        >
          <span className="df-ruler-handle-pin" />
        </button>
      </div>
    </div>
  );
}
