"""Read and write .docx documents using TipTap/ProseMirror JSON structure."""

from __future__ import annotations

import os
import re
import tempfile
from pathlib import Path
from typing import Any

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.shared import Pt, RGBColor
from docx.text.paragraph import Paragraph

_ALIGN_FROM_DOCX: dict[WD_ALIGN_PARAGRAPH, str] = {
    WD_ALIGN_PARAGRAPH.LEFT: "left",
    WD_ALIGN_PARAGRAPH.CENTER: "center",
    WD_ALIGN_PARAGRAPH.RIGHT: "right",
    WD_ALIGN_PARAGRAPH.JUSTIFY: "justify",
}

_ALIGN_TO_DOCX: dict[str, WD_ALIGN_PARAGRAPH] = {
    "left": WD_ALIGN_PARAGRAPH.LEFT,
    "center": WD_ALIGN_PARAGRAPH.CENTER,
    "right": WD_ALIGN_PARAGRAPH.RIGHT,
    "justify": WD_ALIGN_PARAGRAPH.JUSTIFY,
}

_HEADING_LEVELS: dict[str, int] = {
    "Title": 1,
    "Heading 1": 1,
    "Heading 2": 2,
    "Heading 3": 3,
}

_ORDERED_NUM_FMTS = {
    "decimal",
    "lowerLetter",
    "upperLetter",
    "lowerRoman",
    "upperRoman",
}

_HIGHLIGHT_TO_DOCX: dict[str, WD_COLOR_INDEX] = {
    "#fef08a": WD_COLOR_INDEX.YELLOW,
    "#bbf7d0": WD_COLOR_INDEX.BRIGHT_GREEN,
    "#bae6fd": WD_COLOR_INDEX.TURQUOISE,
    "#fbcfe8": WD_COLOR_INDEX.PINK,
    "#fecaca": WD_COLOR_INDEX.RED,
    "#e5e7eb": WD_COLOR_INDEX.GRAY_25,
}

_HIGHLIGHT_FROM_DOCX: dict[WD_COLOR_INDEX, str] = {
    WD_COLOR_INDEX.YELLOW: "#fef08a",
    WD_COLOR_INDEX.DARK_YELLOW: "#fef08a",
    WD_COLOR_INDEX.BRIGHT_GREEN: "#bbf7d0",
    WD_COLOR_INDEX.GREEN: "#bbf7d0",
    WD_COLOR_INDEX.TURQUOISE: "#bae6fd",
    WD_COLOR_INDEX.TEAL: "#bae6fd",
    WD_COLOR_INDEX.BLUE: "#bae6fd",
    WD_COLOR_INDEX.PINK: "#fbcfe8",
    WD_COLOR_INDEX.VIOLET: "#fbcfe8",
    WD_COLOR_INDEX.RED: "#fecaca",
    WD_COLOR_INDEX.DARK_RED: "#fecaca",
    WD_COLOR_INDEX.GRAY_25: "#e5e7eb",
    WD_COLOR_INDEX.GRAY_50: "#e5e7eb",
}

_RGB_FUNC_RE = re.compile(r"^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$", re.I)


def _parse_hex_color(value: object) -> RGBColor | None:
    if not isinstance(value, str):
        return None
    raw = value.strip()
    if raw.startswith("#") and len(raw) == 7:
        try:
            return RGBColor.from_string(raw[1:])
        except ValueError:
            return None
    match = _RGB_FUNC_RE.match(raw)
    if match:
        r, g, b = (min(max(int(match.group(i)), 0), 255) for i in (1, 2, 3))
        return RGBColor(r, g, b)
    return None


def _parse_pt_size(value: object) -> Pt | None:
    if not isinstance(value, str):
        return None
    raw = value.strip().lower()
    if raw.endswith("pt"):
        raw = raw[:-2].strip()
    try:
        num = float(raw)
    except ValueError:
        return None
    if 4.0 <= num <= 200.0:
        return Pt(num)
    return None


def _format_pt_size(pt_val: float) -> str:
    if abs(pt_val - round(pt_val)) < 0.05:
        return f"{int(round(pt_val))}pt"
    return f"{pt_val:.1f}pt"


def empty_document() -> dict[str, Any]:
    """Return a clean empty ProseMirror/TipTap document."""
    return {
        "type": "doc",
        "content": [{"type": "paragraph"}],
    }


