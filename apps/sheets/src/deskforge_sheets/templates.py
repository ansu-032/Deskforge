"""Built-in offline starter templates for Deskforge Sheets."""

from __future__ import annotations

from typing import Any

from deskforge_sheets.xlsx_io import empty_sheet, empty_workbook

TEMPLATE_CATALOG: list[dict[str, str]] = [
    {
        "id": "blank",
        "name": "Blank Workbook",
        "description": "Clean spreadsheet grid ready for formulas, charts, and data.",
    },
    {
        "id": "budget",
        "name": "Monthly Budget",
        "description": "Multi-tab planner with income KPIs, variance alerts, and comparison chart.",
    },
    {
        "id": "tracker",
        "name": "Expense Ledger",
        "description": "Filterable expense log with SUMIF category breakdown and pie chart.",
    },
    {
        "id": "invoice",
        "name": "Client Invoice",
        "description": "Automated line-item billing, discounts, tax calculation, and balance due.",
    },
    {
        "id": "sales_dashboard",
        "name": "Sales Dashboard",
        "description": "Multi-sheet quarterly revenue tracker with KPIs, conditional rules, and charts.",
    },
    {
        "id": "inventory",
        "name": "Inventory & Reorder",
        "description": "Stock valuation, profit margins, and automated low-stock reorder alerts.",
    },
    {
        "id": "gradebook",
        "name": "Student Gradebook",
        "description": "Weighted grading rubric, automatic letter grades, pass stats, and score chart.",
    },
    {
        "id": "project_timeline",
        "name": "Project Tracker",
        "description": "Sprint task list with completion formulas, hour tracking, and priority highlights.",
    },
    {
        "id": "payroll",
        "name": "Payroll Register",
        "description": "Employee compensation, tax/benefit deductions, net pay, and department totals.",
    },
    {
        "id": "emi_loan",
        "name": "Loan & EMI Schedule",
        "description": "Interactive EMI calculator with 12-month amortization schedule and balance chart.",
    },
]


def list_templates() -> list[dict[str, str]]:
    """Return metadata for built-in Sheets starter templates."""
    return [dict(item) for item in TEMPLATE_CATALOG]


_BORDER_THIN = {"top": True, "right": True, "bottom": True, "left": True, "style": "thin", "color": "#cbd5e1"}
_BORDER_HEADER = {"top": True, "right": True, "bottom": True, "left": True, "style": "medium", "color": "#1e293b"}
_BORDER_TOTAL = {"top": True, "bottom": True, "style": "double", "color": "#0f172a"}


def _cell(raw: str, value: Any | None = None, **style: Any) -> dict[str, Any]:
    out: dict[str, Any] = {"raw": raw, "value": raw if value is None else value}
    if style:
        out["style"] = style
    return out


def _banner(
    sheet: dict[str, Any],
    row: int,
    end_col: int,
    title: str,
    *,
    bg: str = "#1e3a8a",
    fg: str = "#ffffff",
    font_size: int = 14,
) -> None:
    cells = sheet["cells"]
    cells[f"{row},0"] = _cell(
        title,
        bold=True,
        fontSize=font_size,
        color=fg,
        backgroundColor=bg,
        textAlign="left",
    )
    for col in range(1, end_col + 1):
        cells[f"{row},{col}"] = _cell("", backgroundColor=bg)
    sheet["merges"].append({"startRow": row, "startCol": 0, "endRow": row, "endCol": end_col})
    sheet["rowHeights"][str(row)] = 34


def _header_row(
    sheet: dict[str, Any],
    row: int,
    headers: list[tuple[str, str]],
    *,
    bg: str = "#0f172a",
    fg: str = "#ffffff",
) -> None:
    for col, (label, align) in enumerate(headers):
        sheet["cells"][f"{row},{col}"] = _cell(
            label,
            bold=True,
            color=fg,
            backgroundColor=bg,
            textAlign=align,
            border=_BORDER_HEADER,
        )
    sheet["rowHeights"][str(row)] = 28


def _cf_rule(
    rule_id: str,
    sr: int,
    sc: int,
    er: int,
    ec: int,
    op: str,
    val1: str,
    bg: str,
    *,
    fg: str | None = None,
    val2: str | None = None,
) -> dict[str, Any]:
    rule: dict[str, Any] = {
        "id": rule_id,
        "range": {"startRow": sr, "startCol": sc, "endRow": er, "endCol": ec},
        "operator": op,
        "value1": val1,
        "backgroundColor": bg,
    }
    if fg:
        rule["color"] = fg
    if val2 is not None:
        rule["value2"] = val2
    return rule


