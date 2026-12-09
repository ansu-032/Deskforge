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
from xml.etree import ElementTree as ET

logger = logging.getLogger(__name__)

CANVAS_WIDTH = 960
CANVAS_HEIGHT = 540
SLIDE_WIDTH_IN = 13.333333
SLIDE_HEIGHT_IN = 7.5
MAX_PPTX_BYTES = 100 * 1024 * 1024

_DATA_URL_RE = re.compile(r"^data:([^;]+);base64,(.+)$", re.DOTALL)
_HEX_COLOR_RE = re.compile(r"^#?([0-9a-fA-F]{6})$")
_A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"


def _require_pptx() -> dict[str, Any]:
    try:
        from pptx import Presentation
        from pptx.dml.color import RGBColor
        from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
        from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
        from pptx.util import Inches, Pt
    except ImportError as exc:
        raise RuntimeError(
            "python-pptx is required to read or save .pptx presentations."
        ) from exc
    return {
        "Presentation": Presentation,
        "RGBColor": RGBColor,
        "MSO_SHAPE": MSO_SHAPE,
        "MSO_CONNECTOR": MSO_CONNECTOR,
        "MSO_ANCHOR": MSO_ANCHOR,
        "PP_ALIGN": PP_ALIGN,
        "Inches": Inches,
        "Pt": Pt,
    }


def _parse_hex_rgb(raw: str | None) -> tuple[int, int, int] | None:
    if not raw or not isinstance(raw, str):
        return None
    m = _HEX_COLOR_RE.match(raw.strip())
    if not m:
        return None
    val = m.group(1)
    return int(val[0:2], 16), int(val[2:4], 16), int(val[4:6], 16)


def _extract_theme_colors(prs: Any) -> dict[str, str]:
    """Extract OOXML theme palette colors (dk1, lt1, accent1..6, etc.) as #rrggbb."""
    colors: dict[str, str] = {
        "dk1": "#000000",
        "lt1": "#ffffff",
        "dk2": "#1f2937",
        "lt2": "#f3f4f6",
        "accent1": "#1d5bd6",
        "accent2": "#ea580c",
        "accent3": "#16a34a",
        "accent4": "#9333ea",
        "accent5": "#0891b2",
        "accent6": "#d97706",
    }
    try:
        master = prs.slide_masters[0]
        for rel in master.part.rels.values():
            if "theme" in rel.reltype:
                root = ET.fromstring(rel.target_part.blob)
                clr_scheme = root.find(f".//{{{_A_NS}}}clrScheme")
                if clr_scheme is None:
                    break
                for child in clr_scheme:
                    tag = child.tag.split("}")[-1]
                    srgb = child.find(f"{{{_A_NS}}}srgbClr")
                    if srgb is not None and srgb.get("val"):
                        colors[tag] = f"#{srgb.get('val')}".lower()
                        continue
                    sys_clr = child.find(f"{{{_A_NS}}}sysClr")
                    if sys_clr is not None and sys_clr.get("lastClr"):
                        colors[tag] = f"#{sys_clr.get('lastClr')}".lower()
                break
    except Exception:
        logger.debug("Could not inspect theme color scheme", exc_info=True)

    colors.setdefault("tx1", colors["dk1"])
    colors.setdefault("bg1", colors["lt1"])
    colors.setdefault("tx2", colors["dk2"])
    colors.setdefault("bg2", colors["lt2"])
    return colors


def _safe_color_hex(color_obj: Any, theme_colors: dict[str, str] | None = None) -> str | None:
    try:
        rgb = color_obj.rgb
        if rgb is not None:
            return f"#{rgb}".lower()
    except Exception:
        pass
    try:
        elm = getattr(color_obj, "_color", None)
        if elm is not None and theme_colors:
            scheme = elm.find(f"{{{_A_NS}}}schemeClr")
            if scheme is not None and scheme.get("val") in theme_colors:
                return theme_colors[scheme.get("val", "")]
    except Exception:
        pass
    return None


