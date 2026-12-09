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


def test_read_pptx_rejects_missing_and_oversized_files(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        read_pptx(tmp_path / "missing.pptx")

    huge = tmp_path / "huge.pptx"
    with huge.open("wb") as handle:
        handle.truncate(MAX_PPTX_BYTES + 1)
    with pytest.raises(ValueError, match="safety limit"):
        read_pptx(huge)
