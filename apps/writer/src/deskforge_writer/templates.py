"""Built-in offline starter templates for Deskforge Writer."""

from __future__ import annotations

from typing import Any

from deskforge_writer.docx_io import (
    default_doc_defaults,
    default_header_footer,
    default_page_setup,
    empty_document,
)

TEMPLATE_CATALOG: list[dict[str, str]] = [
    {
        "id": "blank",
        "name": "Blank Document",
        "description": "Clean A4 page with standard Word-aligned margins and typography.",
    },
    {
        "id": "resume",
        "name": "Executive Resume",
        "description": "Modern CV with navy accents, core skills grid, experience metrics, and education.",
    },
    {
        "id": "report",
        "name": "Project Report",
        "description": "Document control grid, executive summary callout, KPI table, and action plan.",
    },
    {
        "id": "letter",
        "name": "Formal Letter",
        "description": "Clean letterhead, recipient block, subject line, body paragraphs, and sign-off.",
    },
    {
        "id": "invoice",
        "name": "Client Invoice",
        "description": "Branded invoice header, billing details, itemized pricing table, and payment terms.",
    },
    {
        "id": "meeting_notes",
        "name": "Meeting Minutes",
        "description": "Attendee metadata, timed agenda table, key decisions, and interactive action checklist.",
    },
    {
        "id": "proposal",
        "name": "Project Proposal",
        "description": "Multi-page cover overview, scope matrix, delivery roadmap, pricing, and sign-off.",
    },
    {
        "id": "academic_paper",
        "name": "Research Paper",
        "description": "Serif manuscript layout with abstract, first-line indents, data table, and citations.",
    },
    {
        "id": "sop",
        "name": "Standard Operating Procedure",
        "description": "SOP control header, prerequisites checklist, compliance alert, steps, and revision log.",
    },
    {
        "id": "newsletter",
        "name": "Team Newsletter",
        "description": "Issue masthead, spotlight story, quarterly metrics table, and release checklist.",
    },
]


def list_templates() -> list[dict[str, str]]:
    """Return metadata for built-in starter templates."""
    return [dict(item) for item in TEMPLATE_CATALOG]


def _text_node(
    text: str,
    *,
    bold: bool = False,
    italic: bool = False,
    underline: bool = False,
    color: str | None = None,
    font_size: str | None = None,
    font_family: str | None = None,
    highlight: str | None = None,
) -> dict[str, Any]:
    marks: list[dict[str, Any]] = []
    if bold:
        marks.append({"type": "bold"})
    if italic:
        marks.append({"type": "italic"})
    if underline:
        marks.append({"type": "underline"})
    text_style: dict[str, Any] = {}
    if color:
        text_style["color"] = color
    if font_size:
        text_style["fontSize"] = font_size
    if font_family:
        text_style["fontFamily"] = font_family
    if text_style:
        marks.append({"type": "textStyle", "attrs": text_style})
    if highlight:
        marks.append({"type": "highlight", "attrs": {"color": highlight}})
    node: dict[str, Any] = {"type": "text", "text": text}
    if marks:
        node["marks"] = marks
    return node


def _p(text: str = "", **attrs: Any) -> dict[str, Any]:
    node: dict[str, Any] = {"type": "paragraph"}
    if attrs:
        node["attrs"] = attrs
    if text:
        node["content"] = [{"type": "text", "text": text}]
    return node


def _rich_p(content: list[dict[str, Any]], **attrs: Any) -> dict[str, Any]:
    node: dict[str, Any] = {"type": "paragraph", "content": content}
    if attrs:
        node["attrs"] = attrs
    return node


def _h(
    level: int,
    text: str,
    *,
    color: str | None = None,
    font_size: str | None = None,
    **attrs: Any,
) -> dict[str, Any]:
    return {
        "type": "heading",
        "attrs": {"level": level, **attrs},
        "content": [_text_node(text, color=color, font_size=font_size)],
    }


def _hr() -> dict[str, Any]:
    return {"type": "horizontalRule"}


def _page_break() -> dict[str, Any]:
    return {"type": "pageBreak"}


def _callout(title: str, body: str, *, accent: str = "#1e3a8a") -> dict[str, Any]:
    return {
        "type": "blockquote",
        "content": [
            _rich_p([_text_node(title, bold=True, color=accent)], spaceAfter="3pt"),
            _p(body, spaceAfter="0pt"),
        ],
    }


def _bullets(items: list[str | list[dict[str, Any]]], *, style: str = "disc") -> dict[str, Any]:
    list_items: list[dict[str, Any]] = []
    for item in items:
        para = _p(item, spaceAfter="3pt") if isinstance(item, str) else _rich_p(item, spaceAfter="3pt")
        list_items.append({"type": "listItem", "content": [para]})
    return {
        "type": "bulletList",
        "attrs": {"bulletStyle": style},
        "content": list_items,
    }


