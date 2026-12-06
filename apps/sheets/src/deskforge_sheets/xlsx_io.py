"""Read and write .xlsx and .csv spreadsheets for Deskforge Sheets."""

from __future__ import annotations

import csv
import datetime as dt
import io
import os
import re
import tempfile
import zipfile
from pathlib import Path
from typing import Any

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import column_index_from_string, get_column_letter

MAX_XLSX_BYTES = 25 * 1024 * 1024
MAX_CSV_BYTES = 10 * 1024 * 1024
DEFAULT_ROWS = 100
DEFAULT_COLS = 26
DEFAULT_COL_WIDTH_PX = 104
DEFAULT_ROW_HEIGHT_PX = 26

_OOXML_TO_FORMAT: dict[str, str] = {
    "General": "auto",
    "@": "text",
    "#,##0.00": "number",
    "0.00": "number",
    "$#,##0.00": "currency_usd",
    '"$"#,##0.00': "currency_usd",
    "₹#,##0.00": "currency_inr",
    '"₹"#,##0.00': "currency_inr",
    "0.0%": "percent",
    "0%": "percent",
    "yyyy-mm-dd": "date",
}

_FORMAT_TO_OOXML: dict[str, str] = {
    "auto": "General",
    "text": "@",
    "number": "#,##0.00",
    "currency_usd": "$#,##0.00",
    "currency_inr": "₹#,##0.00",
    "percent": "0.0%",
    "date": "yyyy-mm-dd",
}


def empty_sheet(name: str = "Sheet1", *, row_count: int = DEFAULT_ROWS, col_count: int = DEFAULT_COLS) -> dict[str, Any]:
    """Build a blank worksheet JSON structure."""
    return {
        "name": name,
        "rowCount": max(DEFAULT_ROWS, row_count),
        "colCount": max(DEFAULT_COLS, col_count),
        "colWidths": {},
        "rowHeights": {},
        "frozenRows": 0,
        "frozenCols": 0,
        "merges": [],
        "cells": {},
    }


def empty_workbook() -> dict[str, Any]:
    """Build a minimal single-sheet empty workbook."""
    return {
        "activeSheetIndex": 0,
        "sheets": [empty_sheet("Sheet1")],
    }


def _normalize_ooxml_color(color_obj: Any) -> str | None:
    if color_obj is None:
        return None
    if getattr(color_obj, "type", None) != "rgb":
        return None
    rgb = getattr(color_obj, "rgb", None)
    if not isinstance(rgb, str):
        return None
    cleaned = rgb.strip().lstrip("#")
    if len(cleaned) == 8:
        # Ignore default/transparent ARGB alpha 00
        if cleaned.startswith("00"):
            return None
        cleaned = cleaned[2:]
    if re.fullmatch(r"[0-9a-fA-F]{6}", cleaned):
        return f"#{cleaned.lower()}"
    return None


def _to_ooxml_argb(raw_hex: object) -> str | None:
    if not isinstance(raw_hex, str):
        return None
    cleaned = raw_hex.strip().lstrip("#")
    if re.fullmatch(r"[0-9a-fA-F]{6}", cleaned):
        return f"FF{cleaned.upper()}"
    return None


def _serialize_cell_value(val: Any) -> tuple[str, Any]:
    if val is None:
        return "", ""
    if isinstance(val, bool):
        return ("TRUE" if val else "FALSE"), val
    if isinstance(val, (dt.datetime, dt.date)):
        iso = val.date().isoformat() if isinstance(val, dt.datetime) else val.isoformat()
        return iso, iso
    if isinstance(val, (int, float)):
        return str(val), val
    text = str(val)
    return text, text


def _coerce_literal_for_write(raw: str) -> Any:
    trimmed = raw.strip()
    if trimmed == "":
        return None
    if trimmed.startswith("="):
        return raw
    upper = trimmed.upper()
    if upper == "TRUE":
        return True
    if upper == "FALSE":
        return False
    if re.fullmatch(r"-?\d+", trimmed):
        try:
            return int(trimmed)
        except ValueError:
            return raw
    if re.fullmatch(r"-?(?:\d+\.\d*|\d*\.\d+)", trimmed):
        try:
            return float(trimmed)
        except ValueError:
            return raw
    return raw


