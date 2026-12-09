"""Built-in offline starter presentation templates for Deskforge Slides."""

from __future__ import annotations

from typing import Any

from deskforge_slides.pptx_io import CANVAS_HEIGHT, CANVAS_WIDTH, make_blank_slide

TEMPLATE_CATALOG: list[dict[str, str]] = [
    {
        "id": "blank",
        "name": "Blank Presentation",
        "description": "Clean 16:9 title slide ready to customize.",
    },
    {
        "id": "pitch",
        "name": "Pitch Deck",
        "description": "4-slide deck covering overview, problem, traction, and roadmap.",
    },
    {
        "id": "status",
        "name": "Project Update",
        "description": "Weekly team status slides with milestones and blockers.",
    },
]


def list_templates() -> list[dict[str, str]]:
    """Return metadata for built-in Deskforge Slides starter decks."""
    return [dict(item) for item in TEMPLATE_CATALOG]


def _text(
    el_id: str,
    x: int,
    y: int,
    w: int,
    h: int,
    text: str,
    *,
    size: int = 18,
    bold: bool = False,
    color: str = "#111827",
    align: str = "left",
    list_style: str = "none",
) -> dict[str, Any]:
    return {
        "id": el_id,
        "type": "text",
        "x": x,
        "y": y,
        "w": w,
        "h": h,
        "text": text,
        "fontFamily": "Inter",
        "fontSize": size,
        "bold": bold,
        "italic": False,
        "underline": False,
        "color": color,
        "align": align,
        "listStyle": list_style,
    }


def _shape(
    el_id: str,
    x: int,
    y: int,
    w: int,
    h: int,
    *,
    kind: str = "rounded",
    fill: str = "#eff6ff",
    stroke: str = "#1d5bd6",
    stroke_w: int = 2,
    text: str = "",
    text_color: str = "#1e3a8a",
    size: int = 16,
    bold: bool = False,
) -> dict[str, Any]:
    return {
        "id": el_id,
        "type": "shape",
        "shapeKind": kind,
        "x": x,
        "y": y,
        "w": w,
        "h": h,
        "text": text,
        "fontFamily": "Inter",
        "fontSize": size,
        "bold": bold,
        "italic": False,
        "underline": False,
        "color": text_color,
        "align": "center",
        "listStyle": "none",
        "fill": fill,
        "stroke": stroke,
        "strokeWidth": stroke_w,
    }