def _extract_inline_nodes(paragraph: Paragraph) -> list[dict[str, Any]]:
    """Convert python-docx runs into TipTap inline text and hardBreak nodes."""
    nodes: list[dict[str, Any]] = []
    for run in paragraph.runs:
        if not run.text:
            continue

        marks: list[dict[str, Any]] = []
        if run.bold is True:
            marks.append({"type": "bold"})
        if run.italic is True:
            marks.append({"type": "italic"})
        if run.underline is True:
            marks.append({"type": "underline"})

        text_style_attrs: dict[str, str] = {}
        if run.font.name:
            text_style_attrs["fontFamily"] = run.font.name
        if run.font.size is not None:
            text_style_attrs["fontSize"] = _format_pt_size(float(run.font.size.pt))
        if run.font.color is not None and run.font.color.rgb is not None:
            text_style_attrs["color"] = f"#{str(run.font.color.rgb).lower()}"
        if text_style_attrs:
            marks.append({"type": "textStyle", "attrs": text_style_attrs})

        if run.font.highlight_color is not None:
            hl_hex = _HIGHLIGHT_FROM_DOCX.get(run.font.highlight_color)
            if hl_hex:
                marks.append({"type": "highlight", "attrs": {"color": hl_hex}})

        parts = run.text.split("\n")
        for idx, part in enumerate(parts):
            if part:
                node: dict[str, Any] = {"type": "text", "text": part}
                if marks:
                    node["marks"] = [dict(m) for m in marks]
                nodes.append(node)
            if idx < len(parts) - 1:
                nodes.append({"type": "hardBreak"})

    return nodes


def _detect_list_kind(doc: Any, paragraph: Paragraph) -> str | None:
    """Detect whether a paragraph is a bullet or ordered list item."""
    style_name = paragraph.style.name if paragraph.style and paragraph.style.name else ""
    if style_name.startswith("List Bullet"):
        return "bullet"
    if style_name.startswith("List Number"):
        return "ordered"

    p_pr = paragraph._p.pPr
    if p_pr is None or p_pr.numPr is None:
        return None

    num_id_el = p_pr.numPr.numId
    ilvl_el = p_pr.numPr.ilvl
    if num_id_el is None:
        return "bullet"

    num_id = str(num_id_el.val)
    ilvl = str(ilvl_el.val) if ilvl_el is not None else "0"

    try:
        numbering_elm = doc.part.numbering_part.numbering_definitions._numbering
        abstract_id = None
        for num in numbering_elm.findall("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}num"):
            if num.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}numId") == num_id:
                abs_ref = num.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}abstractNumId")
                if abs_ref is not None:
                    abstract_id = abs_ref.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val")
                break
        if abstract_id is not None:
            for abs_num in numbering_elm.findall(
                "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}abstractNum"
            ):
                if abs_num.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}abstractNumId") == abstract_id:
                    for lvl in abs_num.findall("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}lvl"):
                        if lvl.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}ilvl") == ilvl:
                            num_fmt = lvl.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}numFmt")
                            if num_fmt is not None:
                                fmt_val = num_fmt.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val")
                                return "ordered" if fmt_val in _ORDERED_NUM_FMTS else "bullet"
    except Exception:
        return "bullet"

    return "bullet"


def _paragraph_attrs(paragraph: Paragraph) -> dict[str, Any]:
    """Extract paragraph attributes supported in Step 1."""
    align = _ALIGN_FROM_DOCX.get(paragraph.alignment) if paragraph.alignment is not None else None
    return {"textAlign": align} if align else {}


def read_docx(file_path: Path | str) -> dict[str, Any]:
    """Read a .docx file into a TipTap/ProseMirror JSON document."""
    path = Path(file_path)
    doc = Document(str(path))
    blocks: list[dict[str, Any]] = []
    active_list: dict[str, Any] | None = None
    active_list_kind: str | None = None

    def flush_list() -> None:
        nonlocal active_list, active_list_kind
        if active_list is not None:
            blocks.append(active_list)
            active_list = None
            active_list_kind = None

    for paragraph in doc.paragraphs:
        inline = _extract_inline_nodes(paragraph)
        attrs = _paragraph_attrs(paragraph)
        list_kind = _detect_list_kind(doc, paragraph)

        if list_kind is not None:
            list_node_type = "orderedList" if list_kind == "ordered" else "bulletList"
            if active_list is None or active_list_kind != list_kind:
                flush_list()
                active_list = {"type": list_node_type, "content": []}
                active_list_kind = list_kind

            para_node: dict[str, Any] = {"type": "paragraph"}
            if attrs:
                para_node["attrs"] = attrs
            if inline:
                para_node["content"] = inline
            active_list["content"].append({"type": "listItem", "content": [para_node]})
            continue

        flush_list()
        style_name = paragraph.style.name if paragraph.style and paragraph.style.name else ""
        heading_level = _HEADING_LEVELS.get(style_name)

        if heading_level is not None:
            node: dict[str, Any] = {
                "type": "heading",
                "attrs": {"level": heading_level, **attrs},
            }
        else:
            node = {"type": "paragraph"}
            if attrs:
                node["attrs"] = attrs

        if inline:
            node["content"] = inline
        blocks.append(node)

    flush_list()

    if not blocks:
        return empty_document()
    return {"type": "doc", "content": blocks}