def _map_ooxml_number_format(fmt: str | None) -> str | None:
    if not fmt or fmt == "General":
        return None
    if fmt in _OOXML_TO_FORMAT:
        mapped = _OOXML_TO_FORMAT[fmt]
        return None if mapped == "auto" else mapped
    lower = fmt.lower()
    if "₹" in fmt:
        return "currency_inr"
    if "$" in fmt:
        return "currency_usd"
    if "%" in fmt:
        return "percent"
    if any(tok in lower for tok in ("yy", "mm-dd", "dd-mm", "mm/dd")):
        return "date"
    if "0.00" in fmt or "#,##0" in fmt:
        return "number"
    return None


def _parse_freeze_panes(raw_ref: Any) -> tuple[int, int]:
    if not isinstance(raw_ref, str) or not raw_ref.strip():
        return 0, 0
    match = re.fullmatch(r"\$?([A-Za-z]{1,3})\$?(\d+)", raw_ref.strip())
    if not match:
        return 0, 0
    col_idx = column_index_from_string(match.group(1).upper()) - 1
    row_idx = int(match.group(2)) - 1
    return max(0, row_idx), max(0, col_idx)


def _read_cell_style(cell: Any) -> dict[str, Any]:
    style: dict[str, Any] = {}
    font = cell.font
    if font is not None:
        if font.bold:
            style["bold"] = True
        if font.italic:
            style["italic"] = True
        if font.underline and font.underline != "none":
            style["underline"] = True
        if font.size and 6 <= float(font.size) <= 72:
            rounded = round(float(font.size))
            if rounded != 11:
                style["fontSize"] = rounded
        fg_hex = _normalize_ooxml_color(font.color)
        if fg_hex and fg_hex != "#000000":
            style["color"] = fg_hex

    fill = cell.fill
    if fill is not None and fill.fill_type == "solid":
        bg_hex = _normalize_ooxml_color(fill.fgColor)
        if bg_hex and bg_hex != "#000000":
            style["backgroundColor"] = bg_hex

    align = cell.alignment
    if align is not None:
        if align.horizontal in ("left", "center", "right"):
            style["textAlign"] = align.horizontal
        if align.wrap_text:
            style["wrapText"] = True

    fmt_key = _map_ooxml_number_format(cell.number_format)
    if fmt_key:
        style["numberFormat"] = fmt_key

    return style


