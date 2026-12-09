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
        "description": "5-slide investor deck with gradient cover, traction KPIs, and financials table.",
    },
    {
        "id": "status",
        "name": "Project Update",
        "description": "Weekly status report with milestone health table, wins, and blockers.",
    },
    {
        "id": "qbr",
        "name": "Quarterly Business Review",
        "description": "Executive QBR with regional performance table, KPIs, and next-quarter priorities.",
    },
    {
        "id": "lecture",
        "name": "Course & Lecture",
        "description": "Educational deck with objectives, structured concepts, and comparison matrix.",
    },
    {
        "id": "product_launch",
        "name": "Product Launch Keynote",
        "description": "Modern launch deck with feature breakdown, pricing tiers table, and rollout plan.",
    },
    {
        "id": "case_study",
        "name": "Customer Case Study",
        "description": "Client spotlight with challenge, implementation, and measurable outcome metrics.",
    },
    {
        "id": "workshop",
        "name": "Team Workshop & Retro",
        "description": "Collaborative 3-column retro board and prioritized action-owner schedule.",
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
    italic: bool = False,
    color: str = "#111827",
    align: str = "left",
    valign: str = "top",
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
        "italic": italic,
        "underline": False,
        "color": color,
        "align": align,
        "valign": valign,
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
    valign: str = "middle",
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
        "valign": valign,
        "listStyle": "none",
        "fill": fill,
        "stroke": stroke,
        "strokeWidth": stroke_w,
    }


def _table(
    el_id: str,
    x: int,
    y: int,
    w: int,
    h: int,
    rows: list[list[str]],
    *,
    header_fill: str = "#1e3a8a",
    fill: str = "#ffffff",
    stroke: str = "#cbd5e1",
    color: str = "#0f172a",
    size: int = 14,
) -> dict[str, Any]:
    return {
        "id": el_id,
        "type": "table",
        "x": x,
        "y": y,
        "w": w,
        "h": h,
        "rows": rows,
        "headerRow": True,
        "headerFill": header_fill,
        "fill": fill,
        "stroke": stroke,
        "color": color,
        "fontSize": size,
    }


def _deck(slides: list[dict[str, Any]], *, footer_text: str = "") -> dict[str, Any]:
    return {
        "width": CANVAS_WIDTH,
        "height": CANVAS_HEIGHT,
        "activeSlideIndex": 0,
        "footer": {
            "showSlideNumber": True,
            "text": footer_text,
            "color": "#64748b",
        },
        "slides": slides,
    }