def _build_budget_workbook() -> dict[str, Any]:
    s1 = empty_sheet("Budget")
    s1["frozenRows"] = 5
    s1["colWidths"] = {"0": 210, "1": 125, "2": 125, "3": 125, "4": 110}
    _banner(s1, 0, 4, "MONTHLY HOUSEHOLD & OPERATIONS BUDGET", bg="#1e3a8a")

    c = s1["cells"]
    # KPI strip (rows 1-2 -> Excel 2-3)
    kpis = [
        ("Monthly Income", "4200", "currency_usd", "#eff6ff"),
        ("Total Planned", "=B14", "currency_usd", "#f8fafc"),
        ("Total Actual", "=C14", "currency_usd", "#f8fafc"),
        ("Net Savings", "=A3-C3", "currency_usd", "#ecfdf5"),
        ("Savings Rate", "=D3/A3", "percent", "#ecfdf5"),
    ]
    for col, (lbl, formula, fmt, bg) in enumerate(kpis):
        c[f"1,{col}"] = _cell(lbl, bold=True, fontSize=10, color="#475569", backgroundColor=bg, border=_BORDER_THIN)
        c[f"2,{col}"] = _cell(formula, bold=True, fontSize=12, numberFormat=fmt, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    _header_row(
        s1,
        4,
        [("Category", "left"), ("Planned", "right"), ("Actual", "right"), ("Difference", "right"), ("% Used", "right")],
        bg="#1e293b",
    )

    categories = [
        ("Housing & Utilities", "1350", "1350"),
        ("Groceries & Dining", "520", "485"),
        ("Transportation & Fuel", "220", "245"),
        ("Internet & Phone", "95", "95"),
        ("Healthcare & Insurance", "260", "240"),
        ("Subscriptions & Software", "110", "130"),
        ("Education & Books", "150", "115"),
        ("Discretionary & Leisure", "250", "210"),
    ]
    start_r = 5  # Excel row 6
    for idx, (cat, planned, actual) in enumerate(categories):
        r = start_r + idx
        er = r + 1
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        c[f"{r},0"] = _cell(cat, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},1"] = _cell(planned, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},2"] = _cell(actual, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},3"] = _cell(f"=B{er}-C{er}", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},4"] = _cell(f"=C{er}/B{er}", numberFormat="percent", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    tot_r = start_r + len(categories)  # index 13 -> Excel row 14
    c[f"{tot_r},0"] = _cell("Total Expenses", bold=True, backgroundColor="#e2e8f0", border=_BORDER_TOTAL)
    c[f"{tot_r},1"] = _cell("=SUM(B6:B13)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#e2e8f0", border=_BORDER_TOTAL)
    c[f"{tot_r},2"] = _cell("=SUM(C6:C13)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#e2e8f0", border=_BORDER_TOTAL)
    c[f"{tot_r},3"] = _cell("=SUM(D6:D13)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#e2e8f0", border=_BORDER_TOTAL)
    c[f"{tot_r},4"] = _cell("=C14/B14", bold=True, numberFormat="percent", textAlign="right", backgroundColor="#e2e8f0", border=_BORDER_TOTAL)

    s1["conditionalRules"] = [
        _cf_rule("cf_over", 5, 3, 12, 3, "lt", "0", "#fee2e2", fg="#991b1b"),
        _cf_rule("cf_under", 5, 3, 12, 3, "gt", "0", "#dcfce7", fg="#166534"),
    ]
    s1["charts"] = [
        {
            "id": "chart_budget",
            "type": "bar",
            "title": "Planned vs Actual Spend by Category",
            "dataRange": "A5:C13",
            "x": 620,
            "y": 42,
            "width": 410,
            "height": 270,
        }
    ]

    # Second tab: Annual Summary linked directly to Budget sheet
    s2 = empty_sheet("Annual Summary")
    s2["frozenRows"] = 3
    s2["colWidths"] = {"0": 140, "1": 140, "2": 140, "3": 140}
    _banner(s2, 0, 3, "ANNUAL CASHFLOW PROJECTION (LINKED)", bg="#0f766e")
    _header_row(s2, 2, [("Quarter", "left"), ("Projected Income", "right"), ("Projected Expenses", "right"), ("Projected Savings", "right")], bg="#134e4a")
    c2 = s2["cells"]
    for q_idx, label in enumerate(["Q1 (Jan–Mar)", "Q2 (Apr–Jun)", "Q3 (Jul–Sep)", "Q4 (Oct–Dec)"]):
        r = 3 + q_idx
        er = r + 1
        bg = "#f8fafc" if q_idx % 2 == 1 else "#ffffff"
        c2[f"{r},0"] = _cell(label, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        c2[f"{r},1"] = _cell("=Budget!A3*3", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c2[f"{r},2"] = _cell("=Budget!C14*3", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c2[f"{r},3"] = _cell(f"=B{er}-C{er}", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
    c2["7,0"] = _cell("Annual Total", bold=True, backgroundColor="#ccfbf1", border=_BORDER_TOTAL)
    c2["7,1"] = _cell("=SUM(B4:B7)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#ccfbf1", border=_BORDER_TOTAL)
    c2["7,2"] = _cell("=SUM(C4:C7)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#ccfbf1", border=_BORDER_TOTAL)
    c2["7,3"] = _cell("=SUM(D4:D7)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#ccfbf1", border=_BORDER_TOTAL)

    return {"activeSheetIndex": 0, "sheets": [s1, s2]}


def _build_tracker_workbook() -> dict[str, Any]:
    s = empty_sheet("Expenses")
    s["frozenRows"] = 5
    s["colWidths"] = {"0": 115, "1": 150, "2": 210, "3": 125, "4": 100, "5": 115}
    _banner(s, 0, 5, "BUSINESS & TAX EXPENSE LEDGER", bg="#4338ca")

    c = s["cells"]
    c["1,0"] = _cell("Total Spend", bold=True, backgroundColor="#eef2ff", border=_BORDER_THIN)
    c["2,0"] = _cell("=SUM(F6:F13)", bold=True, fontSize=12, numberFormat="currency_usd", textAlign="right", backgroundColor="#eef2ff", border=_BORDER_THIN)
    c["1,1"] = _cell("Deductible Spend", bold=True, backgroundColor="#ecfdf5", border=_BORDER_THIN)
    c["2,1"] = _cell('=SUMIF(E6:E13,"Yes",F6:F13)', bold=True, fontSize=12, numberFormat="currency_usd", textAlign="right", backgroundColor="#ecfdf5", border=_BORDER_THIN)
    c["1,2"] = _cell("Average Expense", bold=True, backgroundColor="#f8fafc", border=_BORDER_THIN)
    c["2,2"] = _cell("=AVERAGE(F6:F13)", bold=True, fontSize=12, numberFormat="currency_usd", textAlign="right", backgroundColor="#f8fafc", border=_BORDER_THIN)
    c["1,3"] = _cell("Entries", bold=True, backgroundColor="#f8fafc", border=_BORDER_THIN)
    c["2,3"] = _cell("=COUNT(F6:F13)", bold=True, fontSize=12, textAlign="right", backgroundColor="#f8fafc", border=_BORDER_THIN)

    _header_row(
        s,
        4,
        [("Date", "left"), ("Merchant", "left"), ("Description", "left"), ("Category", "left"), ("Deductible", "center"), ("Amount", "right")],
        bg="#312e81",
    )
    entries = [
        ("2026-12-01", "Staples Office", "Printer toner & paper reams", "Supplies", "Yes", "64.50"),
        ("2026-12-02", "Bistro Cafe", "Client onboarding lunch", "Meals", "Yes", "82.00"),
        ("2026-12-03", "FastFiber ISP", "Monthly studio fiber line", "Utilities", "Yes", "89.00"),
        ("2026-12-04", "Metro Rail", "Site visit transit pass", "Travel", "Yes", "34.00"),
        ("2026-12-05", "CloudHost Ltd", "Backup storage tier upgrade", "Software", "Yes", "145.00"),
        ("2026-12-06", "Corner Roasters", "Team coffee supplies", "Meals", "No", "28.50"),
        ("2026-12-07", "Hardware Hub", "USB-C dock & cables", "Supplies", "Yes", "118.00"),
        ("2026-12-08", "Express Cab", "Airport transfer", "Travel", "Yes", "52.00"),
    ]
    for idx, (dt_s, merch, desc, cat, ded, amt) in enumerate(entries):
        r = 5 + idx
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        c[f"{r},0"] = _cell(dt_s, numberFormat="date", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},1"] = _cell(merch, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},2"] = _cell(desc, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},3"] = _cell(cat, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},4"] = _cell(ded, textAlign="center", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},5"] = _cell(amt, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    # Category Summary Table below ledger (rows 15..20)
    _header_row(s, 15, [("Category Summary", "left"), ("Items", "right"), ("Total", "right")], bg="#4338ca")
    for idx, cat in enumerate(["Supplies", "Meals", "Utilities", "Travel", "Software"]):
        r = 16 + idx
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        c[f"{r},0"] = _cell(cat, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},1"] = _cell(f'=COUNTIF(D6:D13,"{cat}")', textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},2"] = _cell(f'=SUMIF(D6:D13,"{cat}",F6:F13)', numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    s["autoFilterRange"] = {"startRow": 4, "startCol": 0, "endRow": 12, "endCol": 5}
    s["conditionalRules"] = [
        _cf_rule("cf_high_exp", 5, 5, 12, 5, "gt", "100", "#fef3c7", fg="#92400e"),
    ]
    s["charts"] = [
        {
            "id": "chart_exp_pie",
            "type": "pie",
            "title": "Spend by Category",
            "dataRange": "A16:C21",
            "x": 520,
            "y": 320,
            "width": 360,
            "height": 250,
        }
    ]
    return {"activeSheetIndex": 0, "sheets": [s]}


def _build_invoice_workbook() -> dict[str, Any]:
    s = empty_sheet("Invoice")
    s["frozenRows"] = 8
    s["colWidths"] = {"0": 100, "1": 240, "2": 75, "3": 115, "4": 95, "5": 125}
    _banner(s, 0, 5, "INVOICE  •  NOVA STUDIO DIGITAL LLC", bg="#0f766e", font_size=15)

    c = s["cells"]
    meta_rows = [
        ("Bill To:", "Northstar Retail Corp", "", "Invoice #:", "INV-2026-1048"),
        ("Address:", "88 Harbor Blvd, Seattle, WA", "", "Issue Date:", "2026-12-09"),
        ("Email:", "ap@northstar.example", "", "Due Date:", "2026-12-23"),
        ("Terms:", "Net 14 Days", "", "Tax Rate:", "0.085"),
    ]
    for idx, (l1, v1, _, l2, v2) in enumerate(meta_rows):
        r = 2 + idx
        c[f"{r},0"] = _cell(l1, bold=True, color="#0f766e", backgroundColor="#f0fdfa", border=_BORDER_THIN)
        c[f"{r},1"] = _cell(v1, border=_BORDER_THIN)
        c[f"{r},3"] = _cell(l2, bold=True, color="#0f766e", backgroundColor="#f0fdfa", border=_BORDER_THIN)
        fmt = "percent" if l2 == "Tax Rate:" else ("date" if "Date" in l2 else "auto")
        c[f"{r},4"] = _cell(v2, numberFormat=fmt, border=_BORDER_THIN)

    _header_row(
        s,
        7,
        [("Item Code", "left"), ("Description", "left"), ("Qty", "right"), ("Unit Price", "right"), ("Discount", "right"), ("Line Total", "right")],
        bg="#134e4a",
    )
    items = [
        ("DEV-101", "Frontend Architecture & Theme System", "24", "125", "0"),
        ("DEV-204", "OOXML Parser & Spreadsheet Streaming", "18", "140", "0.05"),
        ("QA-301", "Automated Test Suite & Regression QA", "12", "110", "0"),
        ("PKG-108", "Linux Snap Packaging & Desktop Launchers", "8", "115", "0"),
        ("DOC-012", "Administrator Onboarding Guide", "1", "450", "0.10"),
    ]
    for idx, (code, desc, qty, price, disc) in enumerate(items):
        r = 8 + idx
        er = r + 1
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        c[f"{r},0"] = _cell(code, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},1"] = _cell(desc, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},2"] = _cell(qty, numberFormat="number", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},3"] = _cell(price, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},4"] = _cell(disc, numberFormat="percent", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},5"] = _cell(f"=C{er}*D{er}*(1-E{er})", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    # Summary rows (14..18 -> Excel 15..19)
    summary = [
        (14, "Subtotal", "=SUM(F9:F13)", "#f8fafc", False),
        (15, "Tax (Uses Tax Rate E6)", "=ROUND(F15*E6,2)", "#ffffff", False),
        (16, "Grand Total", "=F15+F16", "#f0fdfa", True),
        (17, "Deposit Paid", "1500", "#ffffff", False),
        (18, "BALANCE DUE", "=F17-F18", "#ccfbf1", True),
    ]
    for r, label, formula, bg, is_bold in summary:
        c[f"{r},4"] = _cell(label, bold=is_bold, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},5"] = _cell(formula, bold=is_bold, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_TOTAL if is_bold else _BORDER_THIN)

    return {"activeSheetIndex": 0, "sheets": [s]}


def _build_sales_dashboard_workbook() -> dict[str, Any]:
    s1 = empty_sheet("Dashboard")
    s1["frozenRows"] = 5
    s1["colWidths"] = {"0": 150, "1": 105, "2": 105, "3": 105, "4": 105, "5": 115, "6": 115, "7": 110}
    _banner(s1, 0, 7, "QUARTERLY SALES & REVENUE DASHBOARD", bg="#1d4ed8")
    c = s1["cells"]

    kpis = [
        ("Total Revenue", "=F11", "currency_usd", "#eff6ff"),
        ("Annual Target", "=G11", "currency_usd", "#f8fafc"),
        ("Overall Attainment", "=F11/G11", "percent", "#ecfdf5"),
        ("Top Region Rev", "=MAX(F6:F10)", "currency_usd", "#eff6ff"),
        ("Avg Region Rev", "=AVERAGE(F6:F10)", "currency_usd", "#f8fafc"),
    ]
    for idx, (lbl, formula, fmt, bg) in enumerate(kpis):
        c[f"1,{idx}"] = _cell(lbl, bold=True, fontSize=10, color="#334155", backgroundColor=bg, border=_BORDER_THIN)
        c[f"2,{idx}"] = _cell(formula, bold=True, fontSize=12, numberFormat=fmt, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    _header_row(
        s1,
        4,
        [("Region", "left"), ("Q1", "right"), ("Q2", "right"), ("Q3", "right"), ("Q4", "right"), ("Full Year", "right"), ("Target", "right"), ("Attainment", "right")],
        bg="#1e293b",
    )
    regions = [
        ("North America", "142000", "158000", "169000", "194000", "640000"),
        ("Europe (EMEA)", "118000", "124000", "131000", "149000", "520000"),
        ("Asia Pacific", "96000", "112000", "129000", "148000", "450000"),
        ("Latin America", "44000", "47000", "49000", "52000", "225000"),
        ("Middle East", "38000", "42000", "46000", "54000", "180000"),
    ]
    for idx, (reg, q1, q2, q3, q4, target) in enumerate(regions):
        r = 5 + idx
        er = r + 1
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        c[f"{r},0"] = _cell(reg, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        for q_i, q_val in enumerate((q1, q2, q3, q4), start=1):
            c[f"{r},{q_i}"] = _cell(q_val, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},5"] = _cell(f"=SUM(B{er}:E{er})", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},6"] = _cell(target, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},7"] = _cell(f"=F{er}/G{er}", numberFormat="percent", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    c["10,0"] = _cell("Total", bold=True, backgroundColor="#dbeafe", border=_BORDER_TOTAL)
    for col_idx, col_let in enumerate(("B", "C", "D", "E", "F", "G"), start=1):
        c[f"10,{col_idx}"] = _cell(f"=SUM({col_let}6:{col_let}10)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#dbeafe", border=_BORDER_TOTAL)
    c["10,7"] = _cell("=F11/G11", bold=True, numberFormat="percent", textAlign="right", backgroundColor="#dbeafe", border=_BORDER_TOTAL)

    s1["conditionalRules"] = [
        _cf_rule("cf_goal_met", 5, 7, 9, 7, "gt", "0.999", "#dcfce7", fg="#166534"),
        _cf_rule("cf_goal_low", 5, 7, 9, 7, "lt", "0.9", "#fef3c7", fg="#92400e"),
    ]
    s1["charts"] = [
        {
            "id": "chart_sales_q",
            "type": "bar",
            "title": "Quarterly Revenue by Region",
            "dataRange": "A5:E10",
            "x": 36,
            "y": 330,
            "width": 420,
            "height": 250,
        },
        {
            "id": "chart_sales_line",
            "type": "line",
            "title": "Full Year vs Target",
            "dataRange": "A5:G10",
            "x": 480,
            "y": 330,
            "width": 410,
            "height": 250,
        },
    ]

    s2 = empty_sheet("Deal Pipeline")
    s2["frozenRows"] = 3
    s2["colWidths"] = {"0": 180, "1": 140, "2": 120, "3": 100, "4": 130}
    _banner(s2, 0, 4, "ACTIVE ENTERPRISE DEAL PIPELINE", bg="#1e40af")
    _header_row(s2, 2, [("Account", "left"), ("Stage", "left"), ("Deal Value", "right"), ("Win Prob", "right"), ("Weighted Value", "right")], bg="#1e293b")
    c2 = s2["cells"]
    deals = [
        ("Meridian Manufacturing", "Negotiation", "85000", "0.80"),
        ("Crestline Healthcare", "Proposal", "120000", "0.55"),
        ("Summit Logistics", "Discovery", "64000", "0.30"),
        ("Aurora Energy", "Closed Won", "95000", "1.00"),
    ]
    for idx, (acct, stage, val, prob) in enumerate(deals):
        r = 3 + idx
        er = r + 1
        c2[f"{r},0"] = _cell(acct, bold=True, border=_BORDER_THIN)
        c2[f"{r},1"] = _cell(stage, border=_BORDER_THIN)
        c2[f"{r},2"] = _cell(val, numberFormat="currency_usd", textAlign="right", border=_BORDER_THIN)
        c2[f"{r},3"] = _cell(prob, numberFormat="percent", textAlign="right", border=_BORDER_THIN)
        c2[f"{r},4"] = _cell(f"=C{er}*D{er}", numberFormat="currency_usd", textAlign="right", border=_BORDER_THIN)
    c2["7,0"] = _cell("Weighted Pipeline Total", bold=True, backgroundColor="#eff6ff", border=_BORDER_TOTAL)
    c2["7,2"] = _cell("=SUM(C4:C7)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#eff6ff", border=_BORDER_TOTAL)
    c2["7,4"] = _cell("=SUM(E4:E7)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#eff6ff", border=_BORDER_TOTAL)

    return {"activeSheetIndex": 0, "sheets": [s1, s2]}


def _build_inventory_workbook() -> dict[str, Any]:
    s = empty_sheet("Inventory")
    s["frozenRows"] = 5
    s["colWidths"] = {"0": 95, "1": 185, "2": 115, "3": 100, "4": 105, "5": 95, "6": 90, "7": 95, "8": 120, "9": 110}
    _banner(s, 0, 9, "WAREHOUSE INVENTORY & REORDER CONTROL", bg="#0369a1")
    c = s["cells"]

    c["1,0"] = _cell("Total SKUs", bold=True, backgroundColor="#f0f9ff", border=_BORDER_THIN)
    c["2,0"] = _cell("=COUNTA(A6:A13)", bold=True, textAlign="right", backgroundColor="#f0f9ff", border=_BORDER_THIN)
    c["1,1"] = _cell("Total Units in Stock", bold=True, backgroundColor="#f0f9ff", border=_BORDER_THIN)
    c["2,1"] = _cell("=SUM(G6:G13)", bold=True, textAlign="right", backgroundColor="#f0f9ff", border=_BORDER_THIN)
    c["1,2"] = _cell("Inventory Valuation", bold=True, backgroundColor="#ecfdf5", border=_BORDER_THIN)
    c["2,2"] = _cell("=SUM(I6:I13)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#ecfdf5", border=_BORDER_THIN)
    c["1,3"] = _cell("Reorder Alerts", bold=True, backgroundColor="#fef2f2", border=_BORDER_THIN)
    c["2,3"] = _cell('=COUNTIF(J6:J13,"REORDER")', bold=True, color="#b91c1c", textAlign="right", backgroundColor="#fef2f2", border=_BORDER_THIN)

    _header_row(
        s,
        4,
        [
            ("SKU", "left"), ("Product Name", "left"), ("Category", "left"),
            ("Unit Cost", "right"), ("Retail Price", "right"), ("Margin %", "right"),
            ("In Stock", "right"), ("Reorder Pt", "right"), ("Stock Value", "right"), ("Status", "center"),
        ],
        bg="#0c4a6e",
    )
    rows = [
        ("SKU-101", "Ergonomic Keyboard", "Peripherals", "42", "79", "48", "20"),
        ("SKU-102", "Wireless Vertical Mouse", "Peripherals", "24", "49", "14", "25"),
        ("SKU-103", "27\" 4K IPS Monitor", "Displays", "215", "349", "22", "10"),
        ("SKU-104", "Thunderbolt 4 Dock", "Accessories", "110", "189", "7", "15"),
        ("SKU-105", "Aluminum Laptop Stand", "Accessories", "18", "39", "64", "20"),
        ("SKU-106", "NVMe SSD 2TB", "Storage", "88", "145", "19", "15"),
        ("SKU-107", "Noise-Canceling Headset", "Audio", "65", "129", "9", "12"),
        ("SKU-108", "USB-C Braided Cable 2m", "Cables", "4.50", "14.99", "140", "40"),
    ]
    for idx, (sku, name, cat, cost, price, stock, reord) in enumerate(rows):
        r = 5 + idx
        er = r + 1
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        c[f"{r},0"] = _cell(sku, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},1"] = _cell(name, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},2"] = _cell(cat, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},3"] = _cell(cost, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},4"] = _cell(price, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},5"] = _cell(f"=(E{er}-D{er})/E{er}", numberFormat="percent", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},6"] = _cell(stock, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},7"] = _cell(reord, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},8"] = _cell(f"=D{er}*G{er}", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},9"] = _cell(f'=IF(G{er}<=H{er},"REORDER","OK")', bold=True, textAlign="center", backgroundColor=bg, border=_BORDER_THIN)

    s["autoFilterRange"] = {"startRow": 4, "startCol": 0, "endRow": 12, "endCol": 9}
    s["conditionalRules"] = [
        _cf_rule("cf_reorder", 5, 9, 12, 9, "contains", "REORDER", "#fee2e2", fg="#991b1b"),
        _cf_rule("cf_ok", 5, 9, 12, 9, "equals", "OK", "#dcfce7", fg="#166534"),
    ]
    return {"activeSheetIndex": 0, "sheets": [s]}