def read_xlsx(file_path: Path | str) -> dict[str, Any]:
    """Read an .xlsx workbook into Deskforge Sheets JSON structure."""
    path = Path(file_path)
    if not path.is_file():
        raise ValueError(f"File not found: {path}")

    size_bytes = path.stat().st_size
    if size_bytes > MAX_XLSX_BYTES:
        size_mb = size_bytes / (1024 * 1024)
        raise ValueError(
            f"File is too large ({size_mb:.1f} MB). Deskforge Sheets supports .xlsx files up to 25 MB."
        )

    if not zipfile.is_zipfile(path):
        raise ValueError(
            "This file is not a valid Excel (.xlsx) workbook. It may be corrupted or an unsupported format."
        )

    wb = load_workbook(filename=str(path), data_only=False)
    wb_values = load_workbook(filename=str(path), data_only=True)

    sheets_out: list[dict[str, Any]] = []
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        ws_val = wb_values[sheet_name]

        max_row = max(DEFAULT_ROWS, ws.max_row or 0)
        max_col = max(DEFAULT_COLS, ws.max_column or 0)

        col_widths: dict[str, int] = {}
        for col_letter, dim in ws.column_dimensions.items():
            if dim.width is not None and isinstance(col_letter, str):
                try:
                    c_idx = column_index_from_string(col_letter) - 1
                except ValueError:
                    continue
                px = round(max(44.0, min(480.0, float(dim.width) * 7.5 + 8.0)))
                if abs(px - DEFAULT_COL_WIDTH_PX) >= 3:
                    col_widths[str(c_idx)] = px

        row_heights: dict[str, int] = {}
        for row_num, rdim in ws.row_dimensions.items():
            if rdim.height is not None and isinstance(row_num, int) and row_num >= 1:
                px = round(max(20.0, min(240.0, float(rdim.height) / 0.75)))
                if abs(px - DEFAULT_ROW_HEIGHT_PX) >= 3:
                    row_heights[str(row_num - 1)] = px

        frozen_rows, frozen_cols = _parse_freeze_panes(ws.freeze_panes)

        merges: list[dict[str, int]] = []
        for rng in ws.merged_cells.ranges:
            merges.append({
                "startRow": rng.min_row - 1,
                "startCol": rng.min_col - 1,
                "endRow": rng.max_row - 1,
                "endCol": rng.max_col - 1,
            })

        cells: dict[str, dict[str, Any]] = {}
        for row_idx in range(1, (ws.max_row or 0) + 1):
            for col_idx in range(1, (ws.max_column or 0) + 1):
                cell = ws.cell(row=row_idx, column=col_idx)
                raw_text, _ = _serialize_cell_value(cell.value)
                cached_cell = ws_val.cell(row=row_idx, column=col_idx)
                _, cached_val = _serialize_cell_value(cached_cell.value)
                style = _read_cell_style(cell)

                if raw_text == "" and not style:
                    continue

                entry: dict[str, Any] = {
                    "raw": raw_text,
                    "value": cached_val if raw_text.startswith("=") else cached_val,
                }
                if style:
                    entry["style"] = style
                cells[f"{row_idx - 1},{col_idx - 1}"] = entry

        sheets_out.append({
            "name": sheet_name,
            "rowCount": max_row,
            "colCount": max_col,
            "colWidths": col_widths,
            "rowHeights": row_heights,
            "frozenRows": frozen_rows,
            "frozenCols": frozen_cols,
            "merges": merges,
            "cells": cells,
        })

    if not sheets_out:
        return empty_workbook()

    active_idx = wb.sheetnames.index(wb.active.title) if wb.active and wb.active.title in wb.sheetnames else 0
    return {
        "activeSheetIndex": active_idx,
        "sheets": sheets_out,
    }