def get_template_deck(template_id: str) -> dict[str, Any]:
    """Return an editable presentation deck for the given template ID."""
    normalized = (template_id or "blank").strip().lower()

    if normalized == "pitch":
        slides = [
            {
                "id": "pitch_1",
                "background": "#0f172a",
                "backgroundGradient": "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
                "transition": "fade",
                "notes": "Introduce product vision and target audience in under 45 seconds.",
                "elements": [
                    _shape("p1_pill", 72, 92, 180, 34, kind="rounded", fill="#2563eb", stroke="#60a5fa", stroke_w=1, text="PRODUCT OVERVIEW", text_color="#ffffff", size=12, bold=True),
                    _text("p1_title", 72, 148, 816, 108, "Deskforge Offline Suite", size=44, bold=True, color="#f8fafc"),
                    _text("p1_sub", 72, 260, 760, 72, "Private, local-first documents, spreadsheets, and presentations engineered for Linux teams.", size=20, color="#dbeafe"),
                    _shape("p1_line", 72, 370, 240, 6, kind="line", fill="", stroke="#60a5fa", stroke_w=3),
                    _text("p1_meta", 72, 392, 540, 36, "Seed Investor Briefing  •  December 2026", size=14, color="#93c5fd"),
                ],
            },
            {
                "id": "pitch_2",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Highlight the pain point and why local-first solves it cleanly.",
                "elements": [
                    _text("p2_title", 64, 44, 832, 54, "Problem & Solution", size=30, bold=True),
                    _shape("p2_box1", 64, 124, 396, 336, fill="#fef2f2", stroke="#ef4444", stroke_w=2),
                    _text("p2_b1_t", 88, 146, 348, 38, "The Challenge", size=20, bold=True, color="#b91c1c"),
                    _text("p2_b1_c", 88, 196, 348, 220, "Cloud suites lock files behind subscriptions\nSlow browser tabs freeze on 100K+ rows\nConfidential drafts transmitted externally", size=16, color="#374151", list_style="bullet"),
                    _shape("p2_box2", 496, 124, 400, 336, fill="#eff6ff", stroke="#1d5bd6", stroke_w=2),
                    _text("p2_b2_t", 520, 146, 352, 38, "Our Local-First Engine", size=20, bold=True, color="#1d4ed8"),
                    _text("p2_b2_c", 520, 196, 352, 220, "100% local files with crash recovery\nHigh-speed engine handles 1M+ rows smoothly\nNative DOCX, XLSX, PPTX & PDF parity", size=16, color="#1f2937", list_style="bullet"),
                ],
            },
            {
                "id": "pitch_3",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Review key metrics and adoption milestones.",
                "elements": [
                    _text("p3_title", 64, 44, 832, 54, "Traction & Platform Benchmarks", size=30, bold=True),
                    _shape("p3_m1", 64, 144, 256, 176, fill="#eff6ff", stroke="#1d5bd6", stroke_w=2, text="1M+ Rows\nStreamed locally", size=22, bold=True),
                    _shape("p3_m2", 352, 144, 256, 176, fill="#ecfdf5", stroke="#16a34a", stroke_w=2, text="0 Cloud Sync\nStrict offline privacy", text_color="#166534", size=22, bold=True),
                    _shape("p3_m3", 640, 144, 256, 176, fill="#fff7ed", stroke="#ea580c", stroke_w=2, text="4 Apps\nHome · Writer · Sheets · Slides", text_color="#9a3412", size=21, bold=True),
                    _text("p3_note", 64, 354, 832, 72, "Verified on commodity Linux laptops with <200 MB peak RAM during 1M-row spreadsheet indexing.", size=15, color="#475569"),
                ],
            },
            {
                "id": "pitch_4",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Compare adoption growth targets across tiers.",
                "elements": [
                    _text("p4_title", 64, 44, 832, 54, "Growth & Adoption Targets", size=30, bold=True),
                    _table(
                        "p4_tbl",
                        64,
                        126,
                        832,
                        270,
                        [
                            ["Milestone", "Target Window", "Primary Channel", "Goal"],
                            ["Snap Store Public v1.1", "Q4 2026", "Ubuntu App Center", "15K Desktop Installs"],
                            ["Enterprise Template Pack", "Q1 2027", "Direct Teams", "50 Pilot Orgs"],
                            ["Cross-Distro Flatpak", "Q2 2027", "Flathub", "50K Active Users"],
                        ],
                        header_fill="#bfdbfe",
                    ),
                ],
            },
            {
                "id": "pitch_5",
                "background": "#f8fafc",
                "transition": "fade",
                "notes": "Outline immediate next steps and Q&A.",
                "elements": [
                    _text("p5_title", 64, 48, 832, 54, "Next Milestones", size=30, bold=True),
                    _text("p5_list", 72, 136, 800, 280, "Ship rich templates & visual analytics across all 3 editors\nBundle Deskforge Home, Writer, Sheets, and Slides in Snap Store\nPublish automated GitHub release builds & user handbook", size=20, color="#1f2937", list_style="number"),
                ],
            },
        ]
        return _deck(slides, footer_text="Deskforge Investor Deck")

    if normalized == "status":
        slides = [
            {
                "id": "st_1",
                "background": "#f8fafc",
                "transition": "fade",
                "notes": "Open weekly update and state overall delivery health.",
                "elements": [
                    _text("s1_title", 72, 148, 816, 72, "Weekly Project Status", size=38, bold=True),
                    _text("s1_sub", 72, 232, 816, 48, "Milestones, Engineering Progress & Decisions Needed", size=18, color="#475569"),
                    _shape("s1_badge", 72, 312, 210, 44, fill="#dcfce7", stroke="#16a34a", stroke_w=2, text="Status: On Track", text_color="#166534", size=15, bold=True),
                ],
            },
            {
                "id": "st_2",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Walk through completed deliverables and blockers.",
                "elements": [
                    _text("s2_title", 64, 44, 832, 54, "Completed & Up Next", size=28, bold=True),
                    _shape("s2_left", 64, 122, 396, 336, fill="#f0fdf4", stroke="#86efac", stroke_w=1),
                    _text("s2_lt", 84, 142, 356, 36, "Shipped This Week", size=18, bold=True, color="#15803d"),
                    _text("s2_lc", 84, 188, 356, 220, "1M+ row high-speed filtering & sorting\nVisual Sheet chart editor & preview\nDOCX & PPTX layout fidelity pack", size=16, color="#334155", list_style="bullet"),
                    _shape("s2_right", 496, 122, 400, 336, fill="#eff6ff", stroke="#93c5fd", stroke_w=1),
                    _text("s2_rt", 516, 142, 360, 36, "Up Next", size=18, bold=True, color="#1d5bd6"),
                    _text("s2_rc", 516, 188, 360, 220, "Full desktop QA across Ubuntu 24.04\nPackage Snap Store v1.1 artifact\nPublish release changelog notes", size=16, color="#334155", list_style="bullet"),
                ],
            },
            {
                "id": "st_3",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Summarize active workstream status in table format.",
                "elements": [
                    _text("s3_title", 64, 44, 832, 54, "Workstream Tracker", size=28, bold=True),
                    _table(
                        "s3_tbl",
                        64,
                        122,
                        832,
                        280,
                        [
                            ["Workstream", "Owner", "Health", "Next Milestone"],
                            ["Deskforge Sheets", "Core Team", "Green", "1M-row sort benchmark"],
                            ["Deskforge Writer", "UI Team", "Green", "Context menu & shortcuts"],
                            ["Deskforge Slides", "Media Team", "Green", "Theme & starter deck pack"],
                        ],
                        header_fill="#e2e8f0",
                    ),
                ],
            },
        ]
        return _deck(slides, footer_text="Weekly Team Status")

    if normalized == "qbr":
        slides = [
            {
                "id": "qbr_1",
                "background": "#1e1b4b",
                "backgroundGradient": "linear-gradient(135deg, #1e1b4b 0%, #3730a3 100%)",
                "transition": "fade",
                "notes": "Welcome leadership to Q4 Business Review.",
                "elements": [
                    _shape("q1_tag", 72, 96, 210, 34, fill="#4338ca", stroke="#818cf8", stroke_w=1, text="Q4 EXECUTIVE REVIEW", text_color="#eef2ff", size=12, bold=True),
                    _text("q1_t", 72, 152, 816, 96, "Quarterly Business Review", size=42, bold=True, color="#eef2ff"),
                    _text("q1_s", 72, 254, 760, 64, "Revenue Performance, Regional Attainment & Q1 Strategic Roadmap", size=19, color="#c7d2fe"),
                ],
            },
            {
                "id": "qbr_2",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Highlight headline KPIs first.",
                "elements": [
                    _text("q2_t", 64, 44, 832, 54, "Headline Performance KPIs", size=28, bold=True),
                    _shape("q2_k1", 64, 138, 260, 170, fill="#eef2ff", stroke="#4338ca", stroke_w=2, text="$2.04M\nAnnual Recurring Revenue", text_color="#312e81", size=22, bold=True),
                    _shape("q2_k2", 350, 138, 260, 170, fill="#ecfdf5", stroke="#16a34a", stroke_w=2, text="108%\nQuota Attainment", text_color="#166534", size=22, bold=True),
                    _shape("q2_k3", 636, 138, 260, 170, fill="#f0f9ff", stroke="#0284c7", stroke_w=2, text="96.4%\nNet Dollar Retention", text_color="#075985", size=22, bold=True),
                    _shape("q2_call", 64, 346, 832, 92, fill="#f8fafc", stroke="#cbd5e1", stroke_w=1, text="Summary: Strong enterprise expansion offset longer public-sector procurement cycles.", text_color="#334155", size=15),
                ],
            },
            {
                "id": "qbr_3",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Walk through regional attainment breakdown.",
                "elements": [
                    _text("q3_t", 64, 44, 832, 54, "Regional Revenue Breakdown", size=28, bold=True),
                    _table(
                        "q3_tbl",
                        64,
                        122,
                        832,
                        290,
                        [
                            ["Region", "Q3 Actual", "Q4 Actual", "Target", "Attainment"],
                            ["North America", "$169K", "$194K", "$180K", "108%"],
                            ["EMEA", "$131K", "$149K", "$142K", "105%"],
                            ["Asia Pacific", "$129K", "$148K", "$135K", "110%"],
                            ["Latin America", "$49K", "$52K", "$55K", "95%"],
                        ],
                        header_fill="#c7d2fe",
                    ),
                ],
            },
            {
                "id": "qbr_4",
                "background": "#f8fafc",
                "transition": "slide",
                "notes": "Confirm Q1 executive priorities.",
                "elements": [
                    _text("q4_t", 64, 44, 832, 54, "Q1 Strategic Priorities", size=28, bold=True),
                    _text("q4_l", 72, 128, 800, 300, "Scale partner onboarding across EMEA and APAC territories\nLaunch automated annual billing & multi-year enterprise agreements\nDouble down on customer engineering response times (<4 hrs)", size=19, color="#1e293b", list_style="number"),
                ],
            },
        ]
        return _deck(slides, footer_text="Quarterly Business Review — Confidential")

    if normalized == "lecture":
        slides = [
            {
                "id": "lec_1",
                "background": "#f0fdfa",
                "backgroundGradient": "linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 100%)",
                "transition": "fade",
                "notes": "Introduce lecture module and prerequisite readings.",
                "elements": [
                    _shape("l1_pill", 72, 92, 180, 34, fill="#0f766e", stroke="#0f766e", stroke_w=0, text="CS-304  •  MODULE 06", text_color="#ffffff", size=12, bold=True),
                    _text("l1_t", 72, 148, 816, 108, "Local-First Systems Architecture", size=40, bold=True, color="#134e4a"),
                    _text("l1_s", 72, 260, 760, 64, "Storage Engines, Deterministic Formats & Offline Sync Guarantees", size=19, color="#0f766e"),
                ],
            },
            {
                "id": "lec_2",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Clarify the 3 learning goals for this session.",
                "elements": [
                    _text("l2_t", 64, 44, 832, 54, "Learning Objectives", size=28, bold=True, color="#134e4a"),
                    _text("l2_list", 72, 132, 800, 300, "Understand trade-offs between cloud-first RPC and embedded local databases\nMeasure memory footprints using streaming XML & SQLite paging vs DOM rendering\nDesign deterministic roundtrip serializers for OOXML documents", size=19, color="#1f2937", list_style="number"),
                ],
            },
            {
                "id": "lec_3",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Explain layered pipeline visually.",
                "elements": [
                    _text("l3_t", 64, 44, 832, 54, "Layered Engine Pipeline", size=28, bold=True, color="#134e4a"),
                    _shape("l3_a", 64, 168, 236, 150, fill="#f0fdfa", stroke="#0d9488", stroke_w=2, text="1. File Layer\nStreaming ZIP / XML Reader", text_color="#134e4a", size=17, bold=True),
                    _shape("l3_b", 362, 168, 236, 150, fill="#eff6ff", stroke="#2563eb", stroke_w=2, text="2. Index Store\nIndexed Row-Paged Cache", text_color="#1e3a8a", size=17, bold=True),
                    _shape("l3_c", 660, 168, 236, 150, fill="#fefce8", stroke="#ca8a04", stroke_w=2, text="3. Canvas UI\nVirtualized Viewport Grid", text_color="#854d0e", size=17, bold=True),
                ],
            },
            {
                "id": "lec_4",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Review comparison table before Q&A.",
                "elements": [
                    _text("l4_t", 64, 44, 832, 54, "Storage Pattern Comparison", size=28, bold=True, color="#134e4a"),
                    _table(
                        "l4_tbl",
                        64,
                        126,
                        832,
                        260,
                        [
                            ["Approach", "Startup Latency", "Max Practical Rows", "Offline Capability"],
                            ["In-Memory JSON", "Fast (<50ms)", "~25,000 rows", "Full"],
                            ["Indexed Row-Paged", "Fast (<2s)", "1,000,000+ rows", "Full"],
                            ["Cloud Spreadsheets", "Network Dependent", "Account Cap", "Limited"],
                        ],
                        header_fill="#99f6e4",
                    ),
                ],
            },
        ]
        return _deck(slides, footer_text="Course Lecture Slides")

    if normalized == "product_launch":
        slides = [
            {
                "id": "pl_1",
                "background": "#0f172a",
                "transition": "zoom",
                "notes": "Set energy high for the flagship launch.",
                "elements": [
                    _shape("pl1_pill", 72, 92, 184, 34, fill="#ea580c", stroke="#fb923c", stroke_w=0, text="ANNOUNCING v1.1", text_color="#ffffff", size=12, bold=True),
                    _text("pl1_t", 72, 148, 816, 108, "Introducing Deskforge Studio Pack", size=42, bold=True, color="#f8fafc"),
                    _text("pl1_s", 72, 260, 760, 72, "Instant charts, 1M-row filtering, rich templates, and crisp office parity.", size=20, color="#fed7aa"),
                ],
            },
            {
                "id": "pl_2",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Highlight three major customer workflows unlocked.",
                "elements": [
                    _text("pl2_t", 64, 44, 832, 54, "Built for Real Work", size=30, bold=True),
                    _shape("pl2_c1", 64, 130, 256, 290, fill="#eff6ff", stroke="#2563eb", stroke_w=2, text="Writer\n20+ layout defaults, quick margins & tables", text_color="#1e3a8a", size=17, bold=True),
                    _shape("pl2_c2", 352, 130, 256, 290, fill="#ecfdf5", stroke="#16a34a", stroke_w=2, text="Sheets\nVisual chart editor & 1M+ SQLite filter", text_color="#166534", size=17, bold=True),
                    _shape("pl2_c3", 640, 130, 256, 290, fill="#fff7ed", stroke="#ea580c", stroke_w=2, text="Slides\nThemes, gradients & speaker presenter", text_color="#9a3412", size=17, bold=True),
                ],
            },
            {
                "id": "pl_3",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Explain editions cleanly.",
                "elements": [
                    _text("pl3_t", 64, 44, 832, 54, "Editions & Availability", size=30, bold=True),
                    _table(
                        "pl3_tbl",
                        64,
                        126,
                        832,
                        260,
                        [
                            ["Tier", "Price", "Included Apps", "Distribution"],
                            ["Community (GPL-3.0)", "Free", "Home, Writer, Sheets, Slides", "Snap Store & Source"],
                            ["Team Rollout", "Custom", "Custom Templates & Packaging", "Private Snap / DEB"],
                        ],
                        header_fill="#fed7aa",
                    ),
                ],
            },
        ]
        return _deck(slides, footer_text="Product Launch Keynote")

    if normalized == "case_study":
        slides = [
            {
                "id": "cs_1",
                "background": "#fff7ed",
                "backgroundGradient": "linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)",
                "transition": "fade",
                "notes": "Introduce client industry and partnership scope.",
                "elements": [
                    _shape("cs1_tag", 72, 92, 180, 34, fill="#c2410c", stroke="#c2410c", stroke_w=0, text="CUSTOMER CASE STUDY", text_color="#ffffff", size=12, bold=True),
                    _text("cs1_t", 72, 148, 816, 108, "How Meridian Consolidated 250 Workstations Offline", size=38, bold=True, color="#7c2d12"),
                    _text("cs1_s", 72, 268, 760, 64, "Cutting spreadsheet load times by 85% while keeping sensitive engineering budgets local.", size=18, color="#431407"),
                ],
            },
            {
                "id": "cs_2",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Walk through pre/post quantified outcomes.",
                "elements": [
                    _text("cs2_t", 64, 44, 832, 54, "Measurable Before & After Results", size=28, bold=True, color="#7c2d12"),
                    _table(
                        "cs2_tbl",
                        64,
                        126,
                        832,
                        270,
                        [
                            ["Operational Metric", "Before Deskforge", "After Deskforge", "Impact"],
                            ["800K-Row CSV Open Time", "38 seconds", "3.4 seconds", "11x Faster"],
                            ["License Cost / Seat", "$18 / month", "$0 (GPL-3.0)", "100% Savings"],
                            ["External Data Exposure", "Cloud Required", "Zero Network Calls", "Full Compliance"],
                        ],
                        header_fill="#fed7aa",
                    ),
                ],
            },
            {
                "id": "cs_3",
                "background": "#faf7f2",
                "transition": "fade",
                "notes": "Close with executive endorsement quote.",
                "elements": [
                    _shape("cs3_q", 84, 130, 792, 250, fill="#ffffff", stroke="#ea580c", stroke_w=2, text="\"Our analysts open massive export logs in seconds without uploading a single byte outside our facility.\"\n\n— Priya Nair, VP Operations", text_color="#292524", size=21, bold=False),
                ],
            },
        ]
        return _deck(slides, footer_text="Meridian Case Study")

    if normalized == "workshop":
        slides = [
            {
                "id": "ws_1",
                "background": "#eff6ff",
                "transition": "fade",
                "notes": "Welcome participants and set timebox rules.",
                "elements": [
                    _text("ws1_t", 72, 148, 816, 80, "Sprint Retrospective & Workshop", size=40, bold=True, color="#1e3a8a"),
                    _text("ws1_s", 72, 236, 760, 64, "Celebrate Wins · Surface Friction · Commit to Concrete Experiments", size=19, color="#3b82f6"),
                ],
            },
            {
                "id": "ws_2",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Collect team sticky items across 3 columns.",
                "elements": [
                    _text("ws2_t", 64, 40, 832, 50, "Retrospective Board", size=28, bold=True),
                    _shape("ws2_c1", 64, 114, 260, 346, fill="#f0fdf4", stroke="#16a34a", stroke_w=2),
                    _text("ws2_h1", 80, 128, 228, 32, "Went Well", size=18, bold=True, color="#15803d"),
                    _text("ws2_b1", 80, 168, 228, 260, "Fast 1M-row streaming\nZero regression test failures\nClean Light/Dark parity", size=15, list_style="bullet"),
                    _shape("ws2_c2", 350, 114, 260, 346, fill="#fffbeb", stroke="#d97706", stroke_w=2),
                    _text("ws2_h2", 366, 128, 228, 32, "To Improve", size=18, bold=True, color="#b45309"),
                    _text("ws2_b2", 366, 168, 228, 260, "Document snapcraft offline build step\nExpand keyboard shortcuts guide", size=15, list_style="bullet"),
                    _shape("ws2_c3", 636, 114, 260, 346, fill="#eff6ff", stroke="#2563eb", stroke_w=2),
                    _text("ws2_h3", 652, 128, 228, 32, "Next Experiments", size=18, bold=True, color="#1d4ed8"),
                    _text("ws2_b3", 652, 168, 228, 260, "Weekly cross-app smoke check\nShared visual component tokens", size=15, list_style="bullet"),
                ],
            },
            {
                "id": "ws_3",
                "background": "#ffffff",
                "transition": "slide",
                "notes": "Assign owners and target dates before closing.",
                "elements": [
                    _text("ws3_t", 64, 44, 832, 54, "Action Items & Owners", size=28, bold=True),
                    _table(
                        "ws3_tbl",
                        64,
                        126,
                        832,
                        260,
                        [
                            ["Action Item", "Owner", "Due Date", "Priority"],
                            ["Run visual regression across 20+ templates", "QA Team", "Dec 12", "High"],
                            ["Draft Snap Store v1.1 changelog", "Maintainer", "Dec 14", "Medium"],
                        ],
                        header_fill="#bfdbfe",
                    ),
                ],
            },
        ]
        return _deck(slides, footer_text="Sprint Workshop")

    return {"width": CANVAS_WIDTH, "height": CANVAS_HEIGHT, "activeSlideIndex": 0, "slides": [make_blank_slide("slide_1")]}