def _extract_fill(fill_obj: Any, theme_colors: dict[str, str]) -> tuple[str, str]:
    """Return (solid_hex, css_gradient) from a python-pptx FillFormat."""
    try:
        ftype = fill_obj.type
    except Exception:
        return "", ""
    if ftype == 1:  # SOLID
        parsed = _safe_color_hex(fill_obj.fore_color, theme_colors)
        return (parsed or ""), ""
    if ftype == 3:  # GRADIENT
        try:
            stops_out: list[str] = []
            for st in fill_obj.gradient_stops:
                c = _safe_color_hex(st.color, theme_colors)
                if c:
                    pct = round(float(st.position) * 100)
                    stops_out.append(f"{c} {pct}%")
            if len(stops_out) >= 2:
                angle = 135.0
                try:
                    if fill_obj.gradient_angle is not None:
                        # OOXML clockwise-from-right -> CSS clockwise-from-top (+90deg)
                        angle = round((float(fill_obj.gradient_angle) + 90.0) % 360.0, 1)
                except Exception:
                    pass
                grad = f"linear-gradient({angle}deg, {', '.join(stops_out)})"
                first_hex = stops_out[0].split()[0]
                return first_hex, grad
        except Exception:
            logger.debug("Could not parse gradient fill", exc_info=True)
    return "", ""


def _detect_xml_bullet(para: Any, raw_line: str) -> tuple[str, str]:
    """Detect OOXML <a:buChar>/<a:buAutoNum> bullets or literal prefixes."""
    try:
        p_pr = para._p.find(f"{{{_A_NS}}}pPr")
        if p_pr is not None:
            if p_pr.find(f"{{{_A_NS}}}buNone") is not None:
                return "none", raw_line
            if p_pr.find(f"{{{_A_NS}}}buAutoNum") is not None:
                return "number", raw_line
            if p_pr.find(f"{{{_A_NS}}}buChar") is not None:
                return "bullet", raw_line
    except Exception:
        pass
    if raw_line.startswith("• "):
        return "bullet", raw_line[2:]
    m_num = re.match(r"^\d+\.\s+(.*)$", raw_line)
    if m_num:
        return "number", m_num.group(1)
    return "none", raw_line


