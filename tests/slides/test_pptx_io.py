from __future__ import annotations

import base64
from pathlib import Path

import pytest

from deskforge_slides.pptx_io import MAX_PPTX_BYTES, read_pptx, write_pptx

# Valid 1x1 blue PNG pixel for embedded image roundtrip verification
_TINY_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC"
)


def test_pptx_roundtrip_text_shapes_image_and_notes(tmp_path: Path) -> None:
    target = tmp_path / "demo.pptx"
    deck = {
        "width": 960,
        "height": 540,
        "activeSlideIndex": 0,
        "slides": [
            {
                "id": "s1",
                "background": "#f8fafc",
                "notes": "Remember to pause after the metrics slide.",
                "elements": [
                    {
                        "id": "e_txt",
                        "type": "text",
                        "x": 64,
                        "y": 48,
                        "w": 800,
                        "h": 90,
                        "text": "Q4 Launch Review\nRevenue up 42%",
                        "fontFamily": "Inter",
                        "fontSize": 28,
                        "bold": True,
                        "italic": True,
                        "underline": False,
                        "color": "#1d5bd6",
                        "align": "center",
                        "listStyle": "bullet",
                    },
                    {
                        "id": "e_shp",
                        "type": "shape",
                        "shapeKind": "ellipse",
                        "x": 100,
                        "y": 180,
                        "w": 180,
                        "h": 140,
                        "text": "Milestone",
                        "fontFamily": "Inter",
                        "fontSize": 16,
                        "bold": True,
                        "italic": False,
                        "underline": False,
                        "color": "#1e3a8a",
                        "align": "center",
                        "listStyle": "none",
                        "fill": "#dbeafe",
                        "stroke": "#1d5bd6",
                        "strokeWidth": 2,
                    },
                    {
                        "id": "e_img",
                        "type": "image",
                        "x": 360,
                        "y": 180,
                        "w": 220,
                        "h": 160,
                        "src": f"data:image/png;base64,{_TINY_PNG_B64}",
                        "alt": "pixel.png",
                    },
                ],
            }
        ],
    }

    written = write_pptx(deck, target)
    assert written == target.resolve()
    assert target.is_file()

    loaded = read_pptx(target)
    assert len(loaded["slides"]) == 1
    slide = loaded["slides"][0]
    assert slide["background"] == "#f8fafc"
    assert "Remember to pause" in slide["notes"]

    types = [el["type"] for el in slide["elements"]]
    assert "text" in types
    assert "shape" in types
    assert "image" in types

    txt = next(el for el in slide["elements"] if el["type"] == "text")
    assert "Q4 Launch Review" in txt["text"]
    assert txt["bold"] is True
    assert txt["color"] == "#1d5bd6"

    shp = next(el for el in slide["elements"] if el["type"] == "shape")
    assert shp["shapeKind"] == "ellipse"
    assert shp["fill"] == "#dbeafe"

    img = next(el for el in slide["elements"] if el["type"] == "image")
    assert img["src"].startswith("data:image/")
    raw_b64 = img["src"].split(",", 1)[1]
    assert len(base64.b64decode(raw_b64)) > 0


