from __future__ import annotations

from pathlib import Path

import pytest

import deskforge_sheets.xlsx_io as xlsx_io
from deskforge_sheets.xlsx_io import (
    empty_workbook,
    read_csv_workbook,
    read_workbook,
    read_xlsx,
    write_csv_workbook,
    write_xlsx,
)


def test_xlsx_roundtrip_formulas_styles_merges_and_freeze(tmp_path: Path) -> None:
    target = tmp_path / "budget.xlsx"
    wb_json = {
        "activeSheetIndex": 0,
        "sheets": [
            {
                "name": "Summary",
                "rowCount": 100,
                "colCount": 26,
                "colWidths": {"0": 180},
                "rowHeights": {"0": 34},
                "frozenRows": 1,
                "frozenCols": 1,
                "merges": [{"startRow": 0, "startCol": 0, "endRow": 0, "endCol": 1}],
                "cells": {
                    "0,0": {
                        "raw": "Budget Title",
                        "value": "Budget Title",
                        "style": {
                            "bold": True,
                            "backgroundColor": "#dbeafe",
                            "textAlign": "center",
                        },
                    },
                    "1,0": {"raw": "100", "value": 100, "style": {"numberFormat": "currency_usd"}},
                    "2,0": {"raw": "250.5", "value": 250.5, "style": {"numberFormat": "currency_inr"}},
                    "3,0": {"raw": "=SUM(A2:A3)", "value": 350.5, "style": {"bold": True}},
                },
            },
            {
                "name": "Notes",
                "rowCount": 100,
                "colCount": 26,
                "colWidths": {},
                "rowHeights": {},
                "frozenRows": 0,
                "frozenCols": 0,
                "merges": [],
                "cells": {"0,0": {"raw": "Second tab", "value": "Second tab"}},
            },
        ],
    }

    write_xlsx(wb_json, target)
    loaded = read_xlsx(target)

    assert len(loaded["sheets"]) == 2
    s0 = loaded["sheets"][0]
    assert s0["name"] == "Summary"
    assert s0["frozenRows"] == 1
    assert s0["frozenCols"] == 1
    assert s0["merges"] == [{"startRow": 0, "startCol": 0, "endRow": 0, "endCol": 1}]
    assert s0["colWidths"]["0"] >= 150
    assert s0["rowHeights"]["0"] == 34

    c00 = s0["cells"]["0,0"]
    assert c00["raw"] == "Budget Title"
    assert c00["style"]["bold"] is True
    assert c00["style"]["backgroundColor"] == "#dbeafe"
    assert c00["style"]["textAlign"] == "center"

    assert s0["cells"]["1,0"]["style"]["numberFormat"] == "currency_usd"
    assert s0["cells"]["2,0"]["style"]["numberFormat"] == "currency_inr"
    assert s0["cells"]["3,0"]["raw"] == "=SUM(A2:A3)"
    assert loaded["sheets"][1]["cells"]["0,0"]["raw"] == "Second tab"


def test_csv_roundtrip_and_guards(tmp_path: Path, monkeypatch) -> None:
    csv_path = tmp_path / "expenses.csv"
    wb = empty_workbook()
    wb["sheets"][0]["cells"] = {
        "0,0": {"raw": "Item", "value": "Item"},
        "0,1": {"raw": "Amount", "value": "Amount"},
        "1,0": {"raw": "Coffee", "value": "Coffee"},
        "1,1": {"raw": "=10+5", "value": 15},
    }

    write_csv_workbook(wb, csv_path)
    loaded = read_workbook(csv_path)
    cells = loaded["sheets"][0]["cells"]
    assert cells["0,0"]["raw"] == "Item"
    assert cells["1,1"]["raw"] == "15"

    bad_xlsx = tmp_path / "corrupt.xlsx"
    bad_xlsx.write_bytes(b"not an xlsx zip")
    with pytest.raises(ValueError, match="not a valid Excel"):
        read_xlsx(bad_xlsx)

    monkeypatch.setattr(xlsx_io, "MAX_CSV_BYTES", 5)
    with pytest.raises(ValueError, match="too large"):
        read_csv_workbook(csv_path)


def test_xlsx_roundtrip_borders_autofilter_charts_and_conditional_rules(tmp_path: Path) -> None:
    target = tmp_path / "analytics.xlsx"
    wb_json = {
        "activeSheetIndex": 0,
        "sheets": [
            {
                "name": "Q1",
                "rowCount": 100,
                "colCount": 26,
                "colWidths": {},
                "rowHeights": {},
                "frozenRows": 1,
                "frozenCols": 0,
                "merges": [],
                "autoFilterRange": {"startRow": 0, "startCol": 0, "endRow": 2, "endCol": 1},
                "hiddenRows": [1],
                "charts": [
                    {
                        "id": "chart_1",
                        "type": "bar",
                        "title": "Revenue",
                        "dataRange": "A1:B3",
                        "x": 360,
                        "y": 40,
                        "width": 380,
                        "height": 250,
                    }
                ],
                "conditionalRules": [
                    {
                        "id": "cf_1",
                        "range": {"startRow": 1, "startCol": 1, "endRow": 2, "endCol": 1},
                        "operator": "gt",
                        "value1": "120",
                        "backgroundColor": "#dcfce7",
                    }
                ],
                "cells": {
                    "0,0": {"raw": "Month", "value": "Month", "style": {"bold": True, "border": {"bottom": True, "style": "double"}}},
                    "0,1": {"raw": "Total", "value": "Total", "style": {"bold": True, "border": {"bottom": True, "style": "double"}}},
                    "1,0": {"raw": "Jan", "value": "Jan"},
                    "1,1": {"raw": "100", "value": 100},
                    "2,0": {"raw": "Feb", "value": "Feb"},
                    "2,1": {"raw": "180", "value": 180},
                },
            }
        ],
    }

    write_xlsx(wb_json, target)
    loaded = read_xlsx(target)
    s0 = loaded["sheets"][0]

    assert s0["cells"]["0,0"]["style"]["border"]["bottom"] is True
    assert s0["cells"]["0,0"]["style"]["border"]["style"] == "double"
    assert s0["autoFilterRange"] == {"startRow": 0, "startCol": 0, "endRow": 2, "endCol": 1}
    assert s0["hiddenRows"] == [1]
    assert len(s0["charts"]) == 1
    assert s0["charts"][0]["type"] == "bar"
    assert s0["charts"][0]["title"] == "Revenue"
    assert s0["charts"][0]["dataRange"] == "A1:B3"
    assert len(s0["conditionalRules"]) == 1
    assert s0["conditionalRules"][0]["operator"] == "gt"
    assert s0["conditionalRules"][0]["value1"] == "120"