def write_xlsx(workbook_json: dict[str, Any], file_path: Path | str) -> Path:
    """Write Deskforge Sheets JSON workbook to .xlsx atomically."""
    target = Path(file_path).expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)

    sheets = workbook_json.get("sheets") or []
    if not isinstance(sheets, list) or not sheets:
        sheets = [empty_sheet("Sheet1")]

    wb = Workbook()
    default_ws = wb.active

    for s_idx, sheet_data in enumerate(sheets):
        if not isinstance(sheet_data, dict):
            continue
        raw_name = str(sheet_data.get("name") or f"Sheet{s_idx + 1}").strip() or f"Sheet{s_idx + 1}"
        # Excel limits sheet names to 31 chars without []:*?/\
        safe_name = re.sub(r"[\[\]:*?/\\]", "_", raw_name)[:31] or f"Sheet{s_idx + 1}"
        ws = default_ws if s_idx == 0 else wb.create_sheet(title=safe_name)
        if s_idx == 0 and ws is not None:
            ws.title = safe_name
        if ws is None:
            continue

        col_widths = sheet_data.get("colWidths") or {}
        if isinstance(col_widths, dict):
            for col_key, px_val in col_widths.items():
                try:
                    c_idx = int(col_key)
                    px = float(px_val)
                except (TypeError, ValueError):
                    continue
                if 0 <= c_idx <= 500 and 24 <= px <= 600:
                    ws.column_dimensions[get_column_letter(c_idx + 1)].width = round(max(4.0, (px - 8.0) / 7.5), 2)

        row_heights = sheet_data.get("rowHeights") or {}
        if isinstance(row_heights, dict):
            for row_key, px_val in row_heights.items():
                try:
                    r_idx = int(row_key)
                    px = float(px_val)
                except (TypeError, ValueError):
                    continue
                if 0 <= r_idx <= 50000 and 16 <= px <= 300:
                    ws.row_dimensions[r_idx + 1].height = round(px * 0.75, 2)

        frozen_rows = int(sheet_data.get("frozenRows") or 0)
        frozen_cols = int(sheet_data.get("frozenCols") or 0)
        if frozen_rows > 0 or frozen_cols > 0:
            ws.freeze_panes = f"{get_column_letter(frozen_cols + 1)}{frozen_rows + 1}"

        cells = sheet_data.get("cells") or {}
        if isinstance(cells, dict):
            for key, cell_data in cells.items():
                if not isinstance(key, str) or "," not in key or not isinstance(cell_data, dict):
                    continue
                parts = key.split(",", 1)
                try:
                    r_idx = int(parts[0])
                    c_idx = int(parts[1])
                except ValueError:
                    continue
                if r_idx < 0 or c_idx < 0:
                    continue

                raw_str = str(cell_data.get("raw") or "")
                style = cell_data.get("style") if isinstance(cell_data.get("style"), dict) else {}
                ws_cell = ws.cell(row=r_idx + 1, column=c_idx + 1)

                if style.get("numberFormat") == "text":
                    ws_cell.value = raw_str if raw_str != "" else None
                else:
                    ws_cell.value = _coerce_literal_for_write(raw_str)

                if style:
                    fg_argb = _to_ooxml_argb(style.get("color"))
                    font_size = style.get("fontSize")
                    ws_cell.font = Font(
                        bold=bool(style.get("bold")),
                        italic=bool(style.get("italic")),
                        underline="single" if style.get("underline") else None,
                        size=int(font_size) if isinstance(font_size, (int, float)) else 11,
                        color=fg_argb,
                    )
                    bg_argb = _to_ooxml_argb(style.get("backgroundColor"))
                    if bg_argb:
                        ws_cell.fill = PatternFill(fill_type="solid", start_color=bg_argb, end_color=bg_argb)

                    h_align = style.get("textAlign") if style.get("textAlign") in ("left", "center", "right") else None
                    wrap = bool(style.get("wrapText"))
                    if h_align or wrap:
                        ws_cell.alignment = Alignment(horizontal=h_align, wrap_text=wrap)

                    fmt_key = style.get("numberFormat")
                    if isinstance(fmt_key, str) and fmt_key in _FORMAT_TO_OOXML:
                        ws_cell.number_format = _FORMAT_TO_OOXML[fmt_key]

        merges = sheet_data.get("merges") or []
        if isinstance(merges, list):
            for merge in merges:
                if not isinstance(merge, dict):
                    continue
                try:
                    sr = int(merge["startRow"]) + 1
                    sc = int(merge["startCol"]) + 1
                    er = int(merge["endRow"]) + 1
                    ec = int(merge["endCol"]) + 1
                except (KeyError, TypeError, ValueError):
                    continue
                if sr >= 1 and sc >= 1 and (er > sr or ec > sc):
                    ws.merge_cells(start_row=sr, start_column=sc, end_row=er, end_column=ec)

    active_idx = int(workbook_json.get("activeSheetIndex") or 0)
    if 0 <= active_idx < len(wb.worksheets):
        wb.active = active_idx

    fd, tmp_path_str = tempfile.mkstemp(
        prefix=f".{target.name}.",
        suffix=".tmp",
        dir=str(target.parent),
    )
    os.close(fd)
    tmp_path = Path(tmp_path_str)
    try:
        wb.save(str(tmp_path))
        with tmp_path.open("rb") as handle:
            os.fsync(handle.fileno())
        os.replace(tmp_path, target)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise

    return target