def _ordered(items: list[str | list[dict[str, Any]]], *, style: str = "decimal") -> dict[str, Any]:
    list_items: list[dict[str, Any]] = []
    for item in items:
        para = _p(item, spaceAfter="4pt") if isinstance(item, str) else _rich_p(item, spaceAfter="4pt")
        list_items.append({"type": "listItem", "content": [para]})
    return {
        "type": "orderedList",
        "attrs": {"numberStyle": style},
        "content": list_items,
    }


def _tasks(items: list[tuple[bool, str]]) -> dict[str, Any]:
    return {
        "type": "taskList",
        "content": [
            {
                "type": "taskItem",
                "attrs": {"checked": checked},
                "content": [_p(label, spaceAfter="3pt")],
            }
            for checked, label in items
        ],
    }


def _cell(
    content: list[dict[str, Any]],
    *,
    header: bool = False,
    bg: str | None = None,
    colwidth: int | None = None,
) -> dict[str, Any]:
    attrs: dict[str, Any] = {}
    if bg:
        attrs["backgroundColor"] = bg
    if colwidth is not None:
        attrs["colwidth"] = [colwidth]
    node: dict[str, Any] = {
        "type": "tableHeader" if header else "tableCell",
        "content": content,
    }
    if attrs:
        node["attrs"] = attrs
    return node


def _table(
    headers: list[str],
    rows: list[list[str | dict[str, Any]]],
    *,
    header_bg: str = "#1e3a8a",
    header_fg: str = "#ffffff",
    stripe_bg: str = "#f8fafc",
    colwidths: list[int] | None = None,
) -> dict[str, Any]:
    header_cells = [
        _cell(
            [_rich_p([_text_node(title, bold=True, color=header_fg)], spaceAfter="0pt")],
            header=True,
            bg=header_bg,
            colwidth=colwidths[idx] if colwidths and idx < len(colwidths) else None,
        )
        for idx, title in enumerate(headers)
    ]
    body_rows: list[dict[str, Any]] = [{"type": "tableRow", "content": header_cells}]
    for r_idx, row in enumerate(rows):
        row_bg = stripe_bg if r_idx % 2 == 1 else None
        cells_out: list[dict[str, Any]] = []
        for c_idx, cell_val in enumerate(row):
            cw = colwidths[c_idx] if colwidths and c_idx < len(colwidths) else None
            if isinstance(cell_val, dict):
                para = _rich_p(
                    [
                        _text_node(
                            str(cell_val.get("text", "")),
                            bold=bool(cell_val.get("bold", False)),
                            italic=bool(cell_val.get("italic", False)),
                            color=cell_val.get("color"),
                        )
                    ],
                    textAlign=cell_val.get("align", "left"),
                    spaceAfter="0pt",
                )
                cells_out.append(_cell([para], bg=cell_val.get("bg") or row_bg, colwidth=cw))
            else:
                cells_out.append(_cell([_p(str(cell_val), spaceAfter="0pt")], bg=row_bg, colwidth=cw))
        body_rows.append({"type": "tableRow", "content": cells_out})
    return {"type": "table", "content": body_rows}


def _kv_grid(
    pairs: list[tuple[str, str]],
    *,
    label_bg: str = "#f1f5f9",
    accent: str = "#1e3a8a",
    colwidths: list[int] | None = None,
) -> dict[str, Any]:
    rows = []
    for k, v in pairs:
        rows.append(
            {
                "type": "tableRow",
                "content": [
                    _cell(
                        [_rich_p([_text_node(k, bold=True, color=accent)], spaceAfter="0pt")],
                        bg=label_bg,
                        colwidth=colwidths[0] if colwidths else 170,
                    ),
                    _cell(
                        [_p(v, spaceAfter="0pt")],
                        colwidth=colwidths[1] if colwidths and len(colwidths) > 1 else 450,
                    ),
                ],
            }
        )
    return {"type": "table", "content": rows}


def _wrap_doc(
    content: list[dict[str, Any]],
    *,
    header_text: str = "",
    footer_text: str = "",
    show_page_number: bool = False,
    font_family: str = "",
    font_size_pt: float = 11.0,
    line_height: float = 1.2,
    space_after_pt: float = 6.0,
) -> dict[str, Any]:
    defaults = default_doc_defaults()
    defaults.update({
        "fontFamily": font_family,
        "fontSizePt": font_size_pt,
        "lineHeight": line_height,
        "spaceAfterPt": space_after_pt,
    })
    hf = default_header_footer()
    hf.update({
        "headerText": header_text,
        "footerText": footer_text,
        "showPageNumber": show_page_number,
    })
    return {
        "type": "doc",
        "content": content,
        "pageSetup": default_page_setup(),
        "headerFooter": hf,
        "docDefaults": defaults,
    }


