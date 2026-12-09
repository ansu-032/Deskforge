"""Read and write PowerPoint (.pptx) presentations using python-pptx."""

from __future__ import annotations

import base64
import io
import logging
import os
import re
import tempfile
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

CANVAS_WIDTH = 960
CANVAS_HEIGHT = 540
SLIDE_WIDTH_IN = 13.333333
SLIDE_HEIGHT_IN = 7.5
MAX_PPTX_BYTES = 100 * 1024 * 1024

_DATA_URL_RE = re.compile(r"^data:([^;]+);base64,(.+)$", re.DOTALL)
_HEX_COLOR_RE = re.compile(r"^#?([0-9a-fA-F]{6})$")


def _require_pptx() -> tuple[Any, Any, Any, Any, Any, Any]:
    try:
        from pptx import Presentation
        from pptx.dml.color import RGBColor
        from pptx.enum.shapes import MSO_SHAPE
        from pptx.enum.text import PP_ALIGN
        from pptx.util import Inches, Pt
    except ImportError as exc:
        raise RuntimeError(
            "python-pptx is required to read or save .pptx presentations."
        ) from exc
    return Presentation, RGBColor, MSO_SHAPE, PP_ALIGN, Inches, Pt


def _px_to_in_x(px: float) -> float:
    return max(0.0, (float(px) / CANVAS_WIDTH) * SLIDE_WIDTH_IN)


def _px_to_in_y(px: float) -> float:
    return max(0.0, (float(px) / CANVAS_HEIGHT) * SLIDE_HEIGHT_IN)


def _parse_hex_rgb(raw: str | None) -> tuple[int, int, int] | None:
    if not raw or not isinstance(raw, str):
        return None
    m = _HEX_COLOR_RE.match(raw.strip())
    if not m:
        return None
    val = m.group(1)
    return int(val[0:2], 16), int(val[2:4], 16), int(val[4:6], 16)


def _safe_rgb_hex(color_obj: Any) -> str | None:
    try:
        rgb = color_obj.rgb
        if rgb is not None:
            return f"#{rgb}".lower()
    except Exception:
        pass
    return None


def make_blank_slide(slide_id: str = "slide_1", background: str = "#ffffff") -> dict[str, Any]:
    """Create an empty canonical 16:9 slide."""
    return {
        "id": slide_id,
        "background": background,
        "notes": "",
        "elements": [
            {
                "id": f"{slide_id}_title",
                "type": "text",
                "x": 72,
                "y": 150,
                "w": 816,
                "h": 88,
                "text": "Click to add title",
                "fontFamily": "Inter",
                "fontSize": 36,
                "bold": True,
                "italic": False,
                "underline": False,
                "color": "#111827",
                "align": "center",
                "listStyle": "none",
            },
            {
                "id": f"{slide_id}_sub",
                "type": "text",
                "x": 120,
                "y": 258,
                "w": 720,
                "h": 64,
                "text": "Click to add subtitle",
                "fontFamily": "Inter",
                "fontSize": 18,
                "bold": False,
                "italic": False,
                "underline": False,
                "color": "#4b5563",
                "align": "center",
                "listStyle": "none",
            },
        ],
    }


def empty_deck() -> dict[str, Any]:
    """Return a clean initial single-slide presentation deck."""
    return {
        "width": CANVAS_WIDTH,
        "height": CANVAS_HEIGHT,
        "activeSlideIndex": 0,
        "slides": [make_blank_slide("slide_1")],
    }


