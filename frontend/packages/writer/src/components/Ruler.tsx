import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";

interface RulerProps {
  editor: Editor | null;
  pageWidthPx: number;
  marginLeftPx: number;
  marginRightPx: number;
  pageZoom: number;
}

const PX_PER_INCH = 96;
const PT_PER_INCH = 72;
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

export function Ruler({
  editor,
  pageWidthPx: configuredWidthPx,
  marginLeftPx,
  marginRightPx,
  pageZoom,
}: RulerProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [measuredWidthPx, setMeasuredWidthPx] = useState<number>(configuredWidthPx * pageZoom);
  const [dragging, setDragging] = useState<DragSide | null>(null);
  const [indent, setIndent] = useState<{ leftPt: number; rightPt: number }>({
    leftPt: 0,
    rightPt: 0,
  });

  const syncIndent = useCallback(() => {
    setIndent(readIndentPt(editor));
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    syncIndent();
    editor.on("selectionUpdate", syncIndent);
    editor.on("transaction", syncIndent);
    return () => {
      editor.off("selectionUpdate", syncIndent);
      editor.off("transaction", syncIndent);
    };
  }, [editor, syncIndent]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.contentRect.width > 0) {
        setMeasuredWidthPx(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scaledWidthPx = configuredWidthPx * pageZoom;
  const effectiveWidthPx = Math.min(scaledWidthPx, measuredWidthPx || scaledWidthPx);
  const scaledMarginL = marginLeftPx * pageZoom;
  const scaledMarginR = marginRightPx * pageZoom;
  const pxPerPt = (PX_PER_INCH / PT_PER_INCH) * pageZoom;
  const ptPerPx = 1 / pxPerPt;

  const contentWidthPx = Math.max(120, effectiveWidthPx - scaledMarginL - scaledMarginR);
  const { leftPt, rightPt } = indent;

  const rawLeftPx = leftPt * pxPerPt;
  const rawRightPx = rightPt * pxPerPt;
  const maxTotalPx = Math.max(0, contentWidthPx - MIN_CONTENT_GAP_PX * pageZoom);

  const leftPx = Math.min(rawLeftPx, Math.max(0, maxTotalPx - rawRightPx));
  const rightPx = Math.min(rawRightPx, Math.max(0, maxTotalPx - leftPx));

  const leftHandleX = scaledMarginL + leftPx;
  const rightHandleX = scaledMarginL + contentWidthPx - rightPx;

  const unitPx = contentWidthPx / RULER_MAX_UNITS;

  const ticks = useMemo(() => {
    const result: Array<{ x: number; kind: "major" | "half" | "quarter"; label?: string }> = [];
    const totalSteps = RULER_MAX_UNITS * SUBDIVISIONS_PER_UNIT;
    const stepPx = contentWidthPx / totalSteps;

    for (let i = 0; i <= totalSteps; i += 1) {
      const x = scaledMarginL + i * stepPx;
      if (i % SUBDIVISIONS_PER_UNIT === 0) {
        result.push({ x, kind: "major", label: String(i / SUBDIVISIONS_PER_UNIT) });
      } else if (i % 2 === 0) {
        result.push({ x, kind: "half" });
      } else {
        result.push({ x, kind: "quarter" });
      }
    }
    return result;
  }, [contentWidthPx, scaledMarginL]);

  function startDrag(side: DragSide, event: React.MouseEvent<HTMLDivElement>) {
    if (!editor || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const startLeftPx = leftPx;
    const startRightPx = rightPx;
    setDragging(side);

    function onMouseMove(moveEvent: MouseEvent) {
      const el = trackRef.current;
      if (!el || !editor) return;

      const rect = el.getBoundingClientRect();
      const pointerX = moveEvent.clientX - rect.left;
      const fine = moveEvent.shiftKey;

      if (side === "left") {
        const maxLeftPx = Math.max(0, contentWidthPx - startRightPx - MIN_CONTENT_GAP_PX * pageZoom);
        const clampedPx = Math.min(maxLeftPx, Math.max(0, pointerX - scaledMarginL));
        const nextPt = Math.max(0, snapPt(clampedPx * ptPerPx, fine));
        editor.commands.setParagraphIndent({ indentLeft: nextPt });
      } else {
        const rightMarginX = scaledMarginL + contentWidthPx;
        const maxRightPx = Math.max(0, contentWidthPx - startLeftPx - MIN_CONTENT_GAP_PX * pageZoom);
        const clampedPx = Math.min(maxRightPx, Math.max(0, rightMarginX - pointerX));
        const nextPt = Math.max(0, snapPt(clampedPx * ptPerPx, fine));
        editor.commands.setParagraphIndent({ indentRight: nextPt });
      }
    }

    function onMouseUp() {
      setDragging(null);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      editor?.commands.focus();
    }

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }

  const activeDragPt = dragging === "left" ? leftPt : dragging === "right" ? rightPt : 0;
  const activeDragPx = dragging === "left" ? leftPx : dragging === "right" ? rightPx : 0;
  const activeDragUnits = activeDragPx / unitPx;
  const activeDragX = dragging === "left" ? leftHandleX : rightHandleX;

  return (
    <div className="df-ruler-sticky">
      <div
        className="df-ruler-track"
        ref={trackRef}
        style={{ width: `min(${Math.round(scaledWidthPx)}px, 100%)` }}
        role="region"
        aria-label="Paragraph indent ruler"
      >
        <div className="df-ruler-margin df-ruler-margin-left" style={{ width: scaledMarginL }} />
        <div className="df-ruler-margin df-ruler-margin-right" style={{ width: scaledMarginR }} />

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

        <div
          role="slider"
          tabIndex={editor ? 0 : -1}
          aria-label="Paragraph left indent handle"
          aria-valuemin={0}
          aria-valuemax={Math.round(maxTotalPx * ptPerPx)}
          aria-valuenow={Math.round(leftPt)}
          className={`df-ruler-handle df-ruler-handle-left ${dragging === "left" ? "is-dragging" : ""} ${!editor ? "is-disabled" : ""}`}
          style={{ left: leftHandleX }}
          title="Drag to set paragraph left indent (double-click to reset)"
          onMouseDown={(event) => startDrag("left", event)}
          onDoubleClick={() => {
            editor?.chain().focus().setParagraphIndent({ indentLeft: 0 }).run();
          }}
        >
          <span className="df-ruler-handle-pin" />
        </div>

        <div
          role="slider"
          tabIndex={editor ? 0 : -1}
          aria-label="Paragraph right indent handle"
          aria-valuemin={0}
          aria-valuemax={Math.round(maxTotalPx * ptPerPx)}
          aria-valuenow={Math.round(rightPt)}
          className={`df-ruler-handle df-ruler-handle-right ${dragging === "right" ? "is-dragging" : ""} ${!editor ? "is-disabled" : ""}`}
          style={{ left: rightHandleX }}
          title="Drag to set paragraph right indent (double-click to reset)"
          onMouseDown={(event) => startDrag("right", event)}
          onDoubleClick={() => {
            editor?.chain().focus().setParagraphIndent({ indentRight: 0 }).run();
          }}
        >
          <span className="df-ruler-handle-pin" />
        </div>
      </div>
    </div>
  );
}