def get_template_doc(template_id: str) -> dict[str, Any]:
    """Build a TipTap document JSON structure for the requested template ID."""
    normalized = (template_id or "blank").strip().lower()

    if normalized == "resume":
        return _wrap_doc(
            [
                _h(1, "ALEXANDER PATEL", color="#1e3a8a", font_size="22pt", spaceAfter="2pt"),
                _rich_p(
                    [
                        _text_node("Senior Product & Systems Engineer", bold=True, color="#334155", font_size="11.5pt"),
                    ],
                    spaceAfter="4pt",
                ),
                _rich_p(
                    [
                        _text_node("Bengaluru, India  •  +91 98765 43210  •  alex.patel@example.com  •  github.com/alexpatel", color="#475569", font_size="10pt"),
                    ],
                    spaceAfter="10pt",
                ),
                _hr(),
                _h(2, "EXECUTIVE SUMMARY", color="#1e3a8a", font_size="12pt", spaceBefore="10pt", spaceAfter="4pt"),
                _p(
                    "Results-oriented software engineer with 7+ years designing high-throughput desktop and web applications. Proven track record shipping local-first productivity tools, reducing data pipeline latency by 65%, and mentoring cross-functional engineering teams.",
                    spaceAfter="10pt",
                ),
                _h(2, "CORE COMPETENCIES", color="#1e3a8a", font_size="12pt", spaceBefore="6pt", spaceAfter="6pt"),
                _kv_grid(
                    [
                        ("Languages & Runtime", "Python 3.14, TypeScript, SQL (SQLite / PostgreSQL), C++"),
                        ("Frameworks & UI", "React 18, TipTap, GTK / WebKit, FastAPI, Vite"),
                        ("Architecture & Ops", "Local-first Storage, OOXML Parsers, Snap Packaging, CI/CD"),
                    ],
                    colwidths=[175, 445],
                ),
                _h(2, "PROFESSIONAL EXPERIENCE", color="#1e3a8a", font_size="12pt", spaceBefore="12pt", spaceAfter="6pt"),
                _rich_p(
                    [
                        _text_node("Lead Software Engineer", bold=True, color="#0f172a"),
                        _text_node(" — Horizon Systems Pvt. Ltd.  ", color="#334155"),
                        _text_node("(Jan 2023 – Present)", italic=True, color="#64748b"),
                    ],
                    spaceAfter="3pt",
                ),
                _bullets([
                    [_text_node("Engineered a streaming spreadsheet engine capable of indexing "), _text_node("1M+ rows", bold=True), _text_node(" offline in under 4 seconds using background SQLite workers.")],
                    "Designed a modular document & presentation pipeline supporting full OOXML (.docx / .pptx / .xlsx) roundtrip fidelity.",
                    "Reduced application cold-start memory footprint by 42% through lazy WebView asset initialization.",
                ]),
                _rich_p(
                    [
                        _text_node("Software Engineer II", bold=True, color="#0f172a"),
                        _text_node(" — CloudScale Labs  ", color="#334155"),
                        _text_node("(Jun 2020 – Dec 2022)", italic=True, color="#64748b"),
                    ],
                    spaceBefore="6pt",
                    spaceAfter="3pt",
                ),
                _bullets([
                    "Built real-time telemetry dashboards processing 120K events/sec with deterministic PDF/CSV reporting.",
                    "Co-authored engineering testing guidelines that raised automated integration coverage from 54% to 91%.",
                ]),
                _h(2, "EDUCATION & CERTIFICATIONS", color="#1e3a8a", font_size="12pt", spaceBefore="10pt", spaceAfter="6pt"),
                _table(
                    ["Qualification", "Institution", "Year", "Highlights"],
                    [
                        [{"text": "B.Tech in Computer Science", "bold": True}, "National Institute of Technology", "2020", "CGPA 9.1 / 10 (First Class)"],
                        [{"text": "Linux Foundation Certified", "bold": True}, "LFCS Credential", "2024", "Packaging & System Security"],
                    ],
                    header_bg="#1e3a8a",
                    colwidths=[170, 210, 70, 170],
                ),
            ],
            footer_text="Alexander Patel — Curriculum Vitae",
            show_page_number=True,
            font_size_pt=10.5,
            line_height=1.22,
            space_after_pt=5.0,
        )

    if normalized == "report":
        return _wrap_doc(
            [
                _rich_p([_text_node("TECHNICAL & BUSINESS REPORT", bold=True, color="#1d4ed8", font_size="9.5pt")], spaceAfter="2pt"),
                _h(1, "Q4 Infrastructure & Product Delivery Report", color="#0f172a", font_size="20pt", spaceAfter="6pt"),
                _kv_grid(
                    [
                        ("Document ID", "RPT-2026-Q4-014"),
                        ("Prepared By", "Operations & Engineering Review Board"),
                        ("Distribution", "Executive Leadership, Product & QA Leads"),
                        ("Date & Status", "December 2026  •  Final for Review"),
                    ],
                    colwidths=[150, 470],
                ),
                _h(2, "1. Executive Summary", color="#1e3a8a", spaceBefore="14pt", spaceAfter="6pt"),
                _callout(
                    "Key Takeaway",
                    "All core Q4 deliverables met performance benchmarks ahead of schedule. Offline file processing throughput increased 3.4x while defect backlog declined by 28% across core desktop modules.",
                    accent="#1d4ed8",
                ),
                _p(
                    "This report consolidates Q4 delivery metrics, budget utilization, and quality verification outcomes across the Deskforge desktop suite. Findings reflect production telemetry, automated QA runs, and release readiness audits.",
                    spaceBefore="8pt",
                    spaceAfter="10pt",
                ),
                _h(2, "2. Workstream Metrics & Milestone Health", color="#1e3a8a", spaceBefore="6pt", spaceAfter="6pt"),
                _table(
                    ["Workstream", "Lead", "Target Date", "Status", "Key Outcome"],
                    [
                        ["Large File Engine", "R. Sharma", "2026-11-15", {"text": "Completed", "bold": True, "color": "#166534", "bg": "#dcfce7"}, "Verified 1M+ row CSV/XLSX streaming"],
                        ["Format Fidelity Pack", "A. Verma", "2026-12-05", {"text": "On Track", "bold": True, "color": "#1d4ed8", "bg": "#dbeafe"}, "DOCX defaults & PPTX layout themes"],
                        ["Linux Snap Packaging", "J. Nayak", "2026-12-18", {"text": "In Review", "bold": True, "color": "#92400e", "bg": "#fef3c7"}, "Bundled Home + Slides app metadata"],
                        ["Automated Regression", "M. Nair", "2026-12-22", {"text": "Scheduled", "color": "#334155"}, "Full cross-distro launch verification"],
                    ],
                    header_bg="#0f172a",
                    colwidths=[130, 90, 90, 90, 220],
                ),
                _h(2, "3. Recommendations & Immediate Next Steps", color="#1e3a8a", spaceBefore="12pt", spaceAfter="6pt"),
                _ordered([
                    [_text_node("Finalize Q1 Capacity Plan: ", bold=True), _text_node("Allocate dedicated QA cycles for multi-sheet workbook templates and PDF print parity.")],
                    [_text_node("Publish Candidate Release: ", bold=True), _text_node("Tag v1.1.0 release notes after final hardware smoke validation.")],
                    [_text_node("Schedule Stakeholder Demo: ", bold=True), _text_node("Walk through new Writer and Sheets templates on Friday at 11:00 AM.")],
                ]),
            ],
            header_text="Q4 Delivery Report — Confidential",
            footer_text="Deskforge Reporting Standard",
            show_page_number=True,
            line_height=1.25,
            space_after_pt=6.0,
        )

    if normalized == "letter":
        return _wrap_doc(
            [
                _rich_p([_text_node("APEX CONSULTING GROUP", bold=True, color="#1e3a8a", font_size="14pt")], spaceAfter="2pt"),
                _rich_p([_text_node("420 Innovation Parkway, Suite 300, Bengaluru 560103  •  hello@apexgroup.example", color="#64748b", font_size="9.5pt")], spaceAfter="8pt"),
                _hr(),
                _p("December 9, 2026", textAlign="right", spaceBefore="10pt", spaceAfter="14pt"),
                _p("Ms. Priya Nair", spaceAfter="0pt"),
                _p("Director of Procurement, Horizon Enterprises", spaceAfter="0pt"),
                _p("750 MG Road, Tower B, Bengaluru 560001", spaceAfter="16pt"),
                _rich_p(
                    [
                        _text_node("Subject: ", bold=True, color="#1e3a8a"),
                        _text_node("Confirmation of Software Licensing & Implementation Schedule", bold=True),
                    ],
                    spaceAfter="14pt",
                ),
                _p("Dear Ms. Nair,", spaceAfter="10pt"),
                _p(
                    "Thank you for your time during our walkthrough earlier this week. I am writing to formally confirm the delivery schedule, support scope, and offline deployment milestones agreed upon for Horizon Enterprises.",
                    spaceAfter="10pt",
                ),
                _p(
                    "Our engineering team will deliver the packaged desktop build along with standardized document and spreadsheet templates by Monday, December 14, 2026. All onboarding documentation and license compliance records are included in the attached archive.",
                    spaceAfter="10pt",
                ),
                _p(
                    "Please let me know if your IT security team requires any additional checksums or packaging documentation prior to rollout. We appreciate your partnership and look forward to supporting your team.",
                    spaceAfter="18pt",
                ),
                _p("Sincerely,", spaceAfter="24pt"),
                _rich_p([_text_node("Rohan Kulkarni", bold=True)], spaceAfter="0pt"),
                _rich_p([_text_node("VP of Client Solutions, Apex Consulting Group", color="#475569", font_size="10pt")], spaceAfter="12pt"),
                _rich_p([_text_node("Enclosures: ", bold=True, italic=True, font_size="9.5pt"), _text_node("Deployment Checklist (v1.1), GPL-3.0 Compliance Summary", italic=True, font_size="9.5pt", color="#475569")]),
            ],
            line_height=1.28,
            space_after_pt=6.0,
        )

    if normalized == "invoice":
        return _wrap_doc(
            [
                _table(
                    ["FROM (VENDOR)", "INVOICE SUMMARY"],
                    [
                        [
                            {"text": "Nova Studio Digital LLC\n210 Market Street, Suite 400\nSan Francisco, CA 94105\nbilling@novastudio.example", "bold": False},
                            {"text": "INVOICE # INV-2026-1048\nIssue Date: 2026-12-09\nDue Date: 2026-12-23 (Net 14)\nCurrency: USD ($)", "bold": True, "color": "#0f172a"},
                        ],
                    ],
                    header_bg="#0f766e",
                    colwidths=[310, 310],
                ),
                _h(2, "Bill To", color="#0f766e", font_size="12pt", spaceBefore="14pt", spaceAfter="4pt"),
                _p("Northstar Retail Corp — Attn: Accounts Payable\n88 Harbor Boulevard, Seattle, WA 98101\nap@northstar.example", spaceAfter="12pt"),
                _h(2, "Itemized Services & Deliverables", color="#0f766e", font_size="12pt", spaceBefore="4pt", spaceAfter="6pt"),
                _table(
                    ["Item", "Description", "Qty / Hrs", "Rate", "Amount"],
                    [
                        ["UI Architecture", "Responsive workspace redesign & theme tokens", {"text": "24 hrs", "align": "right"}, {"text": "$125.00", "align": "right"}, {"text": "$3,000.00", "align": "right"}],
                        ["Backend Parser", "OOXML document & spreadsheet importer", {"text": "18 hrs", "align": "right"}, {"text": "$140.00", "align": "right"}, {"text": "$2,520.00", "align": "right"}],
                        ["QA & Packaging", "Automated regression tests & Linux Snap build", {"text": "10 hrs", "align": "right"}, {"text": "$110.00", "align": "right"}, {"text": "$1,100.00", "align": "right"}],
                        ["", {"text": "Subtotal", "bold": True, "align": "right"}, "", "", {"text": "$6,620.00", "bold": True, "align": "right"}],
                        ["", {"text": "Tax (8.5%)", "align": "right"}, "", "", {"text": "$562.70", "align": "right"}],
                        ["", {"text": "TOTAL DUE", "bold": True, "align": "right", "color": "#0f766e", "bg": "#ecfdf5"}, "", "", {"text": "$7,182.70", "bold": True, "align": "right", "color": "#0f766e", "bg": "#ecfdf5"}],
                    ],
                    header_bg="#0f766e",
                    colwidths=[110, 250, 75, 85, 100],
                ),
                _h(2, "Payment Instructions", color="#0f766e", font_size="11.5pt", spaceBefore="14pt", spaceAfter="6pt"),
                _callout(
                    "Remittance Details",
                    "Please remit via ACH or Wire Transfer referencing Invoice #INV-2026-1048 within 14 days.\nBank: First Pacific Bank  •  Routing: 121000358  •  Account: ****4829",
                    accent="#0f766e",
                ),
            ],
            footer_text="Thank you for your business — Nova Studio Digital LLC",
            show_page_number=True,
            line_height=1.22,
        )

    if normalized == "meeting_notes":
        return _wrap_doc(
            [
                _rich_p([_text_node("MEETING AGENDA & MINUTES", bold=True, color="#4338ca", font_size="9.5pt")], spaceAfter="2pt"),
                _h(1, "Weekly Product & Engineering Sync", color="#1e1b4b", font_size="20pt", spaceAfter="8pt"),
                _kv_grid(
                    [
                        ("Date & Time", "Wednesday, December 9, 2026  •  10:00 – 10:45 AM"),
                        ("Location / Link", "Room 3B & Local Bridge"),
                        ("Facilitator", "Meera Krishnan (Product Lead)"),
                        ("Attendees", "A. Patel, R. Sharma, S. Gupta, J. Nayak"),
                    ],
                    label_bg="#eef2ff",
                    accent="#4338ca",
                    colwidths=[150, 470],
                ),
                _h(2, "Meeting Objective", color="#4338ca", spaceBefore="12pt", spaceAfter="4pt"),
                _callout(
                    "Focus Area",
                    "Review rich document/spreadsheet template rollouts, sign off on UI visual polish, and assign final pre-release QA action items.",
                    accent="#4338ca",
                ),
                _h(2, "Timed Agenda", color="#4338ca", spaceBefore="10pt", spaceAfter="6pt"),
                _table(
                    ["Time", "Topic", "Owner", "Notes / Outcome"],
                    [
                        ["10:00", "Template Pack Review", "A. Patel", "Approved 10 Writer & 10 Sheets templates"],
                        ["10:15", "Performance Benchmark Check", "R. Sharma", "1M+ row CSV loads cleanly with SQLite cache"],
                        ["10:30", "Snap Store Listing & Tags", "J. Nayak", "Confirm keywords and app launcher icons"],
                    ],
                    header_bg="#4338ca",
                    colwidths=[65, 165, 100, 290],
                ),
                _h(2, "Key Decisions Made", color="#4338ca", spaceBefore="12pt", spaceAfter="4pt"),
                _bullets([
                    "All templates must open cleanly offline without requiring external network fonts.",
                    "Default UI theme remains Light Mode with one-click Dark/Light toggle in titlebars.",
                ]),
                _h(2, "Action Items Checklist", color="#4338ca", spaceBefore="10pt", spaceAfter="6pt"),
                _tasks([
                    (True, "Verify DOCX typography defaults and first-line paragraph indents — Completed"),
                    (False, "Run end-to-end PDF export checks on Investor Pitch & Invoice templates (Owner: S. Gupta, Due: Dec 11)"),
                    (False, "Prepare Snapcraft v1.1 release build after template approval (Owner: J. Nayak, Due: Dec 13)"),
                ]),
            ],
            header_text="Weekly Product Sync — Minutes",
            show_page_number=True,
        )

    if normalized == "proposal":
        return _wrap_doc(
            [
                _rich_p([_text_node("PROJECT PROPOSAL", bold=True, color="#1d4ed8", font_size="10pt")], spaceBefore="16pt", spaceAfter="4pt"),
                _h(1, "Enterprise Offline Workplace Suite Rollout", color="#0f172a", font_size="24pt", spaceAfter="8pt"),
                _p(
                    "A fixed-scope implementation plan to deploy secure, local-first document, spreadsheet, and presentation tooling across 250 workstations.",
                    spaceAfter="18pt",
                ),
                _kv_grid(
                    [
                        ("Prepared For", "Meridian Manufacturing Ltd."),
                        ("Prepared By", "Deskforge Solutions Engineering"),
                        ("Proposal Validity", "Valid for 30 Days (until January 8, 2027)"),
                        ("Estimated Timeline", "6 Weeks (3 Phases)"),
                    ],
                    colwidths=[170, 450],
                ),
                _callout(
                    "Executive Value Proposition",
                    "Zero cloud lock-in, sub-second local document rendering, and full compatibility with standard .docx, .xlsx, and .pptx workflows.",
                    accent="#1d4ed8",
                ),
                _page_break(),
                _h(2, "1. Scope & Phased Delivery Roadmap", color="#1e3a8a", spaceAfter="6pt"),
                _table(
                    ["Phase", "Duration", "Key Deliverables", "Exit Criteria"],
                    [
                        [{"text": "Phase 1: Pilot Setup", "bold": True}, "Weeks 1–2", "Linux package rollout to 25 pilot users + baseline templates", "100% pilot adoption"],
                        [{"text": "Phase 2: Migration", "bold": True}, "Weeks 3–4", "Legacy file verification & custom corporate templates", "Zero format regressions"],
                        [{"text": "Phase 3: Full Rollout", "bold": True}, "Weeks 5–6", "Department-wide deployment & admin training guide", "Final UAT sign-off"],
                    ],
                    header_bg="#1e3a8a",
                    colwidths=[135, 95, 250, 140],
                ),
                _h(2, "2. Commercial Investment Summary", color="#1e3a8a", spaceBefore="14pt", spaceAfter="6pt"),
                _table(
                    ["Component", "Description", "Cost (USD)"],
                    [
                        ["Core Deployment & Packaging", "Signed enterprise package configuration & scripts", {"text": "$4,500", "align": "right"}],
                        ["Custom Corporate Templates", "12 branded Word, Excel & Slide templates", {"text": "$2,800", "align": "right"}],
                        ["Admin & Team Onboarding", "2 live workshops + offline PDF handbook", {"text": "$1,200", "align": "right"}],
                        [{"text": "Total Project Investment", "bold": True, "bg": "#eff6ff"}, {"text": "Fixed-fee milestone billing", "bg": "#eff6ff"}, {"text": "$8,500", "bold": True, "align": "right", "color": "#1e3a8a", "bg": "#eff6ff"}],
                    ],
                    header_bg="#0f172a",
                    colwidths=[190, 310, 120],
                ),
                _h(2, "3. Acceptance & Authorization", color="#1e3a8a", spaceBefore="16pt", spaceAfter="8pt"),
                _p("Authorized Client Signature: ______________________________     Date: _______________", spaceAfter="8pt"),
                _p("Vendor Representative:      ______________________________     Date: _______________"),
            ],
            header_text="Project Proposal — Meridian Manufacturing",
            footer_text="Confidential — Commercial Proposal",
            show_page_number=True,
        )

    if normalized == "academic_paper":
        return _wrap_doc(
            [
                _h(1, "Local-First Document Engines: Deterministic Layout Fidelity on Commodity Linux Hardware", textAlign="center", font_size="17pt", color="#0f172a", spaceAfter="8pt"),
                _rich_p(
                    [
                        _text_node("A. Sharma", bold=True),
                        _text_node("¹, "),
                        _text_node("J. Nayak", bold=True),
                        _text_node("², "),
                        _text_node("K. Venkatraman", bold=True),
                        _text_node("¹"),
                    ],
                    textAlign="center",
                    spaceAfter="2pt",
                ),
                _rich_p(
                    [_text_node("¹Department of Computer Science, Institute of Systems Engineering  •  ²Open Productivity Lab", italic=True, color="#475569", font_size="9.5pt")],
                    textAlign="center",
                    spaceAfter="14pt",
                ),
                _callout(
                    "ABSTRACT",
                    "Modern office workflows increasingly demand offline privacy alongside sub-second rendering of dense tabular and typographic documents. We evaluate a hybrid SQLite-backed paging engine combined with deterministic OOXML style inheritance, demonstrating a 4.8x memory reduction on 1M-row workbooks and sub-2% pagination drift across standard A4 documents.",
                    accent="#0f172a",
                ),
                _h(2, "1. Introduction", font_size="13pt", spaceBefore="14pt", spaceAfter="4pt"),
                _p(
                    "Desktop document editors frequently diverge from proprietary reference renderers due to mismatched default line metrics, missing first-line indentation rules, and uninherited master layout attributes. Eliminating these discrepancies without cloud-side conversion services requires faithful parsing of document defaults at load time.",
                    indentFirstLine="24pt",
                    lineHeight="1.5",
                    spaceAfter="6pt",
                ),
                _p(
                    "In this paper, we present a compact architecture unifying WebKit-based interactive canvas editing with Python OOXML serialization. Section 2 outlines our benchmark methodology, and Section 3 reports comparative measurements.",
                    indentFirstLine="24pt",
                    lineHeight="1.5",
                    spaceAfter="10pt",
                ),
                _h(2, "2. Empirical Evaluation & Benchmarks", font_size="13pt", spaceBefore="8pt", spaceAfter="6pt"),
                _table(
                    ["Workload Profile", "Dataset Size", "Legacy Load (s)", "Indexed Load (s)", "Peak RAM (MB)"],
                    [
                        ["Dense Financial XLSX", "250,000 rows", "18.4", {"text": "1.9", "bold": True}, "142"],
                        ["Telemetry CSV Log", "1,000,000 rows", "Timeout (>60s)", {"text": "3.8", "bold": True}, "198"],
                        ["Multi-Section DOCX", "48 pages / 9 tables", "1.4", {"text": "0.3", "bold": True}, "86"],
                    ],
                    header_bg="#1e293b",
                    colwidths=[155, 130, 110, 115, 110],
                ),
                _h(2, "3. References", font_size="13pt", spaceBefore="12pt", spaceAfter="4pt"),
                _ordered([
                    "ECMA International. Standard ECMA-376: Office Open XML File Formats, 5th Edition.",
                    "Kleppmann, M., et al. Local-First Software: You Own Your Data, in spite of the Cloud (Onward! 2019).",
                ]),
            ],
            footer_text="Manuscript Draft — Deskforge Academic Style",
            show_page_number=True,
            font_family="Georgia",
            font_size_pt=11.0,
            line_height=1.45,
            space_after_pt=6.0,
        )

    if normalized == "sop":
        return _wrap_doc(
            [
                _rich_p([_text_node("STANDARD OPERATING PROCEDURE", bold=True, color="#b45309", font_size="9.5pt")], spaceAfter="2pt"),
                _h(1, "Production Release Packaging & Verification", color="#0f172a", font_size="19pt", spaceAfter="8pt"),
                _kv_grid(
                    [
                        ("SOP Identifier", "SOP-ENG-042  (Rev 2.1)"),
                        ("Department", "Release Engineering & Quality Assurance"),
                        ("Effective Date", "December 9, 2026"),
                        ("Process Owner", "Platform Lead"),
                    ],
                    label_bg="#fffbeb",
                    accent="#b45309",
                    colwidths=[150, 470],
                ),
                _h(2, "1. Purpose & Scope", color="#92400e", spaceBefore="12pt", spaceAfter="4pt"),
                _p("Defines mandatory pre-flight checks, automated test execution, and signing procedures before publishing a new desktop release package.", spaceAfter="8pt"),
                _callout(
                    "Compliance & Safety Notice",
                    "Do NOT upload unsigned binaries or skip large-file regression checks. Verify license headers (GPL-3.0-or-later) are intact prior to packaging.",
                    accent="#b45309",
                ),
                _h(2, "2. Pre-Flight Checklist", color="#92400e", spaceBefore="10pt", spaceAfter="4pt"),
                _tasks([
                    (True, "Confirm clean working tree and updated version metadata"),
                    (False, "Run Python unit tests (.venv/bin/pytest) with 0 failures"),
                    (False, "Build all frontend workspaces (npm run typecheck && npm run build)"),
                    (False, "Smoke-test desktop launch for Writer, Sheets, Slides, and Home"),
                ]),
                _h(2, "3. Step-by-Step Procedure", color="#92400e", spaceBefore="10pt", spaceAfter="4pt"),
                _ordered([
                    [_text_node("Run Verification Suite: ", bold=True), _text_node("Execute pytest and ruff checks across core, apps, and tests.")],
                    [_text_node("Compile UI Bundles: ", bold=True), _text_node("Rebuild production assets and inspect bundle sizes for anomalies.")],
                    [_text_node("Package & Inspect: ", bold=True), _text_node("Build the target artifact and verify desktop file launchers.")],
                ]),
                _h(2, "4. Revision History", color="#92400e", spaceBefore="10pt", spaceAfter="6pt"),
                _table(
                    ["Version", "Date", "Author", "Summary of Changes"],
                    [
                        ["1.0", "2026-11-20", "Engineering", "Initial release SOP for Writer & Sheets"],
                        ["2.1", "2026-12-09", "Release Team", "Added Slides & Home verification checklist"],
                    ],
                    header_bg="#78350f",
                    colwidths=[75, 100, 125, 320],
                ),
            ],
            header_text="SOP-ENG-042 — Internal Operations",
            show_page_number=True,
        )

    if normalized == "newsletter":
        return _wrap_doc(
            [
                _rich_p([_text_node("MONTHLY PRODUCT DIGEST  •  ISSUE #12  •  DECEMBER 2026", bold=True, color="#0284c7", font_size="9.5pt")], spaceAfter="4pt"),
                _h(1, "What's New in Deskforge Winter Update", color="#0c4a6e", font_size="21pt", spaceAfter="8pt"),
                _hr(),
                _h(2, "Feature Spotlight: Studio-Grade Templates", color="#0369a1", spaceBefore="10pt", spaceAfter="6pt"),
                _callout(
                    "Faster Starts for Every Workflow",
                    "Deskforge now ships with 20+ professionally styled templates across Writer and Sheets—complete with live formulas, conditional formatting, embedded charts, and Word-accurate page typography.",
                    accent="#0284c7",
                ),
                _h(2, "By the Numbers This Month", color="#0369a1", spaceBefore="12pt", spaceAfter="6pt"),
                _table(
                    ["Metric", "This Release", "Impact"],
                    [
                        [{"text": "Spreadsheet Capacity", "bold": True}, "1,000,000+ rows", "Smooth SQLite-backed scrolling & instant search"],
                        [{"text": "Starter Formats", "bold": True}, "20+ Rich Templates", "Invoices, budgets, SOPs, academic papers & dashboards"],
                        [{"text": "Format Fidelity", "bold": True}, "DOCX / XLSX / PPTX", "Matches fonts, margins, gradients & slide ratios cleanly"],
                    ],
                    header_bg="#0369a1",
                    colwidths=[160, 150, 310],
                ),
                _h(2, "Upcoming Community & Engineering Highlights", color="#0369a1", spaceBefore="12pt", spaceAfter="6pt"),
                _tasks([
                    (True, "Shipped Default Light Mode with quick titlebar theme toggle"),
                    (True, "Bundled Deskforge Home + Writer + Sheets + Slides into one suite"),
                    (False, "Publish public user guide & keyboard shortcut cheat-sheet"),
                ]),
                _rich_p(
                    [_text_node("Thank you for building and testing offline-first Linux software with us!", italic=True, color="#475569")],
                    spaceBefore="12pt",
                ),
            ],
            footer_text="Deskforge Team Newsletter — Issue #12",
            show_page_number=True,
        )

    return empty_document()