def read_pptx(file_path: Path | str) -> dict[str, Any]:
    """Parse a local .pptx presentation into Deskforge Slides JSON."""
    path = Path(file_path).expanduser().resolve()
    if not path.is_file():
        raise FileNotFoundError(f"Presentation not found: {path}")
    size_bytes = path.stat().st_size
    if size_bytes > MAX_PPTX_BYTES:
        raise ValueError(
            f"Presentation exceeds the {MAX_PPTX_BYTES // (1024 * 1024)} MB safety limit."
        )

    Presentation, _, MSO_SHAPE, PP_ALIGN, _, _ = _require_pptx()
    prs = Presentation(str(path))
    slide_w_in = (prs.slide_width or 12192000) / 914400.0
    slide_h_in = (prs.slide_height or 6858000) / 914400.0

    def _to_canvas_x(emu: int | None) -> float:
        if not emu:
            return 0.0
        return round(((emu / 914400.0) / slide_w_in) * CANVAS_WIDTH, 1)

    def _to_canvas_y(emu: int | None) -> float:
        if not emu:
            return 0.0
        return round(((emu / 914400.0) / slide_h_in) * CANVAS_HEIGHT, 1)

    slides_out: list[dict[str, Any]] = []
    for s_idx, slide in enumerate(prs.slides, start=1):
        slide_id = f"slide_{s_idx}"
        bg_hex = "#ffffff"
        try:
            fill = slide.background.fill
            if fill.type == 1:
                parsed = _safe_rgb_hex(fill.fore_color)
                if parsed:
                    bg_hex = parsed
        except Exception:
            pass

        notes_text = ""
        try:
            if slide.has_notes_slide and slide.notes_slide.notes_text_frame is not None:
                notes_text = slide.notes_slide.notes_text_frame.text or ""
        except Exception:
            notes_text = ""

        elements: list[dict[str, Any]] = []
        for e_idx, shape in enumerate(slide.shapes, start=1):
            el_id = f"{slide_id}_el_{e_idx}"
            x = _to_canvas_x(getattr(shape, "left", 0))
            y = _to_canvas_y(getattr(shape, "top", 0))
            w = max(24.0, _to_canvas_x(getattr(shape, "width", 914400)))
            h = max(20.0, _to_canvas_y(getattr(shape, "height", 457200)))

            # Pictures (check shape_type before accessing .image, which raises ValueError when unembedded)
            if getattr(shape, "shape_type", None) == 13:
                try:
                    img = shape.image
                    mime = img.content_type or "image/png"
                    b64 = base64.b64encode(img.blob).decode("ascii")
                    elements.append({
                        "id": el_id,
                        "type": "image",
                        "x": x,
                        "y": y,
                        "w": w,
                        "h": h,
                        "src": f"data:{mime};base64,{b64}",
                        "alt": img.filename or f"image-{e_idx}",
                    })
                except Exception:
                    logger.debug("Skipping unreadable slide image", exc_info=True)
                continue

            # Text properties shared by textboxes & auto-shapes
            text_str = ""
            font_family = "Inter"
            font_size = 18
            bold = False
            italic = False
            underline = False
            color_hex = "#111827"
            align = "left"
            list_style = "none"

            if getattr(shape, "has_text_frame", False):
                tf = shape.text_frame
                lines: list[str] = []
                for p_i, para in enumerate(tf.paragraphs):
                    line_text = para.text or ""
                    if p_i == 0:
                        if para.alignment == PP_ALIGN.CENTER:
                            align = "center"
                        elif para.alignment == PP_ALIGN.RIGHT:
                            align = "right"
                        if line_text.startswith("• "):
                            list_style = "bullet"
                        for run in para.runs:
                            if run.font.name:
                                font_family = run.font.name
                            if run.font.size is not None:
                                font_size = max(8, min(96, round(run.font.size.pt)))
                            if run.font.bold is not None:
                                bold = bool(run.font.bold)
                            if run.font.italic is not None:
                                italic = bool(run.font.italic)
                            if run.font.underline is not None:
                                underline = bool(run.font.underline)
                            run_color = _safe_rgb_hex(run.font.color)
                            if run_color:
                                color_hex = run_color
                            break
                    if list_style == "bullet" and line_text.startswith("• "):
                        line_text = line_text[2:]
                    lines.append(line_text)
                text_str = "\n".join(lines)

            fill_hex = ""
            stroke_hex = ""
            stroke_w = 0
            try:
                if hasattr(shape, "fill") and shape.fill.type == 1:
                    parsed_fill = _safe_rgb_hex(shape.fill.fore_color)
                    if parsed_fill:
                        fill_hex = parsed_fill
            except Exception:
                pass
            try:
                if hasattr(shape, "line") and getattr(shape.line.fill, "type", None) == 1:
                    parsed_stroke = _safe_rgb_hex(shape.line.color)
                    if parsed_stroke:
                        stroke_hex = parsed_stroke
                        stroke_w = max(1, round((shape.line.width or 12700) / 12700))
            except Exception:
                pass

            auto_type = None
            if getattr(shape, "shape_type", None) == 1:
                try:
                    auto_type = getattr(shape, "auto_shape_type", None)
                except Exception:
                    auto_type = None

            if auto_type is not None and (fill_hex or stroke_hex or not text_str.strip()):
                shape_kind = "rect"
                if auto_type == MSO_SHAPE.OVAL:
                    shape_kind = "ellipse"
                elif auto_type == MSO_SHAPE.ROUNDED_RECTANGLE:
                    shape_kind = "rounded"
                elements.append({
                    "id": el_id,
                    "type": "shape",
                    "shapeKind": shape_kind,
                    "x": x,
                    "y": y,
                    "w": w,
                    "h": h,
                    "text": text_str,
                    "fontFamily": font_family,
                    "fontSize": font_size,
                    "bold": bold,
                    "italic": italic,
                    "underline": underline,
                    "color": color_hex,
                    "align": align if align != "left" or text_str else "center",
                    "listStyle": "none",
                    "fill": fill_hex,
                    "stroke": stroke_hex,
                    "strokeWidth": stroke_w,
                })
            elif getattr(shape, "has_text_frame", False):
                elements.append({
                    "id": el_id,
                    "type": "text",
                    "x": x,
                    "y": y,
                    "w": w,
                    "h": h,
                    "text": text_str,
                    "fontFamily": font_family,
                    "fontSize": font_size,
                    "bold": bold,
                    "italic": italic,
                    "underline": underline,
                    "color": color_hex,
                    "align": align,
                    "listStyle": list_style,
                    "fill": fill_hex,
                    "stroke": stroke_hex,
                    "strokeWidth": stroke_w,
                })

        slides_out.append({
            "id": slide_id,
            "background": bg_hex,
            "notes": notes_text,
            "elements": elements,
        })

    if not slides_out:
        return empty_deck()

    return {
        "width": CANVAS_WIDTH,
        "height": CANVAS_HEIGHT,
        "activeSlideIndex": 0,
        "slides": slides_out,
    }