def read_csv_workbook(file_path: Path | str) -> dict[str, Any]:
    """Read a .csv file into a single-sheet Deskforge Sheets JSON workbook."""
    path = Path(file_path)
    if not path.is_file():
        raise ValueError(f"File not found: {path}")

    size_bytes = path.stat().st_size
    if size_bytes > MAX_CSV_BYTES:
        size_mb = size_bytes / (1024 * 1024)
        raise ValueError(
            f"CSV file is too large ({size_mb:.1f} MB). Deskforge Sheets supports CSV files up to 10 MB."
        )

    raw_bytes = path.read_bytes()
    if b"\x00" in raw_bytes[:4096]:
        raise ValueError("This file appears to be binary rather than a valid CSV text file.")

    text = raw_bytes.decode("utf-8-sig", errors="replace")
    sample = text[:4096]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|") if sample.strip() else csv.excel
    except csv.Error:
        dialect = csv.excel

    reader = csv.reader(io.StringIO(text), dialect=dialect)
    cells: dict[str, dict[str, Any]] = {}
    max_r = 0
    max_c = 0
    for r_idx, row in enumerate(reader):
        max_r = max(max_r, r_idx + 1)
        for c_idx, val in enumerate(row):
            max_c = max(max_c, c_idx + 1)
            if val != "":
                cells[f"{r_idx},{c_idx}"] = {"raw": val, "value": val}

    sheet = empty_sheet(path.stem[:31] or "Sheet1", row_count=max(DEFAULT_ROWS, max_r + 20), col_count=max(DEFAULT_COLS, max_c + 4))
    sheet["cells"] = cells
    return {"activeSheetIndex": 0, "sheets": [sheet]}


def write_csv_workbook(workbook_json: dict[str, Any], file_path: Path | str) -> Path:
    """Write the active (or first) sheet of a Deskforge workbook to CSV atomically."""
    target = Path(file_path).expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)

    sheets = workbook_json.get("sheets") or []
    active_idx = int(workbook_json.get("activeSheetIndex") or 0)
    sheet = (
        sheets[active_idx]
        if isinstance(sheets, list) and 0 <= active_idx < len(sheets)
        else (sheets[0] if isinstance(sheets, list) and sheets else empty_sheet())
    )
    cells = sheet.get("cells") or {}

    max_row = -1
    max_col = -1
    parsed: dict[tuple[int, int], str] = {}
    if isinstance(cells, dict):
        for key, cell_data in cells.items():
            if not isinstance(key, str) or "," not in key or not isinstance(cell_data, dict):
                continue
            parts = key.split(",", 1)
            try:
                r_idx = int(parts[0])
                c_idx = int(parts[1])
            except ValueError:
                continue
            val = cell_data.get("value")
            if val is None or val == "":
                val = cell_data.get("raw", "")
            val_str = str(val) if val is not None else ""
            if val_str != "":
                max_row = max(max_row, r_idx)
                max_col = max(max_col, c_idx)
                parsed[(r_idx, c_idx)] = val_str

    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    for r_idx in range(max_row + 1):
        row_vals = [parsed.get((r_idx, c_idx), "") for c_idx in range(max_col + 1)]
        writer.writerow(row_vals)

    fd, tmp_path_str = tempfile.mkstemp(
        prefix=f".{target.name}.",
        suffix=".tmp",
        dir=str(target.parent),
    )
    os.close(fd)
    tmp_path = Path(tmp_path_str)
    try:
        tmp_path.write_text(buf.getvalue(), encoding="utf-8")
        with tmp_path.open("rb") as handle:
            os.fsync(handle.fileno())
        os.replace(tmp_path, target)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise

    return target


def read_workbook(file_path: Path | str) -> dict[str, Any]:
    """Read either a .xlsx or .csv file into a Deskforge Sheets workbook."""
    path = Path(file_path)
    if path.suffix.lower() == ".csv":
        return read_csv_workbook(path)
    return read_xlsx(path)
