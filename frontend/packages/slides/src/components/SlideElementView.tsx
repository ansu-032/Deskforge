import { useEffect, useRef, type CSSProperties } from "react";
import type { ShapeElement, SlideElement } from "../types";

interface SlideElementViewProps {
  element: SlideElement;
  editing?: boolean;
  editingTableCell?: { row: number; col: number } | null;
  onChangeText?: (nextText: string) => void;
  onFinishEdit?: () => void;
  onSelectTableCell?: (row: number, col: number) => void;
  onChangeTableCell?: (row: number, col: number, value: string) => void;
}

const POLYGON_SHAPES: Record<string, string> = {
  triangle: "50,4 96,96 4,96",
  diamond: "50,3 97,50 50,97 3,50",
  arrow: "4,30 62,30 62,10 96,50 62,90 62,70 4,70",
  star: "50,3 63,36 98,38 71,61 79,96 50,77 21,96 29,61 2,38 37,36",
};

function renderVectorShape(shape: ShapeElement) {
  const fill = shape.fill || "none";
  const stroke = shape.stroke && shape.strokeWidth > 0 ? shape.stroke : "none";
  const sw = shape.strokeWidth || 0;

  if (shape.shapeKind === "line") {
    return (
      <svg className="df-shape-svg" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
        <line
          x1="0"
          y1="10"
          x2="100"
          y2="10"
          stroke={shape.stroke || "#334155"}
          strokeWidth={Math.max(2, sw * 2)}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }

  const points = POLYGON_SHAPES[shape.shapeKind];
  if (!points) return null;

  return (
    <svg className="df-shape-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon
        points={points}
        fill={fill}
        stroke={stroke}
        strokeWidth={sw * 1.6}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SlideElementView({
  element,
  editing = false,
  editingTableCell = null,
  onChangeText,
  onFinishEdit,
  onSelectTableCell,
  onChangeTableCell,
}: SlideElementViewProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const cellInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [editing]);

  useEffect(() => {
    if (editingTableCell && cellInputRef.current) {
      cellInputRef.current.focus();
      cellInputRef.current.select();
    }
  }, [editingTableCell]);

  if (element.type === "image") {
    return (
      <img
        src={element.src}
        alt={element.alt || "Slide image"}
        draggable={false}
        className="df-slide-img"
      />
    );
  }

  if (element.type === "table") {
    return (
      <div
        className="df-slide-table-wrap"
        style={{
          borderColor: element.stroke || "#cbd5e1",
          color: element.color || "#111827",
          fontSize: `${element.fontSize || 13}px`,
        }}
      >
        <table className="df-slide-table">
          <tbody>
            {element.rows.map((row, rIdx) => {
              const isHeader = element.headerRow && rIdx === 0;
              return (
                <tr
                  key={rIdx}
                  style={{
                    backgroundColor: isHeader ? element.headerFill : element.fill,
                    fontWeight: isHeader ? 700 : 400,
                  }}
                >
                  {row.map((cell, cIdx) => {
                    const isCellEditing =
                      editingTableCell?.row === rIdx && editingTableCell?.col === cIdx;
                    return (
                      <td
                        key={cIdx}
                        style={{ borderColor: element.stroke || "#cbd5e1" }}
                        onDoubleClick={(e) => {
                          if (!onSelectTableCell) return;
                          e.stopPropagation();
                          onSelectTableCell(rIdx, cIdx);
                        }}
                      >
                        {isCellEditing ? (
                          <input
                            ref={cellInputRef}
                            type="text"
                            className="df-table-cell-input"
                            value={cell}
                            onMouseDown={(e) => e.stopPropagation()}
                            onChange={(e) => onChangeTableCell?.(rIdx, cIdx, e.target.value)}
                            onBlur={() => onFinishEdit?.()}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === "Escape") {
                                e.preventDefault();
                                e.stopPropagation();
                                onFinishEdit?.();
                              }
                            }}
                          />
                        ) : (
                          cell || "\u00A0"
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  const isShape = element.type === "shape";
  const isVectorShape =
    isShape &&
    (element.shapeKind === "triangle" ||
      element.shapeKind === "diamond" ||
      element.shapeKind === "arrow" ||
      element.shapeKind === "star" ||
      element.shapeKind === "line");

  const borderRadius = isShape
    ? element.shapeKind === "ellipse"
      ? "50%"
      : element.shapeKind === "rounded"
        ? "16px"
        : "2px"
    : "4px";

  const valign = element.valign ?? (isShape ? "middle" : "top");
  const justifyContent =
    valign === "middle" ? "center" : valign === "bottom" ? "flex-end" : "flex-start";

  const pad = element.padding;
  const paddingCss = pad
    ? `${pad.t}px ${pad.r}px ${pad.b}px ${pad.l}px`
    : "4px 7px";

  const surfaceStyle: CSSProperties = {
    background: isVectorShape
      ? "transparent"
      : element.fillGradient || element.fill || "transparent",
    border:
      !isVectorShape && element.stroke && (element.strokeWidth ?? 0) > 0
        ? `${element.strokeWidth}px solid ${element.stroke}`
        : "none",
    borderRadius,
    padding: paddingCss,
    fontFamily: element.fontFamily || "Inter, sans-serif",
    fontSize: `${element.fontSize}px`,
    fontWeight: element.bold ? 700 : 400,
    fontStyle: element.italic ? "italic" : "normal",
    textDecoration: element.underline ? "underline" : "none",
    color: element.color || "#111827",
    textAlign: element.align || "left",
    justifyContent,
    position: "relative",
  };

  if (editing) {
    return (
      <div className="df-slide-el-surface" style={surfaceStyle}>
        {isVectorShape && renderVectorShape(element)}
        <textarea
          ref={textareaRef}
          className="df-slide-inline-textarea"
          value={element.text}
          style={{
            position: "relative",
            zIndex: 1,
            fontFamily: "inherit",
            fontSize: "inherit",
            fontWeight: "inherit",
            fontStyle: "inherit",
            textDecoration: "inherit",
            color: "inherit",
            textAlign: element.align || "left",
          }}
          onMouseDown={(e) => e.stopPropagation()}
          onChange={(e) => onChangeText?.(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              onFinishEdit?.();
            }
          }}
          onBlur={() => onFinishEdit?.()}
        />
      </div>
    );
  }

  const richParas = element.richParagraphs;
  const lines = (element.text || "").split("\n");
  return (
    <div className="df-slide-el-surface" style={surfaceStyle}>
      {isVectorShape && renderVectorShape(element)}
      {(element.text || !isVectorShape) && (
        <div className="df-slide-text-lines" style={{ position: "relative", zIndex: 1 }}>
          {richParas && richParas.length > 0
            ? richParas.map((para, pIdx) => {
                const paraList = para.listStyle ?? element.listStyle;
                const nonEmpty = para.runs.some((r) => Boolean(r.text));
                const prefix =
                  paraList === "bullet" && nonEmpty
                    ? "• "
                    : paraList === "number" && nonEmpty
                      ? `${pIdx + 1}. `
                      : "";
                return (
                  <div
                    key={pIdx}
                    className="df-slide-text-line"
                    style={{ textAlign: para.align ?? element.align }}
                  >
                    {prefix}
                    {nonEmpty
                      ? para.runs.map((run, rIdx) => (
                          <span
                            key={rIdx}
                            style={{
                              fontFamily: run.fontFamily || undefined,
                              fontSize: run.fontSize ? `${run.fontSize}px` : undefined,
                              fontWeight: run.bold === undefined ? undefined : run.bold ? 700 : 400,
                              fontStyle: run.italic === undefined ? undefined : run.italic ? "italic" : "normal",
                              textDecoration:
                                run.underline === undefined ? undefined : run.underline ? "underline" : "none",
                              color: run.color || undefined,
                            }}
                          >
                            {run.text}
                          </span>
                        ))
                      : "\u00A0"}
                  </div>
                );
              })
            : lines.map((line, idx) => {
                const prefix =
                  element.listStyle === "bullet" && line
                    ? "• "
                    : element.listStyle === "number" && line
                      ? `${idx + 1}. `
                      : "";
                return (
                  <div key={idx} className="df-slide-text-line">
                    {prefix}
                    {line || "\u00A0"}
                  </div>
                );
              })}
        </div>
      )}
    </div>
  );
}