def write_pptx(deck_json: dict[str, Any], target_path: Path | str) -> Path:
    """Write canonical Deskforge Slides JSON atomically to a .pptx file."""
    Presentation, RGBColor, MSO_SHAPE, PP_ALIGN, Inches, Pt = _require_pptx()
    target = Path(target_path).expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)

    prs = Presentation()
    prs.slide_width = Inches(SLIDE_WIDTH_IN)
    prs.slide_height = Inches(SLIDE_HEIGHT_IN)
    blank_layout = prs.slide_layouts[6]

    align_map = {
        "left": PP_ALIGN.LEFT,
        "center": PP_ALIGN.CENTER,
        "right": PP_ALIGN.RIGHT,
    }
    shape_map = {
        "rect": MSO_SHAPE.RECTANGLE,
        "rounded": MSO_SHAPE.ROUNDED_RECTANGLE,
        "ellipse": MSO_SHAPE.OVAL,
    }

    slides = deck_json.get("slides") or [make_blank_slide("slide_1")]
    for slide_data in slides:
        slide = prs.slides.add_slide(blank_layout)

        bg_rgb = _parse_hex_rgb(slide_data.get("background"))
        if bg_rgb is not None:
            fill = slide.background.fill
            fill.solid()
            fill.fore_color.rgb = RGBColor(*bg_rgb)

        for el in slide_data.get("elements") or []:
            el_type = el.get("type", "text")
            left = Inches(_px_to_in_x(el.get("x", 0)))
            top = Inches(_px_to_in_y(el.get("y", 0)))
            width = Inches(max(0.25, _px_to_in_x(el.get("w", 200))))
            height = Inches(max(0.2, _px_to_in_y(el.get("h", 60))))

            if el_type == "image":
                src = str(el.get("src") or "")
                m = _DATA_URL_RE.match(src)
                if m:
                    try:
                        img_bytes = base64.b64decode(m.group(2))
                        slide.shapes.add_picture(io.BytesIO(img_bytes), left, top, width=width, height=height)
                    except Exception:
                        logger.warning("Skipping invalid image payload during PPTX export", exc_info=True)
                continue

            if el_type == "shape":
                mso_kind = shape_map.get(str(el.get("shapeKind") or "rect"), MSO_SHAPE.RECTANGLE)
                shp = slide.shapes.add_shape(mso_kind, left, top, width, height)
            else:
                shp = slide.shapes.add_textbox(left, top, width, height)

            fill_rgb = _parse_hex_rgb(el.get("fill"))
            if fill_rgb is not None:
                shp.fill.solid()
                shp.fill.fore_color.rgb = RGBColor(*fill_rgb)
            else:
                shp.fill.background()

            stroke_rgb = _parse_hex_rgb(el.get("stroke"))
            stroke_w = int(el.get("strokeWidth") or 0)
            if stroke_rgb is not None and stroke_w > 0:
                shp.line.color.rgb = RGBColor(*stroke_rgb)
                shp.line.width = Pt(stroke_w)
            else:
                shp.line.fill.background()

            raw_text = str(el.get("text") or "")
            if getattr(shp, "has_text_frame", False) and (el_type == "text" or raw_text):
                tf = shp.text_frame
                tf.word_wrap = True
                tf.clear()
                lines = raw_text.split("\n") if raw_text else [""]
                list_style = str(el.get("listStyle") or "none")
                font_name = str(el.get("fontFamily") or "Inter")
                font_size = max(8, min(96, int(el.get("fontSize") or 18)))
                is_bold = bool(el.get("bold", False))
                is_italic = bool(el.get("italic", False))
                is_under = bool(el.get("underline", False))
                txt_rgb = _parse_hex_rgb(el.get("color")) or (17, 24, 39)
                pp_align = align_map.get(str(el.get("align") or "left"), PP_ALIGN.LEFT)

                for idx, line in enumerate(lines):
                    para = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
                    para.alignment = pp_align
                    if list_style == "bullet" and line and not line.startswith("• "):
                        rendered = f"• {line}"
                    elif list_style == "number" and line and not re.match(r"^\d+\.\s", line):
                        rendered = f"{idx + 1}. {line}"
                    else:
                        rendered = line
                    run = para.add_run()
                    run.text = rendered
                    run.font.name = font_name
                    run.font.size = Pt(font_size)
                    run.font.bold = is_bold
                    run.font.italic = is_italic
                    run.font.underline = is_under
                    run.font.color.rgb = RGBColor(*txt_rgb)

        notes = str(slide_data.get("notes") or "")
        if notes.strip():
            notes_slide = slide.notes_slide
            if notes_slide.notes_text_frame is not None:
                notes_slide.notes_text_frame.text = notes

    fd, tmp_str = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
    os.close(fd)
    tmp_path = Path(tmp_str)
    try:
        prs.save(str(tmp_path))
        with tmp_path.open("rb") as handle:
            os.fsync(handle.fileno())
        os.replace(tmp_path, target)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise

    return target