def _build_gradebook_workbook() -> dict[str, Any]:
    s = empty_sheet("Gradebook")
    s["frozenRows"] = 5
    s["colWidths"] = {"0": 95, "1": 165, "2": 120, "3": 110, "4": 110, "5": 110, "6": 120, "7": 90, "8": 95}
    _banner(s, 0, 8, "COURSE GRADEBOOK & WEIGHTED GPA TRACKER", bg="#6d28d9")
    c = s["cells"]

    stats = [
        ("Class Average", "=AVERAGE(G6:G13)", "number", "#f5f3ff"),
        ("Highest Score", "=MAX(G6:G13)", "number", "#ecfdf5"),
        ("Lowest Score", "=MIN(G6:G13)", "number", "#fef2f2"),
        ("Passing Students", '=COUNTIF(I6:I13,"Pass")', "auto", "#ecfdf5"),
        ("At Risk", '=COUNTIF(I6:I13,"At Risk")', "auto", "#fef3c7"),
    ]
    for idx, (lbl, formula, fmt, bg) in enumerate(stats):
        c[f"1,{idx}"] = _cell(lbl, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        c[f"2,{idx}"] = _cell(formula, bold=True, numberFormat=fmt, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    _header_row(
        s,
        4,
        [
            ("ID", "left"), ("Student Name", "left"), ("Assignments (20%)", "right"),
            ("Midterm (30%)", "right"), ("Project (20%)", "right"), ("Final (30%)", "right"),
            ("Final Score", "right"), ("Grade", "center"), ("Standing", "center"),
        ],
        bg="#4c1d95",
    )
    students = [
        ("ST-01", "Aarav Mehta", "92", "88", "95", "91"),
        ("ST-02", "Neha Kulkarni", "85", "79", "88", "84"),
        ("ST-03", "Rohan Das", "72", "68", "75", "70"),
        ("ST-04", "Priya Sen", "96", "94", "98", "95"),
        ("ST-05", "Kabir Joshi", "58", "52", "60", "54"),
        ("ST-06", "Sneha Iyer", "88", "84", "90", "86"),
        ("ST-07", "Vikram Rao", "78", "74", "82", "79"),
        ("ST-08", "Ananya Roy", "91", "89", "85", "92"),
    ]
    for idx, (sid, name, a, m, p, f_sc) in enumerate(students):
        r = 5 + idx
        er = r + 1
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        c[f"{r},0"] = _cell(sid, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},1"] = _cell(name, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},2"] = _cell(a, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},3"] = _cell(m, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},4"] = _cell(p, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},5"] = _cell(f_sc, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},6"] = _cell(f"=ROUND(C{er}*0.2+D{er}*0.3+E{er}*0.2+F{er}*0.3,1)", bold=True, numberFormat="number", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},7"] = _cell(f'=IF(G{er}>=90,"A",IF(G{er}>=80,"B",IF(G{er}>=70,"C",IF(G{er}>=60,"D","F"))))', bold=True, textAlign="center", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},8"] = _cell(f'=IF(G{er}>=60,"Pass","At Risk")', bold=True, textAlign="center", backgroundColor=bg, border=_BORDER_THIN)

    s["conditionalRules"] = [
        _cf_rule("cf_pass", 5, 8, 12, 8, "equals", "Pass", "#dcfce7", fg="#166534"),
        _cf_rule("cf_risk", 5, 8, 12, 8, "contains", "Risk", "#fee2e2", fg="#991b1b"),
    ]
    s["charts"] = [
        {
            "id": "chart_grades",
            "type": "bar",
            "title": "Assessment Comparison by Student",
            "dataRange": "B5:F13",
            "x": 40,
            "y": 380,
            "width": 520,
            "height": 260,
        }
    ]
    return {"activeSheetIndex": 0, "sheets": [s]}