def make_blank_slide(slide_id: str = "slide_1", background: str = "#ffffff") -> dict[str, Any]:
    """Create an empty canonical 16:9 slide."""
    return {
        "id": slide_id,
        "background": background,
        "notes": "",
        "transition": "none",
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
                "valign": "middle",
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
                "valign": "top",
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
        "footer": {"showSlideNumber": False, "text": "", "color": "#64748b"},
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

    deps = _require_pptx()
    Presentation = deps["Presentation"]
    MSO_SHAPE = deps["MSO_SHAPE"]
    MSO_ANCHOR = deps["MSO_ANCHOR"]
    PP_ALIGN = deps["PP_ALIGN"]

    prs = Presentation(str(path))
    theme_colors = _extract_theme_colors(prs)
    slide_w_in = (prs.slide_width or 12192000) / 914400.0
    slide_h_in = (prs.slide_height or 6858000) / 914400.0
    canvas_h = CANVAS_HEIGHT
    canvas_w = max(540, min(1280, round(canvas_h * (slide_w_in / max(0.1, slide_h_in)))))
    font_scale = canvas_w / (slide_w_in * 72.0)

    def _to_canvas_x(emu: float | int | None) -> float:
        if not emu:
            return 0.0
        return round(((float(emu) / 914400.0) / slide_w_in) * canvas_w, 1)

    def _to_canvas_y(emu: float | int | None) -> float:
        if not emu:
            return 0.0
        return round(((float(emu) / 914400.0) / slide_h_in) * canvas_h, 1)

    def _convert_shape(
        shape: Any,
        el_id: str,
        off_x_emu: float = 0.0,
        off_y_emu: float = 0.0,
        sx: float = 1.0,
        sy: float = 1.0,
    ) -> list[dict[str, Any]]:
        st = getattr(shape, "shape_type", None)
        left_emu = off_x_emu + float(getattr(shape, "left", 0) or 0) * sx
        top_emu = off_y_emu + float(getattr(shape, "top", 0) or 0) * sy
        w_emu = float(getattr(shape, "width", 914400) or 0) * sx
        h_emu = float(getattr(shape, "height", 457200) or 0) * sy

        # GroupShape: map child coordinates from chOff/chExt into slide EMU space
        if st == 6 and hasattr(shape, "shapes"):
            nested: list[dict[str, Any]] = []
            c_sx, c_sy = sx, sy
            c_ox, c_oy = off_x_emu, off_y_emu
            try:
                xfrm = shape._element.find(f".//{{{_A_NS}}}xfrm")
                if xfrm is not None:
                    ch_off = xfrm.find(f"{{{_A_NS}}}chOff")
                    ch_ext = xfrm.find(f"{{{_A_NS}}}chExt")
                    if ch_off is not None and ch_ext is not None:
                        cx0 = float(ch_off.get("x") or 0)
                        cy0 = float(ch_off.get("y") or 0)
                        cw0 = max(1.0, float(ch_ext.get("cx") or w_emu or 1))
                        ch0 = max(1.0, float(ch_ext.get("cy") or h_emu or 1))
                        c_sx = w_emu / cw0
                        c_sy = h_emu / ch0
                        c_ox = left_emu - cx0 * c_sx
                        c_oy = top_emu - cy0 * c_sy
            except Exception:
                pass
            for c_idx, child in enumerate(shape.shapes, start=1):
                nested.extend(_convert_shape(child, f"{el_id}_{c_idx}", c_ox, c_oy, c_sx, c_sy))
            return nested

        x = _to_canvas_x(left_emu)
        y = _to_canvas_y(top_emu)
        w = max(12.0 if st == 9 else 24.0, _to_canvas_x(w_emu))
        h = max(4.0 if st == 9 else 20.0, _to_canvas_y(h_emu))
        rotation = 0.0
        try:
            rotation = round(float(getattr(shape, "rotation", 0.0) or 0.0), 1)
        except Exception:
            rotation = 0.0

        # Pictures
        if st == 13:
            try:
                img = shape.image
                mime = img.content_type or "image/png"
                b64 = base64.b64encode(img.blob).decode("ascii")
                return [{
                    "id": el_id,
                    "type": "image",
                    "x": x,
                    "y": y,
                    "w": w,
                    "h": h,
                    "rotation": rotation,
                    "src": f"data:{mime};base64,{b64}",
                    "alt": img.filename or el_id,
                }]
            except Exception:
                logger.debug("Skipping unreadable slide image", exc_info=True)
                return []

        # Tables
        if getattr(shape, "has_table", False):
            try:
                tbl = shape.table
                rows_data = [
                    [(cell.text or "").strip() for cell in row.cells]
                    for row in tbl.rows
                ]
                header_fill = "#e2e8f0"
                try:
                    c0 = tbl.cell(0, 0)
                    if c0.fill.type == 1:
                        parsed = _safe_color_hex(c0.fill.fore_color, theme_colors)
                        if parsed:
                            header_fill = parsed
                except Exception:
                    pass
                return [{
                    "id": el_id,
                    "type": "table",
                    "x": x,
                    "y": y,
                    "w": max(120.0, w),
                    "h": max(48.0, h),
                    "rows": rows_data or [["Column 1", "Column 2"], ["", ""]],
                    "headerRow": True,
                    "headerFill": header_fill,
                    "fill": "#ffffff",
                    "stroke": "#cbd5e1",
                    "color": "#111827",
                    "fontSize": 13,
                }]
            except Exception:
                logger.debug("Skipping unreadable slide table", exc_info=True)
                return []

        # Line / Connector shapes (shape_type == 9)
        if st == 9:
            stroke_hex = "#334155"
            stroke_w = 2
            try:
                if getattr(shape.line.fill, "type", None) == 1:
                    parsed = _safe_color_hex(shape.line.color, theme_colors)
                    if parsed:
                        stroke_hex = parsed
                    stroke_w = max(1, round((shape.line.width or 12700) / 12700))
            except Exception:
                pass
            return [{
                "id": el_id,
                "type": "shape",
                "shapeKind": "line",
                "x": x,
                "y": y,
                "w": w,
                "h": max(16.0, h),
                "rotation": rotation,
                "text": "",
                "fontFamily": "Inter",
                "fontSize": 14,
                "bold": False,
                "italic": False,
                "underline": False,
                "color": "#111827",
                "align": "center",
                "valign": "middle",
                "listStyle": "none",
                "fill": "",
                "stroke": stroke_hex,
                "strokeWidth": stroke_w,
            }]

        # Text + per-paragraph / per-run extraction
        text_str = ""
        font_family = "Inter"
        font_size = 18
        bold = False
        italic = False
        underline = False
        color_hex = "#111827"
        align = "left"
        valign = "top"
        list_style = "none"
        padding: dict[str, int] | None = None
        rich_paragraphs: list[dict[str, Any]] = []
        has_mixed_formatting = False

        if getattr(shape, "has_text_frame", False):
            tf = shape.text_frame
            padding = {
                "l": round(_to_canvas_x(91440 if tf.margin_left is None else tf.margin_left)),
                "r": round(_to_canvas_x(91440 if tf.margin_right is None else tf.margin_right)),
                "t": round(_to_canvas_y(45720 if tf.margin_top is None else tf.margin_top)),
                "b": round(_to_canvas_y(45720 if tf.margin_bottom is None else tf.margin_bottom)),
            }
            try:
                va = tf.vertical_anchor
                if va == MSO_ANCHOR.MIDDLE:
                    valign = "middle"
                elif va == MSO_ANCHOR.BOTTOM:
                    valign = "bottom"
            except Exception:
                pass

            lines: list[str] = []
            seen_first_run = False
            first_sig: tuple[Any, ...] | None = None

            for p_i, para in enumerate(tf.paragraphs):
                detected_kind, clean_line = _detect_xml_bullet(para, para.text or "")
                p_align = (
                    "center"
                    if para.alignment == PP_ALIGN.CENTER
                    else ("right" if para.alignment == PP_ALIGN.RIGHT else "left")
                )
                if p_i == 0:
                    align = p_align
                    if detected_kind != "none":
                        list_style = detected_kind
                elif p_align != align or detected_kind != list_style:
                    has_mixed_formatting = True

                runs_out: list[dict[str, Any]] = []
                para_runs = list(para.runs)
                if para_runs:
                    for r_idx, run in enumerate(para_runs):
                        r_text = run.text or ""
                        if r_idx == 0:
                            _, r_text = _detect_xml_bullet(para, r_text)
                        r_font = run.font.name or font_family
                        r_size = (
                            max(8, min(96, round(run.font.size.pt * font_scale)))
                            if run.font.size is not None
                            else font_size
                        )
                        r_bold = bool(run.font.bold) if run.font.bold is not None else False
                        r_italic = bool(run.font.italic) if run.font.italic is not None else False
                        r_under = bool(run.font.underline) if run.font.underline is not None else False
                        r_color = _safe_color_hex(run.font.color, theme_colors) or color_hex

                        if not seen_first_run and r_text:
                            seen_first_run = True
                            font_family = r_font
                            font_size = r_size
                            bold = r_bold
                            italic = r_italic
                            underline = r_under
                            color_hex = r_color
                            first_sig = (r_font, r_size, r_bold, r_italic, r_under, r_color)
                        elif first_sig is not None and (r_font, r_size, r_bold, r_italic, r_under, r_color) != first_sig:
                            has_mixed_formatting = True

                        runs_out.append({
                            "text": r_text,
                            "fontFamily": r_font,
                            "fontSize": r_size,
                            "bold": r_bold,
                            "italic": r_italic,
                            "underline": r_under,
                            "color": r_color,
                        })
                elif clean_line:
                    runs_out.append({
                        "text": clean_line,
                        "fontFamily": font_family,
                        "fontSize": font_size,
                        "bold": bold,
                        "italic": italic,
                        "underline": underline,
                        "color": color_hex,
                    })

                rich_paragraphs.append({
                    "align": p_align,
                    "listStyle": detected_kind,
                    "runs": runs_out,
                })
                lines.append(clean_line)

            text_str = "\n".join(lines)

        fill_hex, fill_grad = ("", "")
        if hasattr(shape, "fill"):
            fill_hex, fill_grad = _extract_fill(shape.fill, theme_colors)

        stroke_hex = ""
        stroke_w = 0
        try:
            if hasattr(shape, "line") and getattr(shape.line.fill, "type", None) == 1:
                parsed_stroke = _safe_color_hex(shape.line.color, theme_colors)
                if parsed_stroke:
                    stroke_hex = parsed_stroke
                    stroke_w = max(1, round((shape.line.width or 12700) / 12700))
        except Exception:
            pass

        auto_type = None
        if st == 1:
            try:
                auto_type = getattr(shape, "auto_shape_type", None)
            except Exception:
                auto_type = None

        if auto_type is not None and (fill_hex or fill_grad or stroke_hex or not text_str.strip()):
            shape_kind = "rect"
            if auto_type == MSO_SHAPE.OVAL:
                shape_kind = "ellipse"
            elif auto_type == MSO_SHAPE.ROUNDED_RECTANGLE:
                shape_kind = "rounded"
            elif auto_type == MSO_SHAPE.ISOSCELES_TRIANGLE:
                shape_kind = "triangle"
            elif auto_type == MSO_SHAPE.RIGHT_ARROW:
                shape_kind = "arrow"
            elif auto_type == MSO_SHAPE.DIAMOND:
                shape_kind = "diamond"
            elif auto_type == MSO_SHAPE.STAR_5_POINT:
                shape_kind = "star"
            node: dict[str, Any] = {
                "id": el_id,
                "type": "shape",
                "shapeKind": shape_kind,
                "x": x,
                "y": y,
                "w": w,
                "h": h,
                "rotation": rotation,
                "text": text_str,
                "fontFamily": font_family,
                "fontSize": font_size,
                "bold": bold,
                "italic": italic,
                "underline": underline,
                "color": color_hex,
                "align": align if align != "left" or text_str else "center",
                "valign": valign,
                "listStyle": "none",
                "fill": fill_hex,
                "stroke": stroke_hex,
                "strokeWidth": stroke_w,
            }
            if fill_grad:
                node["fillGradient"] = fill_grad
            if padding is not None:
                node["padding"] = padding
            if has_mixed_formatting and rich_paragraphs:
                node["richParagraphs"] = rich_paragraphs
            return [node]

        if getattr(shape, "has_text_frame", False):
            node = {
                "id": el_id,
                "type": "text",
                "x": x,
                "y": y,
                "w": w,
                "h": h,
                "rotation": rotation,
                "text": text_str,
                "fontFamily": font_family,
                "fontSize": font_size,
                "bold": bold,
                "italic": italic,
                "underline": underline,
                "color": color_hex,
                "align": align,
                "valign": valign,
                "listStyle": list_style,
                "fill": fill_hex,
                "stroke": stroke_hex,
                "strokeWidth": stroke_w,
            }
            if fill_grad:
                node["fillGradient"] = fill_grad
            if padding is not None:
                node["padding"] = padding
            if has_mixed_formatting and rich_paragraphs:
                node["richParagraphs"] = rich_paragraphs
            return [node]
        return []

    slides_out: list[dict[str, Any]] = []
    for s_idx, slide in enumerate(prs.slides, start=1):
        slide_id = f"slide_{s_idx}"
        bg_hex = "#ffffff"
        bg_grad = ""

        # Check slide -> slide_layout -> slide_master backgrounds (solid or gradient)
        bg_sources = [slide.background]
        layout_bg = getattr(getattr(slide, "slide_layout", None), "background", None)
        if layout_bg is not None:
            bg_sources.append(layout_bg)
        if prs.slide_masters:
            bg_sources.append(prs.slide_masters[0].background)

        for bg_source in bg_sources:
            try:
                solid, grad = _extract_fill(bg_source.fill, theme_colors)
                if solid or grad:
                    if solid:
                        bg_hex = solid
                    bg_grad = grad
                    break
            except Exception:
                pass

        # Collect decorative non-placeholder shapes from slide_master & slide_layout
        inherited_elements: list[dict[str, Any]] = []
        parent_containers = []
        if prs.slide_masters:
            parent_containers.append(("master", prs.slide_masters[0].shapes))
        if getattr(slide, "slide_layout", None) is not None:
            parent_containers.append(("layout", slide.slide_layout.shapes))

        for tag, shape_collection in parent_containers:
            for l_idx, lshape in enumerate(shape_collection, start=1):
                if getattr(lshape, "is_placeholder", False):
                    continue
                converted = _convert_shape(lshape, f"{slide_id}_{tag}_{l_idx}")
                for cel in converted:
                    is_full_slide_bg = (
                        cel.get("type") == "shape"
                        and not str(cel.get("text") or "").strip()
                        and cel["x"] <= 8
                        and cel["y"] <= 8
                        and cel["w"] >= canvas_w * 0.96
                        and cel["h"] >= canvas_h * 0.96
                    )
                    if is_full_slide_bg:
                        if cel.get("fillGradient"):
                            bg_grad = cel["fillGradient"]
                            bg_hex = cel.get("fill") or bg_hex
                        elif cel.get("fill"):
                            bg_hex = cel["fill"]
                            bg_grad = ""
                    else:
                        inherited_elements.append(cel)

        notes_text = ""
        try:
            if slide.has_notes_slide and slide.notes_slide.notes_text_frame is not None:
                notes_text = slide.notes_slide.notes_text_frame.text or ""
        except Exception:
            notes_text = ""

        slide_elements: list[dict[str, Any]] = []
        for e_idx, shape in enumerate(slide.shapes, start=1):
            slide_elements.extend(_convert_shape(shape, f"{slide_id}_el_{e_idx}"))

        slide_obj: dict[str, Any] = {
            "id": slide_id,
            "background": bg_hex,
            "notes": notes_text,
            "transition": "none",
            "elements": inherited_elements + slide_elements,
        }
        if bg_grad:
            slide_obj["backgroundGradient"] = bg_grad
        slides_out.append(slide_obj)

    if not slides_out:
        return empty_deck()

    return {
        "width": canvas_w,
        "height": canvas_h,
        "activeSlideIndex": 0,
        "footer": {"showSlideNumber": False, "text": "", "color": "#64748b"},
        "slides": slides_out,
    }


def _apply_para_bullet_xml(para: Any, list_style: str) -> None:
    """Attach native OOXML <a:buChar>/<a:buAutoNum> tags so PowerPoint/LibreOffice show bullets."""
    if list_style not in ("bullet", "number"):
        return
    try:
        from lxml import etree as letree

        p_pr = para._p.find(f"{{{_A_NS}}}pPr")
        if p_pr is None:
            p_pr = letree.Element(f"{{{_A_NS}}}pPr")
            para._p.insert(0, p_pr)
        for tag in ("buNone", "buChar", "buAutoNum"):
            existing = p_pr.find(f"{{{_A_NS}}}{tag}")
            if existing is not None:
                p_pr.remove(existing)
        if list_style == "bullet":
            bu = letree.SubElement(p_pr, f"{{{_A_NS}}}buChar")
            bu.set("char", "•")
        else:
            bu = letree.SubElement(p_pr, f"{{{_A_NS}}}buAutoNum")
            bu.set("type", "arabicPeriod")
    except Exception:
        logger.debug("Could not write bullet XML", exc_info=True)


def write_pptx(deck_json: dict[str, Any], target_path: Path | str) -> Path:
    """Write canonical Deskforge Slides JSON atomically to a .pptx file."""
    deps = _require_pptx()
    Presentation = deps["Presentation"]
    RGBColor = deps["RGBColor"]
    MSO_SHAPE = deps["MSO_SHAPE"]
    MSO_CONNECTOR = deps["MSO_CONNECTOR"]
    MSO_ANCHOR = deps["MSO_ANCHOR"]
    PP_ALIGN = deps["PP_ALIGN"]
    Inches = deps["Inches"]
    Pt = deps["Pt"]

    target = Path(target_path).expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)

    canvas_w = max(400.0, float(deck_json.get("width") or CANVAS_WIDTH))
    canvas_h = max(300.0, float(deck_json.get("height") or CANVAS_HEIGHT))
    slide_h_in = SLIDE_HEIGHT_IN
    slide_w_in = round(slide_h_in * (canvas_w / canvas_h), 6)

    def _in_x(px: float) -> float:
        return max(0.0, (float(px) / canvas_w) * slide_w_in)

    def _in_y(px: float) -> float:
        return max(0.0, (float(px) / canvas_h) * slide_h_in)

    prs = Presentation()
    prs.slide_width = Inches(slide_w_in)
    prs.slide_height = Inches(slide_h_in)
    blank_layout = prs.slide_layouts[6]

    align_map = {
        "left": PP_ALIGN.LEFT,
        "center": PP_ALIGN.CENTER,
        "right": PP_ALIGN.RIGHT,
    }
    valign_map = {
        "top": MSO_ANCHOR.TOP,
        "middle": MSO_ANCHOR.MIDDLE,
        "bottom": MSO_ANCHOR.BOTTOM,
    }
    shape_map = {
        "rect": MSO_SHAPE.RECTANGLE,
        "rounded": MSO_SHAPE.ROUNDED_RECTANGLE,
        "ellipse": MSO_SHAPE.OVAL,
        "triangle": MSO_SHAPE.ISOSCELES_TRIANGLE,
        "arrow": MSO_SHAPE.RIGHT_ARROW,
        "diamond": MSO_SHAPE.DIAMOND,
        "star": MSO_SHAPE.STAR_5_POINT,
    }

    footer_cfg = deck_json.get("footer") or {}
    show_num = bool(footer_cfg.get("showSlideNumber"))
    footer_text = str(footer_cfg.get("text") or "").strip()
    footer_rgb = _parse_hex_rgb(footer_cfg.get("color")) or (100, 116, 139)

    slides = deck_json.get("slides") or [make_blank_slide("slide_1")]
    for s_idx, slide_data in enumerate(slides, start=1):
        slide = prs.slides.add_slide(blank_layout)

        bg_rgb = _parse_hex_rgb(slide_data.get("background"))
        if bg_rgb is not None:
            fill = slide.background.fill
            fill.solid()
            fill.fore_color.rgb = RGBColor(*bg_rgb)

        for el in slide_data.get("elements") or []:
            el_type = el.get("type", "text")
            x_px = float(el.get("x", 0) or 0)
            y_px = float(el.get("y", 0) or 0)
            w_px = max(12.0 if el.get("shapeKind") == "line" else 24.0, float(el.get("w", 200) or 200))
            h_px = max(4.0 if el.get("shapeKind") == "line" else 20.0, float(el.get("h", 60) or 60))
            left = Inches(_in_x(x_px))
            top = Inches(_in_y(y_px))
            width = Inches(_in_x(w_px))
            height = Inches(_in_y(h_px))
            rotation = float(el.get("rotation") or 0.0)

            if el_type == "image":
                src = str(el.get("src") or "")
                m = _DATA_URL_RE.match(src)
                if m:
                    try:
                        img_bytes = base64.b64decode(m.group(2))
                        pic = slide.shapes.add_picture(io.BytesIO(img_bytes), left, top, width=width, height=height)
                        if rotation:
                            pic.rotation = rotation
                    except Exception:
                        logger.warning("Skipping invalid image payload during PPTX export", exc_info=True)
                continue

            if el_type == "table":
                rows_grid = el.get("rows") or [["Column 1", "Column 2"], ["", ""]]
                n_rows = max(1, len(rows_grid))
                n_cols = max(1, max((len(r) for r in rows_grid), default=1))
                tbl_shape = slide.shapes.add_table(n_rows, n_cols, left, top, width, height)
                tbl = tbl_shape.table
                hdr_rgb = _parse_hex_rgb(el.get("headerFill")) or (226, 232, 240)
                body_rgb = _parse_hex_rgb(el.get("fill")) or (255, 255, 255)
                txt_rgb = _parse_hex_rgb(el.get("color")) or (17, 24, 39)
                fsize = max(8, min(48, int(el.get("fontSize") or 13)))
                use_hdr = bool(el.get("headerRow", True))
                for r_i in range(n_rows):
                    row_vals = rows_grid[r_i]
                    for c_i in range(n_cols):
                        cell = tbl.cell(r_i, c_i)
                        cell.text = str(row_vals[c_i] if c_i < len(row_vals) else "")
                        cell.fill.solid()
                        cell.fill.fore_color.rgb = RGBColor(*(hdr_rgb if (use_hdr and r_i == 0) else body_rgb))
                        for p in cell.text_frame.paragraphs:
                            for run in p.runs:
                                run.font.size = Pt(fsize)
                                run.font.bold = bool(use_hdr and r_i == 0)
                                run.font.color.rgb = RGBColor(*txt_rgb)
                continue

            if el_type == "shape" and el.get("shapeKind") == "line":
                mid_y = Inches(_in_y(y_px + h_px / 2.0))
                conn = slide.shapes.add_connector(
                    MSO_CONNECTOR.STRAIGHT,
                    left,
                    mid_y,
                    Inches(_in_x(x_px + w_px)),
                    mid_y,
                )
                stroke_rgb = _parse_hex_rgb(el.get("stroke")) or (51, 65, 85)
                conn.line.color.rgb = RGBColor(*stroke_rgb)
                conn.line.width = Pt(max(1, int(el.get("strokeWidth") or 2)))
                if rotation:
                    conn.rotation = rotation
                continue

            if el_type == "shape":
                mso_kind = shape_map.get(str(el.get("shapeKind") or "rect"), MSO_SHAPE.RECTANGLE)
                shp = slide.shapes.add_shape(mso_kind, left, top, width, height)
            else:
                shp = slide.shapes.add_textbox(left, top, width, height)

            if rotation:
                shp.rotation = rotation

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
                tf.vertical_anchor = valign_map.get(str(el.get("valign") or "top"), MSO_ANCHOR.TOP)
                pad = el.get("padding")
                if isinstance(pad, dict):
                    if "l" in pad:
                        tf.margin_left = Inches(_in_x(float(pad["l"])))
                    if "r" in pad:
                        tf.margin_right = Inches(_in_x(float(pad["r"])))
                    if "t" in pad:
                        tf.margin_top = Inches(_in_y(float(pad["t"])))
                    if "b" in pad:
                        tf.margin_bottom = Inches(_in_y(float(pad["b"])))
                tf.clear()

                rich_paras = el.get("richParagraphs")
                if isinstance(rich_paras, list) and rich_paras:
                    for p_idx, rp in enumerate(rich_paras):
                        para = tf.paragraphs[0] if p_idx == 0 else tf.add_paragraph()
                        para.alignment = align_map.get(str(rp.get("align") or "left"), PP_ALIGN.LEFT)
                        _apply_para_bullet_xml(para, str(rp.get("listStyle") or "none"))
                        for r_item in rp.get("runs") or []:
                            run = para.add_run()
                            run.text = str(r_item.get("text") or "")
                            run.font.name = str(r_item.get("fontFamily") or "Inter")
                            run.font.size = Pt(max(8, min(96, int(r_item.get("fontSize") or 18))))
                            run.font.bold = bool(r_item.get("bold", False))
                            run.font.italic = bool(r_item.get("italic", False))
                            run.font.underline = bool(r_item.get("underline", False))
                            r_rgb = _parse_hex_rgb(r_item.get("color")) or (17, 24, 39)
                            run.font.color.rgb = RGBColor(*r_rgb)
                else:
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
                        _apply_para_bullet_xml(para, list_style)
                        run = para.add_run()
                        run.text = line
                        run.font.name = font_name
                        run.font.size = Pt(font_size)
                        run.font.bold = is_bold
                        run.font.italic = is_italic
                        run.font.underline = is_under
                        run.font.color.rgb = RGBColor(*txt_rgb)

        if footer_text or show_num:
            foot_str = f"{footer_text}   {s_idx}".strip() if (footer_text and show_num) else (footer_text or str(s_idx))
            fbox = slide.shapes.add_textbox(
                Inches(_in_x(48)),
                Inches(_in_y(canvas_h - 34)),
                Inches(_in_x(canvas_w - 96)),
                Inches(_in_y(24)),
            )
            ftf = fbox.text_frame
            p = ftf.paragraphs[0]
            p.alignment = PP_ALIGN.RIGHT if (show_num and not footer_text) else PP_ALIGN.LEFT
            r = p.add_run()
            r.text = foot_str
            r.font.size = Pt(11)
            r.font.color.rgb = RGBColor(*footer_rgb)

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