def _apply_alignment(paragraph: Paragraph, attrs: dict[str, Any] | None) -> None:
    if not attrs:
        return
    align_key = attrs.get("textAlign")
    if isinstance(align_key, str) and align_key in _ALIGN_TO_DOCX:
        paragraph.alignment = _ALIGN_TO_DOCX[align_key]


def _write_inline_nodes(paragraph: Paragraph, inline_nodes: list[dict[str, Any]] | None) -> None:
    if not inline_nodes:
        return
    for item in inline_nodes:
        node_type = item.get("type")
        if node_type == "hardBreak":
            paragraph.add_run("\n")
            continue
        if node_type != "text":
            continue

        text_val = item.get("text", "")
        if not isinstance(text_val, str):
            continue

        run = paragraph.add_run(text_val)
        marks = item.get("marks") or []
        for mark in marks:
            if not isinstance(mark, dict):
                continue
            mark_type = mark.get("type")
            attrs = mark.get("attrs") if isinstance(mark.get("attrs"), dict) else {}

            if mark_type == "bold":
                run.bold = True
            elif mark_type == "italic":
                run.italic = True
            elif mark_type == "underline":
                run.underline = True
            elif mark_type == "textStyle":
                font_family = attrs.get("fontFamily")
                if isinstance(font_family, str) and font_family.strip():
                    run.font.name = font_family.strip()
                pt_size = _parse_pt_size(attrs.get("fontSize"))
                if pt_size is not None:
                    run.font.size = pt_size
                rgb = _parse_hex_color(attrs.get("color"))
                if rgb is not None:
                    run.font.color.rgb = rgb
            elif mark_type == "highlight":
                hl_raw = attrs.get("color")
                if isinstance(hl_raw, str):
                    hl_index = _HIGHLIGHT_TO_DOCX.get(hl_raw.strip().lower(), WD_COLOR_INDEX.YELLOW)
                    run.font.highlight_color = hl_index


def _write_list_block(doc: Any, list_node: dict[str, Any], style_name: str) -> None:
    for item in list_node.get("content") or []:
        if not isinstance(item, dict) or item.get("type") != "listItem":
            continue
        for child in item.get("content") or []:
            if not isinstance(child, dict):
                continue
            child_type = child.get("type")
            if child_type in ("paragraph", "heading"):
                para = doc.add_paragraph(style=style_name)
                _apply_alignment(para, child.get("attrs"))
                _write_inline_nodes(para, child.get("content"))
            elif child_type == "bulletList":
                _write_list_block(doc, child, "List Bullet 2")
            elif child_type == "orderedList":
                _write_list_block(doc, child, "List Number 2")


def _extract_plain_text(node: dict[str, Any]) -> str:
    if node.get("type") == "text":
        return str(node.get("text", ""))
    parts = [
        _extract_plain_text(child)
        for child in (node.get("content") or [])
        if isinstance(child, dict)
    ]
    return "".join(parts)


def write_docx(doc_json: dict[str, Any], target_path: Path | str) -> Path:
    """Write a TipTap/ProseMirror JSON document atomically to a .docx file."""
    target = Path(target_path)
    target.parent.mkdir(parents=True, exist_ok=True)

    doc = Document()
    content = doc_json.get("content") if isinstance(doc_json, dict) else None
    if not isinstance(content, list) or not content:
        doc.add_paragraph()
    else:
        for block in content:
            if not isinstance(block, dict):
                continue
            block_type = block.get("type")
            attrs = block.get("attrs") if isinstance(block.get("attrs"), dict) else {}

            if block_type == "heading":
                raw_level = attrs.get("level", 1)
                level = raw_level if isinstance(raw_level, int) and 1 <= raw_level <= 3 else 1
                para = doc.add_heading("", level=level)
                _apply_alignment(para, attrs)
                _write_inline_nodes(para, block.get("content"))
            elif block_type == "paragraph":
                para = doc.add_paragraph()
                _apply_alignment(para, attrs)
                _write_inline_nodes(para, block.get("content"))
            elif block_type == "bulletList":
                _write_list_block(doc, block, "List Bullet")
            elif block_type == "orderedList":
                _write_list_block(doc, block, "List Number")
            else:
                fallback_text = _extract_plain_text(block)
                if fallback_text:
                    doc.add_paragraph(fallback_text)

    fd, tmp_path_str = tempfile.mkstemp(
        prefix=f".{target.name}.",
        suffix=".tmp",
        dir=str(target.parent),
    )
    os.close(fd)
    tmp_path = Path(tmp_path_str)
    try:
        doc.save(str(tmp_path))
        with tmp_path.open("rb") as handle:
            os.fsync(handle.fileno())
        os.replace(tmp_path, target)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise

    return target
