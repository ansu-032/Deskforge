"""Built-in offline starter templates for Deskforge Sheets."""

from __future__ import annotations

from typing import Any

from deskforge_sheets.xlsx_io import empty_sheet, empty_workbook

TEMPLATE_CATALOG: list[dict[str, str]] = [
    {
        "id": "blank",
        "name": "Blank Workbook",
        "description": "Empty spreadsheet ready for formulas and data.",
    },
    {
        "id": "budget",
        "name": "Monthly Budget",
        "description": "Income, expense categories, and live SUM totals.",
    },
    {
        "id": "tracker",
        "name": "Expense Tracker",
        "description": "Dated expense log formatted in currency.",
    },
]


def list_templates() -> list[dict[str, str]]:
    """Return metadata for built-in Sheets starter templates."""
    return [dict(item) for item in TEMPLATE_CATALOG]


def _cell(raw: str, **style: Any) -> dict[str, Any]:
    out: dict[str, Any] = {"raw": raw, "value": raw}
    if style:
        out["style"] = style
    return out


def get_template_workbook(template_id: str) -> dict[str, Any]:
    """Build a Deskforge Sheets workbook JSON for the requested template ID."""
    normalized = (template_id or "blank").strip().lower()

    if normalized == "budget":
        sheet = empty_sheet("Budget")
        sheet["frozenRows"] = 1
        sheet["colWidths"] = {"0": 190, "1": 120, "2": 120, "3": 120}
        sheet["cells"] = {
            "0,0": _cell("Category", bold=True, backgroundColor="#e2e8f0"),
            "0,1": _cell("Planned", bold=True, textAlign="right", backgroundColor="#e2e8f0"),
            "0,2": _cell("Actual", bold=True, textAlign="right", backgroundColor="#e2e8f0"),
            "0,3": _cell("Difference", bold=True, textAlign="right", backgroundColor="#e2e8f0"),
            "1,0": _cell("Housing / Rent"),
            "1,1": _cell("1200", numberFormat="currency_usd"),
            "1,2": _cell("1200", numberFormat="currency_usd"),
            "1,3": _cell("=B2-C2", numberFormat="currency_usd"),
            "2,0": _cell("Groceries"),
            "2,1": _cell("450", numberFormat="currency_usd"),
            "2,2": _cell("410", numberFormat="currency_usd"),
            "2,3": _cell("=B3-C3", numberFormat="currency_usd"),
            "3,0": _cell("Utilities & Internet"),
            "3,1": _cell("180", numberFormat="currency_usd"),
            "3,2": _cell("165", numberFormat="currency_usd"),
            "3,3": _cell("=B4-C4", numberFormat="currency_usd"),
            "4,0": _cell("Transport"),
            "4,1": _cell("150", numberFormat="currency_usd"),
            "4,2": _cell("120", numberFormat="currency_usd"),
            "4,3": _cell("=B5-C5", numberFormat="currency_usd"),
            "5,0": _cell("Total Expenses", bold=True, backgroundColor="#f8fafc"),
            "5,1": _cell("=SUM(B2:B5)", bold=True, numberFormat="currency_usd", backgroundColor="#f8fafc"),
            "5,2": _cell("=SUM(C2:C5)", bold=True, numberFormat="currency_usd", backgroundColor="#f8fafc"),
            "5,3": _cell("=SUM(D2:D5)", bold=True, numberFormat="currency_usd", backgroundColor="#f8fafc"),
        }
        return {"activeSheetIndex": 0, "sheets": [sheet]}

    if normalized == "tracker":
        sheet = empty_sheet("Expenses")
        sheet["frozenRows"] = 1
        sheet["colWidths"] = {"0": 120, "1": 180, "2": 140, "3": 120}
        sheet["cells"] = {
            "0,0": _cell("Date", bold=True, backgroundColor="#dbeafe"),
            "0,1": _cell("Description", bold=True, backgroundColor="#dbeafe"),
            "0,2": _cell("Category", bold=True, backgroundColor="#dbeafe"),
            "0,3": _cell("Amount", bold=True, textAlign="right", backgroundColor="#dbeafe"),
            "1,0": _cell("2026-12-01", numberFormat="date"),
            "1,1": _cell("Office Stationery"),
            "1,2": _cell("Supplies"),
            "1,3": _cell("24.50", numberFormat="currency_usd"),
            "2,0": _cell("2026-12-03", numberFormat="date"),
            "2,1": _cell("Team Lunch"),
            "2,2": _cell("Meals"),
            "2,3": _cell("68.00", numberFormat="currency_usd"),
            "4,2": _cell("Total", bold=True),
            "4,3": _cell("=SUM(D2:D3)", bold=True, numberFormat="currency_usd", backgroundColor="#f1f5f9"),
        }
        return {"activeSheetIndex": 0, "sheets": [sheet]}

    return empty_workbook()
