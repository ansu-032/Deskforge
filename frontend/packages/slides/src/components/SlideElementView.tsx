import { useEffect, useRef, type CSSProperties } from "react";
import type { SlideElement } from "../types";

interface SlideElementViewProps {
  element: SlideElement;
  editing?: boolean;
  onChangeText?: (nextText: string) => void;
  onFinishEdit?: () => void;
}

export function SlideElementView({
  element,
  editing = false,
  onChangeText,
  onFinishEdit,
}: SlideElementViewProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (editing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [editing]);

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

  const isShape = element.type === "shape";
  const borderRadius = isShape
    ? element.shapeKind === "ellipse"
      ? "50%"
      : element.shapeKind === "rounded"
        ? "16px"
        : "2px"
    : "4px";

  const surfaceStyle: CSSProperties = {
    backgroundColor: element.fill || "transparent",
    border:
      element.stroke && (element.strokeWidth ?? 0) > 0
        ? `${element.strokeWidth}px solid ${element.stroke}`
        : "none",
    borderRadius,
    fontFamily: element.fontFamily || "Inter, sans-serif",
    fontSize: `${element.fontSize}px`,
    fontWeight: element.bold ? 700 : 400,
    fontStyle: element.italic ? "italic" : "normal",
    textDecoration: element.underline ? "underline" : "none",
    color: element.color || "#111827",
    textAlign: element.align || "left",
    justifyContent: isShape ? "center" : "flex-start",
  };

  if (editing) {
    return (
      <div className="df-slide-el-surface" style={surfaceStyle}>
        <textarea
          ref={textareaRef}
          className="df-slide-inline-textarea"
          value={element.text}
          style={{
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

  const lines = (element.text || "").split("\n");
  return (
    <div className="df-slide-el-surface" style={surfaceStyle}>
      <div className="df-slide-text-lines">
        {lines.map((line, idx) => {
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
    </div>
  );
}
