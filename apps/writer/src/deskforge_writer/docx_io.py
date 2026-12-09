"""Read and write .docx documents using TipTap/ProseMirror JSON structure."""

from __future__ import annotations

import base64
import io
import json
import os
import re
import tempfile
import zipfile
from pathlib import Path
from typing import Any

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.shared import Inches, Length, Pt, RGBColor
from docx.table import Table, _Cell
from docx.text.paragraph import Paragraph
from docx.text.run import Run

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

_ORDERED_NUMFMT_TO_STYLE: dict[str, str] = {
    "decimal": "decimal",
    "lowerLetter": "lower-alpha",
    "upperLetter": "upper-alpha",
    "lowerRoman": "lower-roman",
    "upperRoman": "upper-roman",
}

_ORDERED_STYLE_TO_NUMFMT: dict[str, str] = {
    v: k for k, v in _ORDERED_NUMFMT_TO_STYLE.items()
}

_BULLET_STYLE_TO_CHAR: dict[str, str] = {
    "disc": "\u2022",
    "circle": "\u25e6",
    "square": "\u25aa",
    "dash": "\u2013",
}

_BULLET_CHAR_TO_STYLE: dict[str, str] = {
    "\u2022": "disc",
    "o": "circle",
    "\u25cb": "circle",
    "\u25e6": "circle",
    "\u25aa": "square",
    "\u25a0": "square",
    "\uf0a7": "square",
    "-": "dash",
    "\u2013": "dash",
    "\u2014": "dash",
}

_CHECKBOX_UNCHECKED = "\u2610"
_CHECKBOX_CHECKED = "\u2611"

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


_PAPER_DIMENSIONS_IN: dict[str, tuple[float, float]] = {
    "A4": (8.27, 11.69),
    "Letter": (8.5, 11.0),
    "Legal": (8.5, 14.0),
}


def default_page_setup() -> dict[str, Any]:
    """Return default A4 portrait page setup in inches."""
    return {
        "paperSize": "A4",
        "orientation": "portrait",
        "marginTopIn": 0.75,
        "marginBottomIn": 0.75,
        "marginLeftIn": 0.79,
        "marginRightIn": 0.79,
    }


def default_header_footer() -> dict[str, Any]:
    """Return default header/footer metadata."""
    return {
        "headerText": "",
        "footerText": "",
        "showPageNumber": False,
    }


def default_doc_defaults() -> dict[str, Any]:
    """Return Word-aligned baseline typography and paragraph spacing defaults."""
    return {
        "fontFamily": "",
        "fontSizePt": 11.0,
        "lineHeight": 1.2,
        "spaceAfterPt": 6.0,
    }


def _extract_doc_defaults(doc: Any) -> dict[str, Any]:
    """Read baseline font, size, line-height, and spacing from docDefaults then Normal style."""
    defaults = default_doc_defaults()
    try:
        doc_defaults = doc.styles._element.find(qn("w:docDefaults"))
        if doc_defaults is not None:
            rpr_def = doc_defaults.find(f"{qn('w:rPrDefault')}/{qn('w:rPr')}")
            if rpr_def is not None:
                rfonts = rpr_def.find(qn("w:rFonts"))
                if rfonts is not None:
                    fname = rfonts.get(qn("w:ascii")) or rfonts.get(qn("w:hAnsi"))
                    if fname:
                        defaults["fontFamily"] = fname
                sz = rpr_def.find(qn("w:sz"))
                if sz is not None and sz.get(qn("w:val")):
                    try:
                        defaults["fontSizePt"] = round(int(sz.get(qn("w:val"))) / 2.0, 1)
                    except ValueError:
                        pass
            ppr_def = doc_defaults.find(f"{qn('w:pPrDefault')}/{qn('w:pPr')}")
            if ppr_def is not None:
                spacing = ppr_def.find(qn("w:spacing"))
                if spacing is not None:
                    line_val = spacing.get(qn("w:line"))
                    line_rule = spacing.get(qn("w:lineRule")) or "auto"
                    if line_val and line_val.isdigit() and line_rule == "auto":
                        defaults["lineHeight"] = round(max(0.9, min(3.5, int(line_val) / 240.0)), 2)
                    after_val = spacing.get(qn("w:after"))
                    if after_val and after_val.isdigit():
                        defaults["spaceAfterPt"] = round(max(0.0, min(60.0, int(after_val) / 20.0)), 1)
    except Exception:
        pass
    try:
        normal = doc.styles["Normal"]
        if normal is not None:
            if normal.font and normal.font.name:
                defaults["fontFamily"] = str(normal.font.name)
            if normal.font and normal.font.size is not None:
                defaults["fontSizePt"] = round(float(normal.font.size.pt), 1)
            nfmt = normal.paragraph_format
            if isinstance(nfmt.line_spacing, (int, float)) and not isinstance(nfmt.line_spacing, Length):
                if 0.8 <= float(nfmt.line_spacing) <= 3.5:
                    defaults["lineHeight"] = round(float(nfmt.line_spacing), 2)
            elif isinstance(nfmt.line_spacing, Length):
                base_pt = float(defaults["fontSizePt"]) or 11.0
                defaults["lineHeight"] = round(max(0.9, min(3.5, float(nfmt.line_spacing.pt) / base_pt)), 2)
            if nfmt.space_after is not None:
                defaults["spaceAfterPt"] = round(max(0.0, min(60.0, float(nfmt.space_after.pt))), 1)
    except Exception:
        pass
    return defaults


def empty_document() -> dict[str, Any]:
    """Return a clean empty ProseMirror/TipTap document."""
    return {
        "type": "doc",
        "content": [{"type": "paragraph"}],
        "pageSetup": default_page_setup(),
        "headerFooter": default_header_footer(),
        "docDefaults": default_doc_defaults(),
    }