def test_pptx_roundtrip_tables_shapes_rotation_valign_and_footer(tmp_path: Path) -> None:
    from pptx import Presentation
    from pptx.util import Inches

    target = tmp_path / "rich.pptx"
    deck = {
        "width": 960,
        "height": 540,
        "activeSlideIndex": 0,
        "footer": {"showSlideNumber": True, "text": "Deskforge Confidential", "color": "#475569"},
        "slides": [
            {
                "id": "s1",
                "background": "#ffffff",
                "notes": "",
                "elements": [
                    {
                        "id": "t_middle",
                        "type": "text",
                        "x": 50,
                        "y": 40,
                        "w": 400,
                        "h": 80,
                        "rotation": 15,
                        "text": "Centered Vertically\nSecond Bullet",
                        "fontFamily": "Inter",
                        "fontSize": 20,
                        "bold": False,
                        "italic": False,
                        "underline": False,
                        "color": "#0f172a",
                        "align": "left",
                        "valign": "middle",
                        "listStyle": "bullet",
                    },
                    {
                        "id": "shp_arrow",
                        "type": "shape",
                        "shapeKind": "arrow",
                        "x": 480,
                        "y": 50,
                        "w": 180,
                        "h": 70,
                        "rotation": 0,
                        "text": "Next",
                        "fontFamily": "Inter",
                        "fontSize": 14,
                        "bold": True,
                        "italic": False,
                        "underline": False,
                        "color": "#ffffff",
                        "align": "center",
                        "valign": "middle",
                        "listStyle": "none",
                        "fill": "#1d5bd6",
                        "stroke": "#1e3a8a",
                        "strokeWidth": 2,
                    },
                    {
                        "id": "shp_line",
                        "type": "shape",
                        "shapeKind": "line",
                        "x": 50,
                        "y": 150,
                        "w": 600,
                        "h": 20,
                        "text": "",
                        "fontFamily": "Inter",
                        "fontSize": 14,
                        "bold": False,
                        "italic": False,
                        "underline": False,
                        "color": "#111827",
                        "align": "center",
                        "listStyle": "none",
                        "fill": "",
                        "stroke": "#ea580c",
                        "strokeWidth": 3,
                    },
                    {
                        "id": "tbl_1",
                        "type": "table",
                        "x": 60,
                        "y": 200,
                        "w": 640,
                        "h": 180,
                        "rows": [["Metric", "Value"], ["Latency", "12ms"]],
                        "headerRow": True,
                        "headerFill": "#cbd5e1",
                        "fill": "#ffffff",
                        "stroke": "#94a3b8",
                        "color": "#111827",
                        "fontSize": 14,
                    },
                ],
            }
        ],
    }

    write_pptx(deck, target)
    loaded = read_pptx(target)
    els = loaded["slides"][0]["elements"]

    txt = next(el for el in els if el["type"] == "text" and "Centered Vertically" in el["text"])
    assert txt["valign"] == "middle"
    assert txt["listStyle"] == "bullet"
    assert txt["rotation"] == pytest.approx(15.0, abs=0.5)

    arrow = next(el for el in els if el["type"] == "shape" and el["shapeKind"] == "arrow")
    assert arrow["fill"] == "#1d5bd6"

    line = next(el for el in els if el["type"] == "shape" and el["shapeKind"] == "line")
    assert line["stroke"] == "#ea580c"

    tbl = next(el for el in els if el["type"] == "table")
    assert tbl["rows"] == [["Metric", "Value"], ["Latency", "12ms"]]

    footer_box = next(el for el in els if el["type"] == "text" and "Deskforge Confidential" in el["text"])
    assert "1" in footer_box["text"]

    # Also verify GroupShape flattening
    grouped_path = tmp_path / "grouped.pptx"
    prs = Presentation()
    s = prs.slides.add_slide(prs.slide_layouts[6])
    grp = s.shapes.add_group_shape()
    tb = grp.shapes.add_textbox(Inches(1), Inches(1), Inches(3), Inches(1))
    tb.text_frame.text = "Inside Group"
    prs.save(str(grouped_path))

    grouped_loaded = read_pptx(grouped_path)
    assert any("Inside Group" in el.get("text", "") for el in grouped_loaded["slides"][0]["elements"])


def test_pptx_rich_runs_padding_aspect_ratio_and_layout_background(tmp_path: Path) -> None:
    from pptx import Presentation
    from pptx.dml.color import RGBColor
    from pptx.util import Inches, Pt

    prs = Presentation()
    prs.slide_width = Inches(10)
    prs.slide_height = Inches(7.5)
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    # Simulate template background card on slide_layout (LayoutShapes lacks add_shape)
    from copy import deepcopy

    tmp_bg = slide.shapes.add_shape(1, Inches(0), Inches(0), Inches(10), Inches(7.5))
    tmp_bg.fill.solid()
    tmp_bg.fill.fore_color.rgb = RGBColor(0xEB, 0xF4, 0xF3)
    slide.slide_layout.shapes._spTree.append(deepcopy(tmp_bg._element))
    tmp_bg._element.getparent().remove(tmp_bg._element)

    tb = slide.shapes.add_textbox(Inches(0.5), Inches(0.5), Inches(8), Inches(2))
    tb.text_frame.margin_left = 0
    tb.text_frame.margin_top = 0
    p1 = tb.text_frame.paragraphs[0]
    r1 = p1.add_run()
    r1.text = "Big Title"
    r1.font.size = Pt(28)
    r1.font.bold = True
    r1.font.color.rgb = RGBColor(0x1D, 0x5B, 0xD6)

    p2 = tb.text_frame.add_paragraph()
    r2 = p2.add_run()
    r2.text = "Small body line"
    r2.font.size = Pt(14)
    r2.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

    target = tmp_path / "four_by_three.pptx"
    prs.save(str(target))

    loaded = read_pptx(target)
    assert loaded["width"] == 720
    assert loaded["height"] == 540
    assert loaded["slides"][0]["background"] == "#ebf4f3"

    el = loaded["slides"][0]["elements"][0]
    assert el["padding"]["l"] == 0
    assert el["padding"]["t"] == 0
    assert len(el["richParagraphs"]) == 2
    assert el["richParagraphs"][0]["runs"][0]["fontSize"] == 28
    assert el["richParagraphs"][0]["runs"][0]["color"] == "#1d5bd6"
    assert el["richParagraphs"][1]["runs"][0]["fontSize"] == 14
    assert el["richParagraphs"][1]["runs"][0]["color"] == "#334155"

    out_path = tmp_path / "four_by_three_roundtrip.pptx"
    write_pptx(loaded, out_path)
    reloaded = read_pptx(out_path)
    assert reloaded["width"] == 720
    assert reloaded["height"] == 540
    assert len(reloaded["slides"][0]["elements"][0]["richParagraphs"]) == 2


def test_read_pptx_rejects_missing_and_oversized_files(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        read_pptx(tmp_path / "missing.pptx")

    huge = tmp_path / "huge.pptx"
    with huge.open("wb") as handle:
        handle.truncate(MAX_PPTX_BYTES + 1)
    with pytest.raises(ValueError, match="safety limit"):
        read_pptx(huge)