def _build_project_timeline_workbook() -> dict[str, Any]:
    s = empty_sheet("Tasks")
    s["frozenRows"] = 5
    s["colWidths"] = {"0": 75, "1": 120, "2": 215, "3": 115, "4": 90, "5": 105, "6": 105, "7": 85, "8": 85, "9": 95, "10": 110}
    _banner(s, 0, 10, "PROJECT DELIVERY & MILESTONE TRACKER", bg="#0f172a")
    c = s["cells"]

    kpis = [
        ("Total Tasks", "=COUNTA(A6:A13)", "auto", "#f8fafc"),
        ("Completed", '=COUNTIF(K6:K13,"Done")', "auto", "#dcfce7"),
        ("In Progress", '=COUNTIF(K6:K13,"In Progress")', "auto", "#fef3c7"),
        ("Planned Hrs", "=SUM(H6:H13)", "number", "#eff6ff"),
        ("Actual Hrs", "=SUM(I6:I13)", "number", "#eff6ff"),
        ("Avg Progress", "=AVERAGE(J6:J13)", "percent", "#ecfdf5"),
    ]
    for idx, (lbl, formula, fmt, bg) in enumerate(kpis):
        c[f"1,{idx}"] = _cell(lbl, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        c[f"2,{idx}"] = _cell(formula, bold=True, numberFormat=fmt, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    _header_row(
        s,
        4,
        [
            ("ID", "left"), ("Workstream", "left"), ("Task", "left"), ("Owner", "left"),
            ("Priority", "center"), ("Start", "left"), ("Due", "left"),
            ("Est Hrs", "right"), ("Act Hrs", "right"), ("Progress", "right"), ("Status", "center"),
        ],
        bg="#1e293b",
    )
    tasks = [
        ("T-01", "Core UI", "Unified theme toggle & icons", "A. Patel", "High", "2026-12-01", "2026-12-04", "12", "11", "1"),
        ("T-02", "Sheets", "1M+ row high-speed streaming", "R. Sharma", "High", "2026-12-02", "2026-12-06", "24", "22", "1"),
        ("T-03", "Writer", "DOCX docDefaults fidelity", "S. Gupta", "High", "2026-12-05", "2026-12-09", "16", "15", "1"),
        ("T-04", "Slides", "PPTX layout & richParagraphs", "J. Nayak", "High", "2026-12-06", "2026-12-09", "20", "18", "1"),
        ("T-05", "Templates", "Rich Writer & Sheets templates", "A. Patel", "Medium", "2026-12-08", "2026-12-10", "14", "10", "0.75"),
        ("T-06", "QA", "Cross-app PDF export verification", "M. Nair", "High", "2026-12-10", "2026-12-12", "10", "4", "0.40"),
        ("T-07", "Packaging", "Snapcraft v1.1 release candidate", "J. Nayak", "Medium", "2026-12-12", "2026-12-15", "8", "0", "0"),
        ("T-08", "Docs", "Offline keyboard shortcut guide", "S. Gupta", "Low", "2026-12-14", "2026-12-18", "6", "0", "0"),
    ]
    for idx, (tid, ws_n, name, owner, prio, st, due, est, act, prog) in enumerate(tasks):
        r = 5 + idx
        er = r + 1
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        c[f"{r},0"] = _cell(tid, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},1"] = _cell(ws_n, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},2"] = _cell(name, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},3"] = _cell(owner, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},4"] = _cell(prio, textAlign="center", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},5"] = _cell(st, numberFormat="date", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},6"] = _cell(due, numberFormat="date", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},7"] = _cell(est, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},8"] = _cell(act, textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},9"] = _cell(prog, numberFormat="percent", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},10"] = _cell(f'=IF(J{er}>=1,"Done",IF(J{er}>0,"In Progress","Planned"))', bold=True, textAlign="center", backgroundColor=bg, border=_BORDER_THIN)

    s["autoFilterRange"] = {"startRow": 4, "startCol": 0, "endRow": 12, "endCol": 10}
    s["conditionalRules"] = [
        _cf_rule("cf_high_prio", 5, 4, 12, 4, "equals", "High", "#fee2e2", fg="#991b1b"),
        _cf_rule("cf_done", 5, 10, 12, 10, "equals", "Done", "#dcfce7", fg="#166534"),
    ]
    return {"activeSheetIndex": 0, "sheets": [s]}