_EMU_PER_PX = 9525
_DATA_URL_RE = re.compile(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", re.DOTALL)
_DESKFORGE_IMG_META_PREFIX = "deskforge-img:"


def _decode_image_data_url(data_url: object) -> bytes | None:
    if not isinstance(data_url, str):
        return None
    match = _DATA_URL_RE.match(data_url.strip())
    if not match:
        return None
    try:
        return base64.b64decode(match.group(2))
    except Exception:
        return None


def _extract_run_inline_nodes(
    run: Run,
    extra_marks: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Convert a single python-docx Run into TipTap inline text/hardBreak nodes."""
    if not run.text:
        return []

    marks: list[dict[str, Any]] = []
    if run.bold is True:
        marks.append({"type": "bold"})
    if run.italic is True:
        marks.append({"type": "italic"})
    if run.underline is True and not extra_marks:
        marks.append({"type": "underline"})
    if run.font.strike is True:
        marks.append({"type": "strike"})
    if run.font.subscript is True:
        marks.append({"type": "subscript"})
    if run.font.superscript is True:
        marks.append({"type": "superscript"})

    text_style_attrs: dict[str, str] = {}
    if run.font.name:
        text_style_attrs["fontFamily"] = run.font.name
    if run.font.size is not None:
        text_style_attrs["fontSize"] = _format_pt_size(float(run.font.size.pt))
    if run.font.color is not None and run.font.color.rgb is not None:
        rgb_hex = f"#{str(run.font.color.rgb).lower()}"
        if not (extra_marks and rgb_hex == "#1d5bd6"):
            text_style_attrs["color"] = rgb_hex
    if text_style_attrs:
        marks.append({"type": "textStyle", "attrs": text_style_attrs})

    if run.font.highlight_color is not None:
        hl_hex = _HIGHLIGHT_FROM_DOCX.get(run.font.highlight_color)
        if hl_hex:
            marks.append({"type": "highlight", "attrs": {"color": hl_hex}})

    if extra_marks:
        marks.extend(dict(m) for m in extra_marks)

    nodes: list[dict[str, Any]] = []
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


def _extract_image_from_run(
    paragraph: Paragraph,
    r_el: Any,
    align: str | None,
) -> dict[str, Any] | None:
    """Extract an embedded drawing image from a <w:r> element into a richImage node."""
    blip = r_el.find(f".//{qn('a:blip')}")
    if blip is None:
        return None
    embed_id = blip.get(qn("r:embed"))
    if not embed_id:
        return None

    part = paragraph.part.related_parts.get(embed_id)
    if part is None:
        return None

    content_type = getattr(part, "content_type", "image/png") or "image/png"
    b64 = base64.b64encode(part.blob).decode("ascii")
    attrs: dict[str, Any] = {
        "src": f"data:{content_type};base64,{b64}",
        "align": align or "center",
        "filter": "none",
        "fitMode": "contain",
        "zoom": 1,
        "panX": 50,
        "panY": 50,
        "placement": "inline",
        "bgOpacity": 0.25,
    }

    extent = r_el.find(f".//{qn('wp:extent')}")
    if extent is not None:
        cx = extent.get("cx")
        cy = extent.get("cy")
        if cx and cx.isdigit():
            attrs["widthPx"] = max(48, round(int(cx) / _EMU_PER_PX))
        if cy and cy.isdigit():
            attrs["heightPx"] = max(32, round(int(cy) / _EMU_PER_PX))

    doc_pr = r_el.find(f".//{qn('wp:docPr')}")
    if doc_pr is not None:
        descr = doc_pr.get("descr")
        if descr:
            attrs["alt"] = descr
        title = doc_pr.get("title") or ""
        if title.startswith(_DESKFORGE_IMG_META_PREFIX):
            try:
                meta = json.loads(title[len(_DESKFORGE_IMG_META_PREFIX) :])
                if isinstance(meta, dict):
                    for key in ("placement", "bgOpacity", "fitMode", "filter"):
                        if key in meta:
                            attrs[key] = meta[key]
            except json.JSONDecodeError:
                pass

    return {"type": "richImage", "attrs": attrs}


def _has_page_break(r_el: Any) -> bool:
    for br in r_el.findall(qn("w:br")):
        if br.get(qn("w:type")) == "page":
            return True
    return False


def _extract_paragraph_content(
    paragraph: Paragraph,
    align: str | None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], bool]:
    """Extract inline nodes (including hyperlinks), embedded images, and explicit page break flag."""
    inline_nodes: list[dict[str, Any]] = []
    image_blocks: list[dict[str, Any]] = []
    has_page_break = False

    for child in paragraph._p.iterchildren():
        if child.tag == qn("w:r"):
            if _has_page_break(child):
                has_page_break = True
            img_node = _extract_image_from_run(paragraph, child, align)
            if img_node is not None:
                image_blocks.append(img_node)
            inline_nodes.extend(_extract_run_inline_nodes(Run(child, paragraph)))
        elif child.tag == qn("w:hyperlink"):
            r_id = child.get(qn("r:id"))
            href: str | None = None
            if r_id and r_id in paragraph.part.rels:
                href = paragraph.part.rels[r_id].target_ref
            link_marks = [{"type": "link", "attrs": {"href": href}}] if href else None
            for sub in child.iterchildren():
                if sub.tag == qn("w:r"):
                    inline_nodes.extend(
                        _extract_run_inline_nodes(Run(sub, paragraph), extra_marks=link_marks)
                    )

    return inline_nodes, image_blocks, has_page_break


def _detect_list_info(doc: Any, paragraph: Paragraph) -> tuple[str, str] | None:
    """Detect list kind and style: ('bullet', bulletStyle) or ('ordered', numberStyle)."""
    style_name = paragraph.style.name if paragraph.style and paragraph.style.name else ""
    p_pr = paragraph._p.pPr
    num_pr = p_pr.numPr if p_pr is not None else None

    if num_pr is None:
        if style_name.startswith("List Bullet"):
            return ("bullet", "disc")
        if style_name.startswith("List Number"):
            return ("ordered", "decimal")
        return None

    num_id_el = num_pr.numId
    ilvl_el = num_pr.ilvl
    if num_id_el is None:
        return ("bullet", "disc")

    num_id = str(num_id_el.val)
    ilvl = str(ilvl_el.val) if ilvl_el is not None else "0"

    try:
        numbering_elm = doc.part.numbering_part.numbering_definitions._numbering
        abstract_id = None
        for num in numbering_elm.findall(qn("w:num")):
            if num.get(qn("w:numId")) == num_id:
                abs_ref = num.find(qn("w:abstractNumId"))
                if abs_ref is not None:
                    abstract_id = abs_ref.get(qn("w:val"))
                break
        if abstract_id is not None:
            for abs_num in numbering_elm.findall(qn("w:abstractNum")):
                if abs_num.get(qn("w:abstractNumId")) == abstract_id:
                    for lvl in abs_num.findall(qn("w:lvl")):
                        if lvl.get(qn("w:ilvl")) == ilvl:
                            num_fmt = lvl.find(qn("w:numFmt"))
                            fmt_val = num_fmt.get(qn("w:val")) if num_fmt is not None else None
                            if fmt_val in _ORDERED_NUMFMT_TO_STYLE:
                                return ("ordered", _ORDERED_NUMFMT_TO_STYLE[fmt_val])
                            lvl_text = lvl.find(qn("w:lvlText"))
                            txt_val = lvl_text.get(qn("w:val")) if lvl_text is not None else ""
                            return ("bullet", _BULLET_CHAR_TO_STYLE.get(txt_val or "", "disc"))
    except Exception:
        return ("bullet", "disc")

    if style_name.startswith("List Number"):
        return ("ordered", "decimal")
    return ("bullet", "disc")


def _strip_checkbox_prefix(inline: list[dict[str, Any]]) -> bool | None:
    """If inline content starts with a ballot-box prefix, strip it and return checked bool."""
    if not inline or inline[0].get("type") != "text":
        return None
    text = inline[0].get("text", "")
    if not isinstance(text, str):
        return None

    checked: bool | None = None
    remainder = text
    if text.startswith(_CHECKBOX_CHECKED):
        checked = True
        remainder = text[len(_CHECKBOX_CHECKED) :]
    elif text.startswith(_CHECKBOX_UNCHECKED):
        checked = False
        remainder = text[len(_CHECKBOX_UNCHECKED) :]

    if checked is None:
        return None

    if remainder.startswith(" "):
        remainder = remainder[1:]

    if remainder:
        inline[0] = {**inline[0], "text": remainder}
    else:
        inline.pop(0)
    return checked


def _format_line_height(value: float) -> str:
    rounded = round(value, 2)
    if abs(rounded - round(rounded)) < 1e-6:
        return f"{int(round(rounded))}.0"
    return f"{rounded:g}"


def _parse_line_height(value: object) -> float | None:
    if not isinstance(value, (str, int, float)):
        return None
    try:
        parsed = float(value)
    except ValueError:
        return None
    if 0.5 <= parsed <= 4.0:
        return parsed
    return None


def _parse_indent_pt(value: object) -> float | None:
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        return None
    val = float(value)
    if 0.0 < val <= 450.0:
        return val
    return None


def _format_indent_pt(pt_val: float) -> float | int:
    rounded = round(pt_val, 1)
    if abs(rounded - round(rounded)) < 0.05:
        return int(round(rounded))
    return rounded


MAX_DOCX_BYTES = 25 * 1024 * 1024
MAX_TEXT_BYTES = 2 * 1024 * 1024


def _format_spacing_pt(pt_val: float) -> str:
    rounded = round(pt_val, 1)
    if rounded <= 0.1:
        return "0pt"
    return f"{int(rounded)}pt" if float(rounded).is_integer() else f"{rounded}pt"


def _parse_spacing_pt(raw: object) -> float | None:
    if raw is None:
        return None
    if isinstance(raw, (int, float)) and not isinstance(raw, bool):
        val = float(raw)
        return val if 0.0 <= val <= 120.0 else None
    if isinstance(raw, str):
        cleaned = raw.strip().lower().removesuffix("pt").strip()
        try:
            val = float(cleaned)
        except ValueError:
            return None
        return val if 0.0 <= val <= 120.0 else None
    return None


def _is_horizontal_rule_paragraph(paragraph: Paragraph) -> bool:
    p_pr = paragraph._p.pPr
    if p_pr is None:
        return False
    p_bdr = p_pr.find(qn("w:pBdr"))
    if p_bdr is None:
        return False
    bottom = p_bdr.find(qn("w:bottom"))
    if bottom is None:
        return False
    val = (bottom.get(qn("w:val")) or "").strip().lower()
    return bool(val) and val not in ("none", "nil")


def _write_horizontal_rule(doc: Any) -> None:
    para = doc.add_paragraph()
    para.paragraph_format.space_before = Pt(6)
    para.paragraph_format.space_after = Pt(6)
    p_pr = para._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), "CBD5E1")
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def _paragraph_attrs(paragraph: Paragraph) -> dict[str, Any]:
    """Extract paragraph attributes supported by Deskforge Writer."""
    attrs: dict[str, Any] = {}
    align = _ALIGN_FROM_DOCX.get(paragraph.alignment) if paragraph.alignment is not None else None
    if align:
        attrs["textAlign"] = align

    fmt = paragraph.paragraph_format
    line_spacing = fmt.line_spacing
    if isinstance(line_spacing, (int, float)) and not isinstance(line_spacing, Length):
        if 0.5 <= float(line_spacing) <= 4.0:
            attrs["lineHeight"] = _format_line_height(float(line_spacing))
    elif isinstance(line_spacing, Length):
        base_pt = 11.0
        for r in paragraph.runs:
            if r.font.size is not None:
                base_pt = float(r.font.size.pt)
                break
        ratio = max(0.8, min(3.5, float(line_spacing.pt) / max(6.0, base_pt)))
        attrs["lineHeight"] = _format_line_height(ratio)

    if fmt.left_indent is not None and float(fmt.left_indent.pt) > 0.5:
        attrs["indentLeft"] = _format_indent_pt(float(fmt.left_indent.pt))
    if fmt.right_indent is not None and float(fmt.right_indent.pt) > 0.5:
        attrs["indentRight"] = _format_indent_pt(float(fmt.right_indent.pt))
    if fmt.first_line_indent is not None and float(fmt.first_line_indent.pt) > 0.5:
        attrs["indentFirstLine"] = _format_indent_pt(float(fmt.first_line_indent.pt))
    if fmt.space_before is not None:
        before_pt = float(fmt.space_before.pt)
        if 0.0 <= before_pt <= 120.0:
            attrs["spaceBefore"] = _format_spacing_pt(before_pt)
    if fmt.space_after is not None:
        after_pt = float(fmt.space_after.pt)
        if 0.0 <= after_pt <= 120.0:
            attrs["spaceAfter"] = _format_spacing_pt(after_pt)

    return attrs


def _read_paragraphs_into_blocks(doc: Any, paragraphs: list[Paragraph]) -> list[dict[str, Any]]:
    """Convert a sequence of python-docx paragraphs into TipTap blocks."""
    blocks: list[dict[str, Any]] = []
    active_list: dict[str, Any] | None = None
    active_list_sig: tuple[str, str] | None = None

    def flush_list() -> None:
        nonlocal active_list, active_list_sig
        if active_list is not None:
            blocks.append(active_list)
            active_list = None
            active_list_sig = None

    for paragraph in paragraphs:
        attrs = _paragraph_attrs(paragraph)
        inline, image_blocks, has_page_break = _extract_paragraph_content(
            paragraph, attrs.get("textAlign")
        )
        list_info = _detect_list_info(doc, paragraph)

        if has_page_break and not inline and not image_blocks and list_info is None:
            flush_list()
            blocks.append({"type": "pageBreak"})
            continue

        if not inline and not image_blocks and not has_page_break and list_info is None:
            if _is_horizontal_rule_paragraph(paragraph):
                flush_list()
                blocks.append({"type": "horizontalRule"})
                continue

        if image_blocks and not inline and list_info is None:
            flush_list()
            blocks.extend(image_blocks)
            if has_page_break:
                blocks.append({"type": "pageBreak"})
            continue

        if list_info is None:
            checked = _strip_checkbox_prefix(inline)
            if checked is not None:
                if active_list is None or active_list_sig != ("task", "task"):
                    flush_list()
                    active_list = {"type": "taskList", "content": []}
                    active_list_sig = ("task", "task")
                para_node: dict[str, Any] = {"type": "paragraph"}
                if attrs:
                    para_node["attrs"] = attrs
                if inline:
                    para_node["content"] = inline
                active_list["content"].append(
                    {
                        "type": "taskItem",
                        "attrs": {"checked": checked},
                        "content": [para_node],
                    }
                )
                continue

        if list_info is not None:
            list_kind, list_style = list_info
            if active_list is None or active_list_sig != list_info:
                flush_list()
                if list_kind == "ordered":
                    active_list = {
                        "type": "orderedList",
                        "attrs": {"numberStyle": list_style},
                        "content": [],
                    }
                else:
                    active_list = {
                        "type": "bulletList",
                        "attrs": {"bulletStyle": list_style},
                        "content": [],
                    }
                active_list_sig = list_info

            para_node = {"type": "paragraph"}
            if attrs:
                para_node["attrs"] = attrs
            if inline:
                para_node["content"] = inline
            active_list["content"].append({"type": "listItem", "content": [para_node]})
            continue

        flush_list()
        style_name = paragraph.style.name if paragraph.style and paragraph.style.name else ""
        heading_level = _HEADING_LEVELS.get(style_name)

        if style_name == "Quote":
            para_node: dict[str, Any] = {"type": "paragraph"}
            if attrs:
                para_node["attrs"] = attrs
            if inline:
                para_node["content"] = inline
            node: dict[str, Any] = {"type": "blockquote", "content": [para_node]}
        elif heading_level is not None:
            node = {
                "type": "heading",
                "attrs": {"level": heading_level, **attrs},
            }
            if inline:
                node["content"] = inline
        else:
            node = {"type": "paragraph"}
            if attrs:
                node["attrs"] = attrs
            if inline:
                node["content"] = inline

        blocks.append(node)
        if image_blocks:
            blocks.extend(image_blocks)
        if has_page_break:
            blocks.append({"type": "pageBreak"})

    flush_list()
    return blocks


def _read_table_width_px(table: Table) -> int | None:
    tbl_pr = table._tbl.tblPr
    if tbl_pr is None:
        return None
    tbl_w = tbl_pr.find(qn("w:tblW"))
    if tbl_w is None:
        return None
    w_type = tbl_w.get(qn("w:type"))
    w_val = tbl_w.get(qn("w:w"))
    if w_type == "dxa" and w_val and w_val.isdigit():
        px = round(int(w_val) / 15)
        if 120 <= px <= 700:
            return px
    return None


def _read_cell_shading(tc: Any) -> str | None:
    tc_pr = tc.tcPr
    if tc_pr is None:
        return None
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        return None
    fill = (shd.get(qn("w:fill")) or "").strip().lstrip("#")
    if re.fullmatch(r"[0-9a-fA-F]{6}", fill):
        return f"#{fill.lower()}"
    return None


def _read_table_block(doc: Any, table: Table) -> dict[str, Any]:
    """Convert a python-docx Table into a TipTap table JSON node."""
    row_nodes: list[dict[str, Any]] = []
    vmerge_owners: dict[int, dict[str, Any]] = {}

    for row_idx, row in enumerate(table.rows):
        tr_pr = row._tr.trPr
        is_header_row = (
            row_idx == 0 and tr_pr is not None and tr_pr.find(qn("w:tblHeader")) is not None
        )
        cell_type = "tableHeader" if is_header_row else "tableCell"
        cell_nodes: list[dict[str, Any]] = []
        col_cursor = 0

        for tc in row._tr.tc_lst:
            tc_pr = tc.tcPr
            grid_span = 1
            if tc_pr is not None:
                gs = tc_pr.find(qn("w:gridSpan"))
                if gs is not None:
                    raw_span = gs.get(qn("w:val"))
                    if raw_span and raw_span.isdigit() and int(raw_span) >= 1:
                        grid_span = int(raw_span)

            v_merge = tc_pr.find(qn("w:vMerge")) if tc_pr is not None else None
            if v_merge is not None:
                v_val = (v_merge.get(qn("w:val")) or "").strip().lower()
                if v_val != "restart":
                    owner = vmerge_owners.get(col_cursor)
                    if owner is not None:
                        owner_attrs = owner.setdefault("attrs", {})
                        owner_attrs["rowspan"] = int(owner_attrs.get("rowspan", 1)) + 1
                    col_cursor += grid_span
                    continue

            cell_obj = _Cell(tc, table)
            cell_blocks = _read_paragraphs_into_blocks(doc, list(cell_obj.paragraphs))
            if not cell_blocks:
                cell_blocks = [{"type": "paragraph"}]

            cell_attrs: dict[str, Any] = {}
            if grid_span > 1:
                cell_attrs["colspan"] = grid_span
            bg_color = _read_cell_shading(tc)
            if bg_color:
                cell_attrs["backgroundColor"] = bg_color

            cell_node: dict[str, Any] = {"type": cell_type, "content": cell_blocks}
            if cell_attrs:
                cell_node["attrs"] = cell_attrs
            cell_nodes.append(cell_node)

            if v_merge is not None and (v_merge.get(qn("w:val")) or "").strip().lower() == "restart":
                for c in range(col_cursor, col_cursor + grid_span):
                    vmerge_owners[c] = cell_node
            else:
                for c in range(col_cursor, col_cursor + grid_span):
                    vmerge_owners.pop(c, None)

            col_cursor += grid_span

        row_node: dict[str, Any] = {"type": "tableRow", "content": cell_nodes}
        if row.height is not None:
            height_px = round(float(row.height.pt) / 0.75)
            if 20 <= height_px <= 1200:
                row_node["attrs"] = {"rowHeightPx": height_px}
        row_nodes.append(row_node)

    table_node: dict[str, Any] = {"type": "table", "content": row_nodes}
    width_px = _read_table_width_px(table)
    if width_px is not None:
        table_node["attrs"] = {"tableWidthPx": width_px}
    return table_node


def _infer_paper_size(width_in: float, height_in: float) -> str:
    short_side = min(width_in, height_in)
    long_side = max(width_in, height_in)
    best_name = "A4"
    best_dist = float("inf")
    for name, (pw, ph) in _PAPER_DIMENSIONS_IN.items():
        dist = abs(short_side - pw) + abs(long_side - ph)
        if dist < best_dist:
            best_dist = dist
            best_name = name
    return best_name


def _read_page_setup(doc: Any) -> dict[str, Any]:
    if not doc.sections:
        return default_page_setup()
    section = doc.sections[0]
    width_in = float(section.page_width.inches) if section.page_width else 8.27
    height_in = float(section.page_height.inches) if section.page_height else 11.69
    orientation = (
        "landscape"
        if section.orientation == WD_ORIENT.LANDSCAPE or width_in > height_in
        else "portrait"
    )
    return {
        "paperSize": _infer_paper_size(width_in, height_in),
        "orientation": orientation,
        "marginTopIn": round(float(section.top_margin.inches), 2) if section.top_margin else 0.75,
        "marginBottomIn": (
            round(float(section.bottom_margin.inches), 2) if section.bottom_margin else 0.75
        ),
        "marginLeftIn": round(float(section.left_margin.inches), 2) if section.left_margin else 0.79,
        "marginRightIn": (
            round(float(section.right_margin.inches), 2) if section.right_margin else 0.79
        ),
    }


def _read_header_footer(doc: Any) -> dict[str, Any]:
    if not doc.sections:
        return default_header_footer()
    section = doc.sections[0]
    header_lines = [p.text for p in section.header.paragraphs if p.text.strip()]
    footer_lines = [p.text for p in section.footer.paragraphs if p.text.strip()]

    has_page_num = False
    footer_xml = section.footer._element
    for fld in footer_xml.findall(f".//{qn('w:fldSimple')}"):
        if "PAGE" in (fld.get(qn("w:instr")) or "").upper():
            has_page_num = True
            break
    if not has_page_num:
        for instr in footer_xml.findall(f".//{qn('w:instrText')}"):
            if "PAGE" in (instr.text or "").upper():
                has_page_num = True
                break

    return {
        "headerText": "\n".join(header_lines).strip(),
        "footerText": "\n".join(footer_lines).strip(),
        "showPageNumber": has_page_num,
    }


def read_docx(file_path: Path | str) -> dict[str, Any]:
    """Read a .docx file into a TipTap/ProseMirror JSON document."""
    path = Path(file_path)
    if not path.is_file():
        raise ValueError(f"File not found: {path}")

    size_bytes = path.stat().st_size
    if size_bytes > MAX_DOCX_BYTES:
        size_mb = size_bytes / (1024 * 1024)
        raise ValueError(
            f"File is too large ({size_mb:.1f} MB). Deskforge Writer supports .docx files up to 25 MB."
        )

    if not zipfile.is_zipfile(path):
        raise ValueError(
            "This file is not a valid Word (.docx) package. It may be corrupted or in an unsupported format."
        )

    doc = Document(str(path))
    blocks: list[dict[str, Any]] = []
    para_batch: list[Paragraph] = []

    def flush_paragraphs() -> None:
        if para_batch:
            blocks.extend(_read_paragraphs_into_blocks(doc, para_batch))
            para_batch.clear()

    for child in doc.element.body.iterchildren():
        if isinstance(child, CT_P):
            para_batch.append(Paragraph(child, doc))
        elif isinstance(child, CT_Tbl):
            flush_paragraphs()
            blocks.append(_read_table_block(doc, Table(child, doc)))

    flush_paragraphs()

    if not blocks:
        blocks = [{"type": "paragraph"}]
    return {
        "type": "doc",
        "content": blocks,
        "pageSetup": _read_page_setup(doc),
        "headerFooter": _read_header_footer(doc),
        "docDefaults": _extract_doc_defaults(doc),
    }


def read_plain_text_doc(file_path: Path | str) -> dict[str, Any]:
    """Read a .txt or .md file into a TipTap/ProseMirror JSON document."""
    path = Path(file_path)
    if not path.is_file():
        raise ValueError(f"File not found: {path}")

    size_bytes = path.stat().st_size
    if size_bytes > MAX_TEXT_BYTES:
        size_mb = size_bytes / (1024 * 1024)
        raise ValueError(
            f"Text file is too large ({size_mb:.1f} MB). Deskforge Writer supports .txt and .md files up to 2 MB."
        )

    raw_bytes = path.read_bytes()
    if b"\x00" in raw_bytes[:4096]:
        raise ValueError("This file appears to contain binary data rather than plain text.")

    text = raw_bytes.decode("utf-8-sig", errors="replace").replace("\r\n", "\n").replace("\r", "\n")
    is_markdown = path.suffix.lower() == ".md"
    blocks: list[dict[str, Any]] = []

    if is_markdown:
        for line in text.split("\n"):
            stripped = line.strip()
            if not stripped:
                blocks.append({"type": "paragraph"})
            elif stripped in ("---", "***", "___"):
                blocks.append({"type": "horizontalRule"})
            elif stripped.startswith("### "):
                blocks.append({
                    "type": "heading",
                    "attrs": {"level": 3},
                    "content": [{"type": "text", "text": stripped[4:]}],
                })
            elif stripped.startswith("## "):
                blocks.append({
                    "type": "heading",
                    "attrs": {"level": 2},
                    "content": [{"type": "text", "text": stripped[3:]}],
                })
            elif stripped.startswith("# "):
                blocks.append({
                    "type": "heading",
                    "attrs": {"level": 1},
                    "content": [{"type": "text", "text": stripped[2:]}],
                })
            elif stripped.startswith("> "):
                blocks.append({
                    "type": "blockquote",
                    "content": [{"type": "paragraph", "content": [{"type": "text", "text": stripped[2:]}]}],
                })
            else:
                blocks.append({"type": "paragraph", "content": [{"type": "text", "text": line}]})
    else:
        for line in text.split("\n"):
            if line:
                blocks.append({"type": "paragraph", "content": [{"type": "text", "text": line}]})
            else:
                blocks.append({"type": "paragraph"})

    if not blocks:
        blocks = [{"type": "paragraph"}]

    return {
        "type": "doc",
        "content": blocks,
        "pageSetup": default_page_setup(),
        "headerFooter": default_header_footer(),
    }


def _apply_paragraph_attrs(paragraph: Paragraph, attrs: dict[str, Any] | None) -> None:
    if not attrs:
        return
    align_key = attrs.get("textAlign")
    if isinstance(align_key, str) and align_key in _ALIGN_TO_DOCX:
        paragraph.alignment = _ALIGN_TO_DOCX[align_key]
    line_height = _parse_line_height(attrs.get("lineHeight"))
    if line_height is not None:
        paragraph.paragraph_format.line_spacing = line_height
    left_pt = _parse_indent_pt(attrs.get("indentLeft"))
    if left_pt is not None:
        paragraph.paragraph_format.left_indent = Pt(left_pt)
    right_pt = _parse_indent_pt(attrs.get("indentRight"))
    if right_pt is not None:
        paragraph.paragraph_format.right_indent = Pt(right_pt)
    first_line_pt = _parse_indent_pt(attrs.get("indentFirstLine"))
    if first_line_pt is not None:
        paragraph.paragraph_format.first_line_indent = Pt(first_line_pt)
    before_pt = _parse_spacing_pt(attrs.get("spaceBefore"))
    if before_pt is not None:
        paragraph.paragraph_format.space_before = Pt(before_pt)
    after_pt = _parse_spacing_pt(attrs.get("spaceAfter"))
    if after_pt is not None:
        paragraph.paragraph_format.space_after = Pt(after_pt)


def _apply_run_marks(
    run: Run,
    marks: list[Any],
    *,
    is_hyperlink: bool = False,
) -> None:
    has_explicit_color = False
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
        elif mark_type == "strike":
            run.font.strike = True
        elif mark_type == "subscript":
            run.font.subscript = True
        elif mark_type == "superscript":
            run.font.superscript = True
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
                has_explicit_color = True
        elif mark_type == "highlight":
            hl_raw = attrs.get("color")
            if isinstance(hl_raw, str):
                hl_index = _HIGHLIGHT_TO_DOCX.get(hl_raw.strip().lower(), WD_COLOR_INDEX.YELLOW)
                run.font.highlight_color = hl_index

    if is_hyperlink:
        if not has_explicit_color:
            run.font.color.rgb = RGBColor(0x1D, 0x5B, 0xD6)
        if run.underline is None:
            run.underline = True


def _extract_link_href(marks: list[Any]) -> str | None:
    for mark in marks:
        if isinstance(mark, dict) and mark.get("type") == "link":
            attrs = mark.get("attrs")
            if isinstance(attrs, dict) and isinstance(attrs.get("href"), str):
                href = attrs["href"].strip()
                if href:
                    return href
    return None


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

        marks = item.get("marks") or []
        link_href = _extract_link_href(marks)
        if link_href is not None:
            r_id = paragraph.part.relate_to(link_href, RT.HYPERLINK, is_external=True)
            r_el = OxmlElement("w:r")
            run = Run(r_el, paragraph)
            run.text = text_val
            _apply_run_marks(run, marks, is_hyperlink=True)

            hyperlink = OxmlElement("w:hyperlink")
            hyperlink.set(qn("r:id"), r_id)
            hyperlink.append(r_el)
            paragraph._p.append(hyperlink)
        else:
            run = paragraph.add_run(text_val)
            _apply_run_marks(run, marks)


def _create_list_num_id(doc: Any, *, num_fmt: str, lvl_text: str) -> int:
    """Create a dedicated OOXML abstractNum + num entry for a bullet or ordered list."""
    numbering = doc.part.numbering_part.numbering_definitions._numbering

    existing_abs = [
        int(el.get(qn("w:abstractNumId")))
        for el in numbering.findall(qn("w:abstractNum"))
        if el.get(qn("w:abstractNumId"), "").isdigit()
    ]
    existing_nums = [
        int(el.get(qn("w:numId")))
        for el in numbering.findall(qn("w:num"))
        if el.get(qn("w:numId"), "").isdigit()
    ]
    abs_id = max(existing_abs, default=0) + 1
    num_id = max(existing_nums, default=0) + 1

    abs_el = OxmlElement("w:abstractNum")
    abs_el.set(qn("w:abstractNumId"), str(abs_id))

    mlt = OxmlElement("w:multiLevelType")
    mlt.set(qn("w:val"), "singleLevel")
    abs_el.append(mlt)

    lvl = OxmlElement("w:lvl")
    lvl.set(qn("w:ilvl"), "0")

    start = OxmlElement("w:start")
    start.set(qn("w:val"), "1")
    lvl.append(start)

    fmt_el = OxmlElement("w:numFmt")
    fmt_el.set(qn("w:val"), num_fmt)
    lvl.append(fmt_el)

    txt_el = OxmlElement("w:lvlText")
    txt_el.set(qn("w:val"), lvl_text)
    lvl.append(txt_el)

    jc_el = OxmlElement("w:lvlJc")
    jc_el.set(qn("w:val"), "left")
    lvl.append(jc_el)

    p_pr = OxmlElement("w:pPr")
    ind = OxmlElement("w:ind")
    ind.set(qn("w:left"), "720")
    ind.set(qn("w:hanging"), "360")
    p_pr.append(ind)
    lvl.append(p_pr)

    abs_el.append(lvl)

    first_num = numbering.find(qn("w:num"))
    if first_num is not None:
        first_num.addprevious(abs_el)
    else:
        numbering.append(abs_el)

    num_el = OxmlElement("w:num")
    num_el.set(qn("w:numId"), str(num_id))
    abs_ref = OxmlElement("w:abstractNumId")
    abs_ref.set(qn("w:val"), str(abs_id))
    num_el.append(abs_ref)
    numbering.append(num_el)

    return num_id


def _attach_num_pr(paragraph: Paragraph, num_id: int, ilvl: int = 0) -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    num_pr = OxmlElement("w:numPr")
    ilvl_el = OxmlElement("w:ilvl")
    ilvl_el.set(qn("w:val"), str(ilvl))
    num_id_el = OxmlElement("w:numId")
    num_id_el.set(qn("w:val"), str(num_id))
    num_pr.append(ilvl_el)
    num_pr.append(num_id_el)
    p_pr.append(num_pr)


def _write_list_block(doc: Any, list_node: dict[str, Any], *, is_ordered: bool) -> None:
    attrs = list_node.get("attrs") if isinstance(list_node.get("attrs"), dict) else {}
    if is_ordered:
        style_key = str(attrs.get("numberStyle", "decimal"))
        num_fmt = _ORDERED_STYLE_TO_NUMFMT.get(style_key, "decimal")
        num_id = _create_list_num_id(doc, num_fmt=num_fmt, lvl_text="%1.")
    else:
        style_key = str(attrs.get("bulletStyle", "disc"))
        bullet_char = _BULLET_STYLE_TO_CHAR.get(style_key, "\u2022")
        num_id = _create_list_num_id(doc, num_fmt="bullet", lvl_text=bullet_char)

    for item in list_node.get("content") or []:
        if not isinstance(item, dict) or item.get("type") != "listItem":
            continue
        for child in item.get("content") or []:
            if not isinstance(child, dict):
                continue
            child_type = child.get("type")
            if child_type in ("paragraph", "heading"):
                para = doc.add_paragraph()
                _attach_num_pr(para, num_id)
                _apply_paragraph_attrs(para, child.get("attrs"))
                _write_inline_nodes(para, child.get("content"))
            elif child_type == "bulletList":
                _write_list_block(doc, child, is_ordered=False)
            elif child_type == "orderedList":
                _write_list_block(doc, child, is_ordered=True)
            elif child_type == "taskList":
                _write_task_list_block(doc, child)


def _write_task_list_block(doc: Any, list_node: dict[str, Any]) -> None:
    for item in list_node.get("content") or []:
        if not isinstance(item, dict) or item.get("type") != "taskItem":
            continue
        item_attrs = item.get("attrs") if isinstance(item.get("attrs"), dict) else {}
        checked = bool(item_attrs.get("checked", False))
        prefix = f"{_CHECKBOX_CHECKED if checked else _CHECKBOX_UNCHECKED} "

        for child_idx, child in enumerate(item.get("content") or []):
            if not isinstance(child, dict):
                continue
            child_type = child.get("type")
            if child_type in ("paragraph", "heading"):
                para = doc.add_paragraph()
                _apply_paragraph_attrs(para, child.get("attrs"))
                if child_idx == 0:
                    para.add_run(prefix)
                _write_inline_nodes(para, child.get("content"))
            elif child_type == "taskList":
                _write_task_list_block(doc, child)
            elif child_type == "bulletList":
                _write_list_block(doc, child, is_ordered=False)
            elif child_type == "orderedList":
                _write_list_block(doc, child, is_ordered=True)


def _extract_plain_text(node: dict[str, Any]) -> str:
    if node.get("type") == "text":
        return str(node.get("text", ""))
    parts = [
        _extract_plain_text(child)
        for child in (node.get("content") or [])
        if isinstance(child, dict)
    ]
    return "".join(parts)


def _apply_table_width_px(docx_table: Any, width_px: object, col_count: int) -> None:
    if not isinstance(width_px, (int, float)) or isinstance(width_px, bool):
        return
    px = float(width_px)
    if not (120.0 <= px <= 700.0):
        return

    docx_table.autofit = False
    width_pt = px * 0.75
    tbl_pr = docx_table._tbl.tblPr
    if tbl_pr is not None:
        tbl_w = tbl_pr.find(qn("w:tblW"))
        if tbl_w is None:
            tbl_w = OxmlElement("w:tblW")
            tbl_pr.append(tbl_w)
        tbl_w.set(qn("w:w"), str(int(round(width_pt * 20))))
        tbl_w.set(qn("w:type"), "dxa")

    per_col_pt = width_pt / max(1, col_count)
    for col in docx_table.columns:
        col.width = Pt(per_col_pt)


def _apply_cell_shading(docx_cell: Any, raw_color: object) -> None:
    if not isinstance(raw_color, str):
        return
    hex_str = raw_color.strip().lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", hex_str):
        return
    tc_pr = docx_cell._tc.get_or_add_tcPr()
    existing = tc_pr.find(qn("w:shd"))
    if existing is not None:
        tc_pr.remove(existing)
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_str.upper())
    tc_pr.append(shd)


def _write_table_block(doc: Any, table_node: dict[str, Any]) -> None:
    """Write a TipTap table JSON node into the python-docx document."""
    rows = [
        row
        for row in (table_node.get("content") or [])
        if isinstance(row, dict) and row.get("type") == "tableRow"
    ]
    if not rows:
        return

    occupied: set[tuple[int, int]] = set()
    placements: list[tuple[int, int, int, int, dict[str, Any]]] = []
    col_count = 0

    for r_idx, row_node in enumerate(rows):
        cells = [
            cell
            for cell in (row_node.get("content") or [])
            if isinstance(cell, dict) and cell.get("type") in ("tableCell", "tableHeader")
        ]
        c_cursor = 0
        for cell_node in cells:
            while (r_idx, c_cursor) in occupied:
                c_cursor += 1
            attrs = cell_node.get("attrs") if isinstance(cell_node.get("attrs"), dict) else {}
            colspan = attrs.get("colspan", 1)
            rowspan = attrs.get("rowspan", 1)
            colspan = int(colspan) if isinstance(colspan, (int, float)) and colspan >= 1 else 1
            rowspan = int(rowspan) if isinstance(rowspan, (int, float)) and rowspan >= 1 else 1
            rowspan = min(rowspan, len(rows) - r_idx)

            for rr in range(r_idx, r_idx + rowspan):
                for cc in range(c_cursor, c_cursor + colspan):
                    occupied.add((rr, cc))
            col_count = max(col_count, c_cursor + colspan)
            placements.append((r_idx, c_cursor, rowspan, colspan, cell_node))
            c_cursor += colspan

    if col_count == 0:
        return

    docx_table = doc.add_table(rows=len(rows), cols=col_count)
    docx_table.style = "Table Grid"

    table_attrs = table_node.get("attrs") if isinstance(table_node.get("attrs"), dict) else {}
    _apply_table_width_px(docx_table, table_attrs.get("tableWidthPx"), col_count)

    for r_idx, row_node in enumerate(rows):
        docx_row = docx_table.rows[r_idx]
        row_attrs = row_node.get("attrs") if isinstance(row_node.get("attrs"), dict) else {}
        row_height_px = row_attrs.get("rowHeightPx")
        if isinstance(row_height_px, (int, float)) and not isinstance(row_height_px, bool):
            if 20.0 <= float(row_height_px) <= 1200.0:
                docx_row.height = Pt(float(row_height_px) * 0.75)

        cells = [
            cell
            for cell in (row_node.get("content") or [])
            if isinstance(cell, dict) and cell.get("type") in ("tableCell", "tableHeader")
        ]
        if r_idx == 0 and cells and all(c.get("type") == "tableHeader" for c in cells):
            tr_pr = docx_row._tr.get_or_add_trPr()
            tr_pr.append(OxmlElement("w:tblHeader"))

    for r_idx, c_idx, _rowspan, _colspan, cell_node in placements:
        docx_cell = docx_table.cell(r_idx, c_idx)
        cell_attrs = cell_node.get("attrs") if isinstance(cell_node.get("attrs"), dict) else {}
        _apply_cell_shading(docx_cell, cell_attrs.get("backgroundColor"))

        cell_blocks = [b for b in (cell_node.get("content") or []) if isinstance(b, dict)]
        if not cell_blocks:
            continue

        used_initial = False
        for block in cell_blocks:
            block_type = block.get("type")
            attrs = block.get("attrs") if isinstance(block.get("attrs"), dict) else {}
            if block_type in ("paragraph", "heading"):
                para = docx_cell.paragraphs[0] if not used_initial else docx_cell.add_paragraph()
                used_initial = True
                _apply_paragraph_attrs(para, attrs)
                _write_inline_nodes(para, block.get("content"))
            else:
                fallback_text = _extract_plain_text(block)
                if fallback_text:
                    para = docx_cell.paragraphs[0] if not used_initial else docx_cell.add_paragraph()
                    used_initial = True
                    para.add_run(fallback_text)

    for r_idx, c_idx, rowspan, colspan, _cell_node in placements:
        if rowspan > 1 or colspan > 1:
            end_r = min(len(rows) - 1, r_idx + rowspan - 1)
            end_c = min(col_count - 1, c_idx + colspan - 1)
            docx_table.cell(r_idx, c_idx).merge(docx_table.cell(end_r, end_c))


def _write_image_block(doc: Any, image_node: dict[str, Any]) -> None:
    """Embed a richImage block into the python-docx document."""
    attrs = image_node.get("attrs") if isinstance(image_node.get("attrs"), dict) else {}
    img_bytes = _decode_image_data_url(attrs.get("exportSrc") or attrs.get("src"))
    if not img_bytes:
        return

    para = doc.add_paragraph()
    align_key = attrs.get("align")
    if isinstance(align_key, str) and align_key in _ALIGN_TO_DOCX:
        para.alignment = _ALIGN_TO_DOCX[align_key]
    else:
        para.alignment = WD_ALIGN_PARAGRAPH.CENTER

    raw_width = attrs.get("widthPx")
    width_px = float(raw_width) if isinstance(raw_width, (int, float)) else 360.0
    width_px = min(640.0, max(48.0, width_px))

    raw_height = attrs.get("heightPx")
    height_px = (
        min(900.0, max(32.0, float(raw_height)))
        if isinstance(raw_height, (int, float)) and raw_height > 0
        else None
    )

    run = para.add_run()
    pic_kwargs: dict[str, Any] = {"width": Pt(width_px * 0.75)}
    if height_px is not None and attrs.get("fitMode") == "cover":
        pic_kwargs["height"] = Pt(height_px * 0.75)
    run.add_picture(io.BytesIO(img_bytes), **pic_kwargs)

    doc_pr = run._r.find(f".//{qn('wp:docPr')}")
    if doc_pr is not None:
        alt = attrs.get("alt")
        if isinstance(alt, str) and alt:
            doc_pr.set("descr", alt)
        meta: dict[str, Any] = {}
        placement = attrs.get("placement")
        if placement in ("inline", "cover", "background"):
            meta["placement"] = placement
        bg_opacity = attrs.get("bgOpacity")
        if isinstance(bg_opacity, (int, float)):
            meta["bgOpacity"] = round(float(bg_opacity), 2)
        if meta:
            doc_pr.set("title", _DESKFORGE_IMG_META_PREFIX + json.dumps(meta))


def _clamp_margin(value: object, default: float) -> float:
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        return default
    return min(2.5, max(0.25, float(value)))


def _apply_page_setup(doc: Any, page_setup: object) -> None:
    if not isinstance(page_setup, dict) or not doc.sections:
        return
    section = doc.sections[0]
    paper = page_setup.get("paperSize")
    base_w, base_h = _PAPER_DIMENSIONS_IN.get(
        str(paper) if paper else "A4",
        _PAPER_DIMENSIONS_IN["A4"],
    )
    orientation = page_setup.get("orientation")
    if orientation == "landscape":
        section.orientation = WD_ORIENT.LANDSCAPE
        section.page_width = Inches(base_h)
        section.page_height = Inches(base_w)
    else:
        section.orientation = WD_ORIENT.PORTRAIT
        section.page_width = Inches(base_w)
        section.page_height = Inches(base_h)

    section.top_margin = Inches(_clamp_margin(page_setup.get("marginTopIn"), 0.75))
    section.bottom_margin = Inches(_clamp_margin(page_setup.get("marginBottomIn"), 0.75))
    section.left_margin = Inches(_clamp_margin(page_setup.get("marginLeftIn"), 0.79))
    section.right_margin = Inches(_clamp_margin(page_setup.get("marginRightIn"), 0.79))


def _apply_header_footer(doc: Any, header_footer: object) -> None:
    if not isinstance(header_footer, dict) or not doc.sections:
        return
    section = doc.sections[0]

    header_text = str(header_footer.get("headerText") or "").strip()
    if header_text:
        section.header.is_linked_to_previous = False
        header_para = section.header.paragraphs[0]
        header_para.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        run = header_para.add_run(header_text)
        run.font.size = Pt(9.5)
        run.font.color.rgb = RGBColor(0x5A, 0x64, 0x75)

    footer_text = str(header_footer.get("footerText") or "").strip()
    show_page_num = bool(header_footer.get("showPageNumber", False))
    if footer_text or show_page_num:
        section.footer.is_linked_to_previous = False
        footer_para = section.footer.paragraphs[0]
        footer_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        if footer_text:
            run = footer_para.add_run(footer_text + ("   |   Page " if show_page_num else ""))
            run.font.size = Pt(9.5)
            run.font.color.rgb = RGBColor(0x5A, 0x64, 0x75)
        elif show_page_num:
            run = footer_para.add_run("Page ")
            run.font.size = Pt(9.5)
            run.font.color.rgb = RGBColor(0x5A, 0x64, 0x75)

        if show_page_num:
            fld = OxmlElement("w:fldSimple")
            fld.set(qn("w:instr"), "PAGE")
            footer_para._p.append(fld)


def _write_blockquote_block(doc: Any, quote_node: dict[str, Any]) -> None:
    children = [c for c in (quote_node.get("content") or []) if isinstance(c, dict)]
    if not children:
        doc.add_paragraph(style="Quote")
        return
    for child in children:
        if child.get("type") in ("paragraph", "heading"):
            para = doc.add_paragraph(style="Quote")
            _apply_paragraph_attrs(para, child.get("attrs"))
            _write_inline_nodes(para, child.get("content"))
        else:
            fallback = _extract_plain_text(child)
            if fallback:
                doc.add_paragraph(fallback, style="Quote")


def write_docx(doc_json: dict[str, Any], target_path: Path | str) -> Path:
    """Write a TipTap/ProseMirror JSON document atomically to a .docx file."""
    target = Path(target_path)
    target.parent.mkdir(parents=True, exist_ok=True)

    doc = Document()
    if isinstance(doc_json, dict):
        defaults = doc_json.get("docDefaults")
        if isinstance(defaults, dict):
            try:
                normal = doc.styles["Normal"]
                if isinstance(defaults.get("fontFamily"), str) and defaults["fontFamily"]:
                    normal.font.name = defaults["fontFamily"]
                if isinstance(defaults.get("fontSizePt"), (int, float)):
                    normal.font.size = Pt(float(defaults["fontSizePt"]))
                if isinstance(defaults.get("lineHeight"), (int, float)):
                    normal.paragraph_format.line_spacing = float(defaults["lineHeight"])
                if isinstance(defaults.get("spaceAfterPt"), (int, float)):
                    normal.paragraph_format.space_after = Pt(float(defaults["spaceAfterPt"]))
            except Exception:
                pass
        _apply_page_setup(doc, doc_json.get("pageSetup"))
        _apply_header_footer(doc, doc_json.get("headerFooter"))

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
                _apply_paragraph_attrs(para, attrs)
                _write_inline_nodes(para, block.get("content"))
            elif block_type == "paragraph":
                para = doc.add_paragraph()
                _apply_paragraph_attrs(para, attrs)
                _write_inline_nodes(para, block.get("content"))
            elif block_type == "blockquote":
                _write_blockquote_block(doc, block)
            elif block_type == "pageBreak":
                doc.add_page_break()
            elif block_type == "horizontalRule":
                _write_horizontal_rule(doc)
            elif block_type == "bulletList":
                _write_list_block(doc, block, is_ordered=False)
            elif block_type == "orderedList":
                _write_list_block(doc, block, is_ordered=True)
            elif block_type == "taskList":
                _write_task_list_block(doc, block)
            elif block_type == "table":
                _write_table_block(doc, block)
            elif block_type == "richImage":
                _write_image_block(doc, block)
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