def get_template_deck(template_id: str) -> dict[str, Any]:
    """Return an editable presentation deck for the given template ID."""
    if template_id == "pitch":
        slides = [
            {
                "id": "pitch_1",
                "background": "#0f172a",
                "notes": "Introduce product vision and target audience in under 45 seconds.",
                "elements": [
                    _shape("p1_pill", 72, 92, 168, 36, kind="rounded", fill="#1d4ed8", stroke="#1d4ed8", stroke_w=0, text="PRODUCT OVERVIEW", text_color="#ffffff", size=12, bold=True),
                    _text("p1_title", 72, 152, 816, 110, "Deskforge Offline Suite", size=44, bold=True, color="#f8fafc"),
                    _text("p1_sub", 72, 266, 760, 72, "Private, local-first documents, spreadsheets, and presentations for Linux teams.", size=20, color="#cbd5e1"),
                ],
            },
            {
                "id": "pitch_2",
                "background": "#ffffff",
                "notes": "Highlight the pain point and why local-first solves it cleanly.",
                "elements": [
                    _text("p2_title", 64, 48, 832, 54, "Problem & Solution", size=30, bold=True),
                    _shape("p2_box1", 64, 130, 396, 320, fill="#fef2f2", stroke="#ef4444", stroke_w=2),
                    _text("p2_b1_t", 88, 152, 348, 38, "The Challenge", size=20, bold=True, color="#b91c1c"),
                    _text("p2_b1_c", 88, 202, 348, 210, "Cloud suites force subscriptions\nSlow web editors on large files\nSensitive drafts stored remotely", size=16, color="#374151", list_style="bullet"),
                    _shape("p2_box2", 496, 130, 400, 320, fill="#eff6ff", stroke="#1d5bd6", stroke_w=2),
                    _text("p2_b2_t", 520, 152, 352, 38, "Our Approach", size=20, bold=True, color="#1d4ed8"),
                    _text("p2_b2_c", 520, 202, 352, 210, "100% local files & crash recovery\nNative speed on 1M+ rows\nStandard DOCX, XLSX, PPTX & PDF", size=16, color="#1f2937", list_style="bullet"),
                ],
            },
            {
                "id": "pitch_3",
                "background": "#ffffff",
                "notes": "Review key metrics and adoption milestones.",
                "elements": [
                    _text("p3_title", 64, 48, 832, 54, "Key Metrics", size=30, bold=True),
                    _shape("p3_m1", 64, 150, 256, 170, fill="#eff6ff", stroke="#1d5bd6", stroke_w=2, text="1M+ Rows\nStreamed locally", size=22, bold=True),
                    _shape("p3_m2", 352, 150, 256, 170, fill="#ecfdf5", stroke="#16a34a", stroke_w=2, text="0 Cloud Sync\nStrict offline privacy", text_color="#166534", size=22, bold=True),
                    _shape("p3_m3", 640, 150, 256, 170, fill="#fff7ed", stroke="#ea580c", stroke_w=2, text="3 Apps\nWriter · Sheets · Slides", text_color="#9a3412", size=22, bold=True),
                ],
            },
            {
                "id": "pitch_4",
                "background": "#ffffff",
                "notes": "Outline immediate next steps and Q&A.",
                "elements": [
                    _text("p4_title", 64, 48, 832, 54, "Next Milestones", size=30, bold=True),
                    _text("p4_list", 72, 136, 800, 280, "Launch Deskforge Slides (.pptx + PDF export)\nBundle Writer, Sheets, Slides, and Home in Snap Store\nPublish automated GitHub release builds", size=20, color="#1f2937", list_style="number"),
                ],
            },
        ]
        return {"width": CANVAS_WIDTH, "height": CANVAS_HEIGHT, "activeSlideIndex": 0, "slides": slides}

    if template_id == "status":
        slides = [
            {
                "id": "st_1",
                "background": "#f8fafc",
                "notes": "Open weekly update and state overall delivery health.",
                "elements": [
                    _text("s1_title", 72, 160, 816, 72, "Weekly Project Status", size=38, bold=True),
                    _text("s1_sub", 72, 246, 816, 48, "Milestones, Progress & Upcoming Decisions", size=18, color="#475569"),
                    _shape("s1_badge", 72, 326, 200, 44, fill="#dcfce7", stroke="#16a34a", stroke_w=2, text="Status: On Track", text_color="#166534", size=15, bold=True),
                ],
            },
            {
                "id": "st_2",
                "background": "#ffffff",
                "notes": "Walk through completed deliverables and blockers.",
                "elements": [
                    _text("s2_title", 64, 48, 832, 54, "Completed & In Progress", size=28, bold=True),
                    _shape("s2_left", 64, 128, 396, 330, fill="#f8fafc", stroke="#cbd5e1", stroke_w=1),
                    _text("s2_lt", 84, 148, 356, 36, "Shipped This Week", size=18, bold=True, color="#15803d"),
                    _text("s2_lc", 84, 194, 356, 220, "Large workbook SQLite streaming\nLight theme & header layering fix\nGTK close confirmation fix", size=16, color="#334155", list_style="bullet"),
                    _shape("s2_right", 496, 128, 400, 330, fill="#f8fafc", stroke="#cbd5e1", stroke_w=1),
                    _text("s2_rt", 516, 148, 360, 36, "Up Next", size=18, bold=True, color="#1d5bd6"),
                    _text("s2_rc", 516, 194, 360, 220, "Deskforge Slides PPTX editor\nFullscreen presentation mode\nUbuntu Snap v1.1 release", size=16, color="#334155", list_style="bullet"),
                ],
            },
        ]
        return {"width": CANVAS_WIDTH, "height": CANVAS_HEIGHT, "activeSlideIndex": 0, "slides": slides}

    return {"width": CANVAS_WIDTH, "height": CANVAS_HEIGHT, "activeSlideIndex": 0, "slides": [make_blank_slide("slide_1")]}
