"""Built-in offline starter templates for Deskforge Writer."""

from __future__ import annotations

from typing import Any

from deskforge_writer.docx_io import default_header_footer, default_page_setup, empty_document

TEMPLATE_CATALOG: list[dict[str, str]] = [
    {
        "id": "blank",
        "name": "Blank Document",
        "description": "Clean page with standard margins.",
    },
    {
        "id": "resume",
        "name": "Clean Resume",
        "description": "Structured CV layout with summary, experience, and skills.",
    },
    {
        "id": "report",
        "name": "Project Report",
        "description": "Executive summary, findings table, and recommendations.",
    },
    {
        "id": "letter",
        "name": "Formal Letter",
        "description": "Sender header, date, salutation, body, and sign-off.",
    },
]


def list_templates() -> list[dict[str, str]]:
    """Return metadata for built-in starter templates."""
    return [dict(item) for item in TEMPLATE_CATALOG]


def _p(text: str = "", **attrs: Any) -> dict[str, Any]:
    node: dict[str, Any] = {"type": "paragraph"}
    if attrs:
        node["attrs"] = attrs
    if text:
        node["content"] = [{"type": "text", "text": text}]
    return node


def _h(level: int, text: str, **attrs: Any) -> dict[str, Any]:
    return {
        "type": "heading",
        "attrs": {"level": level, **attrs},
        "content": [{"type": "text", "text": text}],
    }


def _hr() -> dict[str, Any]:
    return {"type": "horizontalRule"}


def _bullets(items: list[str]) -> dict[str, Any]:
    return {
        "type": "bulletList",
        "attrs": {"bulletStyle": "disc"},
        "content": [
            {"type": "listItem", "content": [_p(item)]}
            for item in items
        ],
    }


def get_template_doc(template_id: str) -> dict[str, Any]:
    """Build a TipTap document JSON structure for the requested template ID."""
    normalized = (template_id or "blank").strip().lower()

    if normalized == "resume":
        return {
            "type": "doc",
            "content": [
                _h(1, "Your Full Name", textAlign="left", spaceAfter="0pt"),
                _p(
                    "City, Country  •  email@example.com  •  +1 (555) 010-2000",
                    spaceAfter="12pt",
                ),
                _hr(),
                _h(2, "Summary", spaceBefore="12pt", spaceAfter="6pt"),
                _p(
                    "Concise 2–3 sentence overview highlighting your experience, core strengths, and impact.",
                    spaceAfter="12pt",
                ),
                _h(2, "Experience", spaceBefore="6pt", spaceAfter="6pt"),
                {
                    "type": "paragraph",
                    "attrs": {"spaceAfter": "0pt"},
                    "content": [
                        {"type": "text", "text": "Senior Role Title", "marks": [{"type": "bold"}]},
                        {"type": "text", "text": " — Company Name (2023 – Present)"},
                    ],
                },
                _bullets([
                    "Delivered measurable outcome or project milestone using key skills.",
                    "Collaborated across teams to improve reliability and delivery speed.",
                ]),
                _h(2, "Education", spaceBefore="12pt", spaceAfter="6pt"),
                _p("Degree Name — University Name (Year)", spaceAfter="12pt"),
                _h(2, "Skills", spaceBefore="6pt", spaceAfter="6pt"),
                _p("Skill One, Skill Two, Skill Three, Tooling & Collaboration"),
            ],
            "pageSetup": default_page_setup(),
            "headerFooter": default_header_footer(),
        }

    if normalized == "report":
        return {
            "type": "doc",
            "content": [
                _h(1, "Project Report Title", spaceAfter="6pt"),
                _p("Prepared by: Author Name  |  Date: December 2026", spaceAfter="12pt"),
                _hr(),
                _h(2, "1. Executive Summary", spaceBefore="12pt", spaceAfter="6pt"),
                _p(
                    "Summarize the project scope, primary findings, and key recommendations in one clear paragraph.",
                    spaceAfter="12pt",
                ),
                _h(2, "2. Key Metrics & Findings", spaceBefore="6pt", spaceAfter="6pt"),
                {
                    "type": "table",
                    "content": [
                        {
                            "type": "tableRow",
                            "content": [
                                {"type": "tableHeader", "attrs": {"backgroundColor": "#f1f5f9"}, "content": [_p("Area")]},
                                {"type": "tableHeader", "attrs": {"backgroundColor": "#f1f5f9"}, "content": [_p("Status")]},
                                {"type": "tableHeader", "attrs": {"backgroundColor": "#f1f5f9"}, "content": [_p("Notes")]},
                            ],
                        },
                        {
                            "type": "tableRow",
                            "content": [
                                {"type": "tableCell", "content": [_p("Milestone A")]},
                                {"type": "tableCell", "content": [_p("On Track")]},
                                {"type": "tableCell", "content": [_p("Initial deliverable verified")]},
                            ],
                        },
                        {
                            "type": "tableRow",
                            "content": [
                                {"type": "tableCell", "content": [_p("Milestone B")]},
                                {"type": "tableCell", "content": [_p("In Review")]},
                                {"type": "tableCell", "content": [_p("Pending final sign-off")]},
                            ],
                        },
                    ],
                },
                _h(2, "3. Next Steps", spaceBefore="12pt", spaceAfter="6pt"),
                _bullets([
                    "Confirm action owners and target dates.",
                    "Schedule follow-up review meeting.",
                ]),
            ],
            "pageSetup": default_page_setup(),
            "headerFooter": {
                "headerText": "Project Report",
                "footerText": "",
                "showPageNumber": True,
            },
        }

    if normalized == "letter":
        return {
            "type": "doc",
            "content": [
                _p("Your Name", spaceAfter="0pt"),
                _p("Street Address, City, Postal Code", spaceAfter="0pt"),
                _p("email@example.com", spaceAfter="18pt"),
                _p("Date: December 6, 2026", spaceAfter="18pt"),
                _p("Recipient Name", spaceAfter="0pt"),
                _p("Organization Name", spaceAfter="0pt"),
                _p("Recipient Address", spaceAfter="18pt"),
                _p("Dear Recipient,", spaceAfter="12pt"),
                _p(
                    "I am writing to share clear details regarding the subject matter. Keep your opening paragraph focused and direct.",
                    spaceAfter="12pt",
                ),
                _p(
                    "Add supporting details, dates, or requested next steps in the second paragraph.",
                    spaceAfter="18pt",
                ),
                _p("Sincerely,", spaceAfter="18pt"),
                _p("Your Name"),
            ],
            "pageSetup": default_page_setup(),
            "headerFooter": default_header_footer(),
        }

    return empty_document()