def _build_payroll_workbook() -> dict[str, Any]:
    s = empty_sheet("Payroll")
    s["frozenRows"] = 4
    s["colWidths"] = {"0": 85, "1": 165, "2": 125, "3": 115, "4": 105, "5": 115, "6": 110, "7": 105, "8": 120}
    _banner(s, 0, 8, "MONTHLY EMPLOYEE PAYROLL & DEDUCTIONS REGISTER", bg="#1e3a8a")
    c = s["cells"]
    c["1,0"] = _cell("Pay Period:", bold=True, backgroundColor="#eff6ff", border=_BORDER_THIN)
    c["1,1"] = _cell("December 2026", border=_BORDER_THIN)
    c["1,3"] = _cell("Tax Rate:", bold=True, backgroundColor="#eff6ff", border=_BORDER_THIN)
    c["1,4"] = _cell("0.15", numberFormat="percent", textAlign="right", border=_BORDER_THIN)

    _header_row(
        s,
        3,
        [
            ("Emp ID", "left"), ("Employee Name", "left"), ("Department", "left"),
            ("Base Pay", "right"), ("Bonus / OT", "right"), ("Gross Pay", "right"),
            ("Income Tax", "right"), ("Benefits", "right"), ("Net Pay", "right"),
        ],
        bg="#0f172a",
    )
    employees = [
        ("E-101", "Meera Krishnan", "Engineering", "7800", "500", "320"),
        ("E-102", "Arjun Verma", "Engineering", "7200", "250", "300"),
        ("E-103", "Divya Nair", "Product", "6900", "400", "290"),
        ("E-104", "Karan Malhotra", "Operations", "5400", "150", "240"),
        ("E-105", "Sara Thomas", "Design", "6100", "300", "260"),
        ("E-106", "Nikhil Sen", "QA", "5200", "200", "230"),
    ]
    for idx, (eid, name, dept, base, bonus, ben) in enumerate(employees):
        r = 4 + idx
        er = r + 1
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        c[f"{r},0"] = _cell(eid, bold=True, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},1"] = _cell(name, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},2"] = _cell(dept, backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},3"] = _cell(base, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},4"] = _cell(bonus, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},5"] = _cell(f"=D{er}+E{er}", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},6"] = _cell(f"=ROUND(F{er}*$E$2,2)", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},7"] = _cell(ben, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},8"] = _cell(f"=F{er}-G{er}-H{er}", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    tot_r = 4 + len(employees)  # row 10 -> Excel row 11
    c[f"{tot_r},0"] = _cell("Totals", bold=True, backgroundColor="#dbeafe", border=_BORDER_TOTAL)
    for col_idx, col_let in enumerate(("D", "E", "F", "G", "H", "I"), start=3):
        c[f"{tot_r},{col_idx}"] = _cell(f"=SUM({col_let}5:{col_let}10)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#dbeafe", border=_BORDER_TOTAL)

    _header_row(s, 13, [("Department", "left"), ("Headcount", "right"), ("Gross Total", "right")], bg="#1e3a8a")
    for idx, dept in enumerate(["Engineering", "Product", "Operations", "Design", "QA"]):
        r = 14 + idx
        c[f"{r},0"] = _cell(dept, bold=True, border=_BORDER_THIN)
        c[f"{r},1"] = _cell(f'=COUNTIF(C5:C10,"{dept}")', textAlign="right", border=_BORDER_THIN)
        c[f"{r},2"] = _cell(f'=SUMIF(C5:C10,"{dept}",F5:F10)', numberFormat="currency_usd", textAlign="right", border=_BORDER_THIN)

    return {"activeSheetIndex": 0, "sheets": [s]}


def _build_emi_loan_workbook() -> dict[str, Any]:
    s = empty_sheet("Loan Schedule")
    s["frozenRows"] = 7
    s["colWidths"] = {"0": 150, "1": 135, "2": 125, "3": 125, "4": 125, "5": 135}
    _banner(s, 0, 5, "LOAN & EMI AMORTIZATION CALCULATOR", bg="#0f766e")
    c = s["cells"]

    # Input parameters (rows 2..4 -> Excel 3..5)
    c["2,0"] = _cell("Loan Principal", bold=True, backgroundColor="#f0fdfa", border=_BORDER_THIN)
    c["2,1"] = _cell("25000", bold=True, numberFormat="currency_usd", textAlign="right", border=_BORDER_THIN)
    c["3,0"] = _cell("Annual Interest Rate", bold=True, backgroundColor="#f0fdfa", border=_BORDER_THIN)
    c["3,1"] = _cell("0.075", bold=True, numberFormat="percent", textAlign="right", border=_BORDER_THIN)
    c["4,0"] = _cell("Loan Term (Months)", bold=True, backgroundColor="#f0fdfa", border=_BORDER_THIN)
    c["4,1"] = _cell("12", bold=True, textAlign="right", border=_BORDER_THIN)

    c["2,3"] = _cell("Monthly Payment (EMI)", bold=True, backgroundColor="#ecfdf5", border=_BORDER_THIN)
    c["2,4"] = _cell("=ROUND((B3*(B4/12)*POWER(1+B4/12,B5))/(POWER(1+B4/12,B5)-1),2)", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#ecfdf5", border=_BORDER_THIN)
    c["3,3"] = _cell("Total Repayment", bold=True, backgroundColor="#f8fafc", border=_BORDER_THIN)
    c["3,4"] = _cell("=E3*B5", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#f8fafc", border=_BORDER_THIN)
    c["4,3"] = _cell("Total Interest", bold=True, backgroundColor="#fef3c7", border=_BORDER_THIN)
    c["4,4"] = _cell("=E4-B3", bold=True, numberFormat="currency_usd", textAlign="right", backgroundColor="#fef3c7", border=_BORDER_THIN)

    _header_row(
        s,
        6,
        [("Month", "center"), ("Opening Balance", "right"), ("EMI Payment", "right"), ("Principal Paid", "right"), ("Interest Paid", "right"), ("Closing Balance", "right")],
        bg="#134e4a",
    )
    for m_idx in range(1, 13):
        r = 6 + m_idx  # index 7..18 -> Excel rows 8..19
        er = r + 1
        bg = "#f8fafc" if m_idx % 2 == 0 else "#ffffff"
        c[f"{r},0"] = _cell(str(m_idx), bold=True, textAlign="center", backgroundColor=bg, border=_BORDER_THIN)
        opening_formula = "=$B$3" if m_idx == 1 else f"=F{er - 1}"
        c[f"{r},1"] = _cell(opening_formula, numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},2"] = _cell("=$E$3", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},4"] = _cell(f"=ROUND(B{er}*($B$4/12),2)", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},3"] = _cell(f"=C{er}-E{er}", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)
        c[f"{r},5"] = _cell(f"=MAX(0,ROUND(B{er}-D{er},2))", numberFormat="currency_usd", textAlign="right", backgroundColor=bg, border=_BORDER_THIN)

    s["charts"] = [
        {
            "id": "chart_emi",
            "type": "line",
            "title": "Principal vs Interest & Balance Paydown",
            "dataRange": "A7:F19",
            "x": 815,
            "y": 40,
            "width": 400,
            "height": 270,
        }
    ]
    return {"activeSheetIndex": 0, "sheets": [s]}


def get_template_workbook(template_id: str) -> dict[str, Any]:
    """Build a Deskforge Sheets workbook JSON for the requested template ID."""
    normalized = (template_id or "blank").strip().lower()
    builders = {
        "budget": _build_budget_workbook,
        "tracker": _build_tracker_workbook,
        "invoice": _build_invoice_workbook,
        "sales_dashboard": _build_sales_dashboard_workbook,
        "inventory": _build_inventory_workbook,
        "gradebook": _build_gradebook_workbook,
        "project_timeline": _build_project_timeline_workbook,
        "payroll": _build_payroll_workbook,
        "emi_loan": _build_emi_loan_workbook,
    }
    builder = builders.get(normalized)
    if builder is not None:
        return builder()
    return empty_workbook()
