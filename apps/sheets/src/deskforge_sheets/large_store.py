"""Streaming SQLite-backed store for large .xlsx and .csv spreadsheets."""

from __future__ import annotations

import csv
import os
import re
import sqlite3
import tempfile
import threading
import zipfile
from pathlib import Path
from typing import Any

from lxml import etree
from openpyxl import Workbook
from openpyxl.utils import column_index_from_string

from deskforge_sheets.xlsx_io import (
    DEFAULT_COLS,
    DEFAULT_ROWS,
    MAX_CSV_BYTES,
    MAX_XLSX_BYTES,
    _coerce_literal_for_write,
)

LARGE_XLSX_THRESHOLD_BYTES = 1_500_000
LARGE_CSV_THRESHOLD_BYTES = 2_000_000

_NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
_NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
_TAG_SI = f"{{{_NS_MAIN}}}si"
_TAG_T = f"{{{_NS_MAIN}}}t"
_TAG_ROW = f"{{{_NS_MAIN}}}row"
_TAG_C = f"{{{_NS_MAIN}}}c"
_TAG_V = f"{{{_NS_MAIN}}}v"
_TAG_F = f"{{{_NS_MAIN}}}f"
_TAG_IS = f"{{{_NS_MAIN}}}is"
_TAG_DIM = f"{{{_NS_MAIN}}}dimension"

_COL_CACHE: dict[str, int] = {}
_CELL_REF_RE = re.compile(r"^([A-Za-z]{1,3})(\d+)$")


def _col_to_idx(letters: str) -> int:
    cached = _COL_CACHE.get(letters)
    if cached is not None:
        return cached
    idx = column_index_from_string(letters.upper()) - 1
    _COL_CACHE[letters] = idx
    return idx


def _parse_ref(ref: str) -> tuple[int, int] | None:
    m = _CELL_REF_RE.match(ref)
    if not m:
        return None
    return int(m.group(2)) - 1, _col_to_idx(m.group(1))


def should_use_large_mode(file_path: Path) -> bool:
    """Return True when file size warrants streaming SQLite-backed paging."""
    if not file_path.is_file():
        return False
    size = file_path.stat().st_size
    if file_path.suffix.lower() == ".csv":
        return size > LARGE_CSV_THRESHOLD_BYTES
    return size > LARGE_XLSX_THRESHOLD_BYTES


def _scalar_for_json(text: str) -> str | int | float | bool:
    if text == "":
        return ""
    if re.fullmatch(r"-?\d+", text) and not (len(text) > 1 and text.startswith("0") and text != "0"):
        if len(text) <= 12:
            try:
                return int(text)
            except ValueError:
                return text
        return text
    if re.fullmatch(r"-?(?:\d+\.\d*|\.\d+)", text) and len(text) <= 16:
        try:
            return float(text)
        except ValueError:
            return text
    return text


class LargeWorkbookStore:
    """SQLite-backed workbook store enabling smooth paging across 1M+ rows."""

    def __init__(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory(prefix="deskforge_sheets_")
        self._db_path = Path(self._tmpdir.name) / "workbook.sqlite"
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(str(self._db_path), check_same_thread=False)
        self._conn.execute("PRAGMA journal_mode = OFF")
        self._conn.execute("PRAGMA synchronous = OFF")
        self._conn.execute("PRAGMA temp_store = MEMORY")
        self._conn.execute(
            "CREATE TABLE sheets ("
            "sheet_idx INTEGER PRIMARY KEY, name TEXT NOT NULL, "
            "row_count INTEGER NOT NULL, col_count INTEGER NOT NULL)"
        )
        self._conn.execute(
            "CREATE TABLE cells ("
            "sheet_idx INTEGER NOT NULL, row_idx INTEGER NOT NULL, col_idx INTEGER NOT NULL, "
            "raw TEXT NOT NULL, value TEXT NOT NULL, "
            "PRIMARY KEY (sheet_idx, row_idx, col_idx)) WITHOUT ROWID"
        )
        self._conn.execute(
            "CREATE TABLE view_map ("
            "sheet_idx INTEGER NOT NULL, view_row INTEGER NOT NULL, orig_row INTEGER NOT NULL, "
            "PRIMARY KEY (sheet_idx, view_row)) WITHOUT ROWID"
        )
        self._conn.commit()

        self._progress: dict[str, Any] = {
            "status": "loading",
            "percent": 0,
            "rows_loaded": 0,
            "message": "Preparing spreadsheet...",
            "error": None,
        }
        self._sheets_meta: list[dict[str, Any]] = []
        self._active_view_rows: dict[int, int] = {}
        self._closed = False

    def _set_progress(
        self,
        *,
        status: str | None = None,
        percent: int | None = None,
        rows_loaded: int | None = None,
        message: str | None = None,
        error: str | None = None,
    ) -> None:
        with self._lock:
            if status is not None:
                self._progress["status"] = status
            if percent is not None:
                self._progress["percent"] = max(0, min(100, int(percent)))
            if rows_loaded is not None:
                self._progress["rows_loaded"] = int(rows_loaded)
            if message is not None:
                self._progress["message"] = message
            if error is not None:
                self._progress["error"] = error

    def get_progress(self) -> dict[str, Any]:
        with self._lock:
            return dict(self._progress)

    def load_file(self, file_path: Path) -> None:
        """Load an .xlsx or .csv file into the temporary SQLite store."""
        try:
            if file_path.suffix.lower() == ".csv":
                self._load_csv(file_path)
            else:
                self._load_xlsx(file_path)
            if self._closed:
                return
            self._set_progress(status="ready", percent=100, message="Loaded")
        except Exception as exc:
            if self._closed:
                return
            self._set_progress(status="error", error=str(exc), message=str(exc))

    def _load_csv(self, path: Path) -> None:
        if not path.is_file():
            raise ValueError(f"File not found: {path}")
        size_bytes = path.stat().st_size
        if size_bytes > MAX_CSV_BYTES:
            size_mb = size_bytes / (1024 * 1024)
            raise ValueError(
                f"CSV file is too large ({size_mb:.1f} MB). Deskforge Sheets supports CSV files up to 200 MB."
            )

        with path.open("rb") as fb:
            head = fb.read(4096)
            if b"\x00" in head:
                raise ValueError("This file appears to be binary rather than a valid CSV text file.")

        sample = head.decode("utf-8-sig", errors="replace")
        try:
            dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|") if sample.strip() else csv.excel
        except csv.Error:
            dialect = csv.excel

        self._set_progress(percent=3, message=f"Streaming {path.name}...")
        batch: list[tuple[int, int, int, str, str]] = []
        max_row = 0
        max_col = 0
        bytes_read = 0

        with path.open("r", encoding="utf-8-sig", errors="replace", newline="") as handle:
            reader = csv.reader(handle, dialect=dialect)
            for r_idx, row in enumerate(reader):
                if self._closed:
                    return
                max_row = r_idx + 1
                max_col = max(max_col, len(row))
                for c_idx, val in enumerate(row):
                    bytes_read += len(val) + 1
                    if val != "":
                        batch.append((0, r_idx, c_idx, val, val))
                if len(batch) >= 25_000:
                    with self._lock:
                        self._conn.executemany("INSERT OR REPLACE INTO cells VALUES (?, ?, ?, ?, ?)", batch)
                        self._conn.commit()
                    batch.clear()
                    pct = min(96, max(5, int((bytes_read / max(1, size_bytes)) * 92) + 4))
                    self._set_progress(
                        percent=pct,
                        rows_loaded=max_row,
                        message=f"Loading rows ({max_row:,} loaded)...",
                    )

        if batch:
            with self._lock:
                self._conn.executemany("INSERT OR REPLACE INTO cells VALUES (?, ?, ?, ?, ?)", batch)

        meta = {
            "sheet_idx": 0,
            "name": path.stem[:31] or "Sheet1",
            "rowCount": max(DEFAULT_ROWS, max_row),
            "colCount": max(DEFAULT_COLS, max_col),
        }
        with self._lock:
            self._conn.execute(
                "INSERT OR REPLACE INTO sheets VALUES (?, ?, ?, ?)",
                (0, meta["name"], meta["rowCount"], meta["colCount"]),
            )
            self._conn.commit()
        self._sheets_meta = [meta]
        self._set_progress(rows_loaded=max_row, percent=98)

    def _resolve_xlsx_sheets(self, zf: zipfile.ZipFile) -> list[tuple[str, str]]:
        names = set(zf.namelist())
        if "xl/workbook.xml" not in names:
            sheets = sorted(n for n in names if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"))
            return [(f"Sheet{i + 1}", path) for i, path in enumerate(sheets)]

        wb_root = etree.fromstring(zf.read("xl/workbook.xml"))
        rel_map: dict[str, str] = {}
        if "xl/_rels/workbook.xml.rels" in names:
            rels_root = etree.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
            for rel in rels_root:
                rid = rel.attrib.get("Id")
                target = rel.attrib.get("Target")
                if rid and target:
                    cleaned = target.lstrip("/")
                    if not cleaned.startswith("xl/"):
                        cleaned = f"xl/{cleaned}"
                    rel_map[rid] = cleaned

        result: list[tuple[str, str]] = []
        for idx, sh in enumerate(wb_root.findall(f".//{{{_NS_MAIN}}}sheet")):
            sh_name = sh.attrib.get("name") or f"Sheet{idx + 1}"
            rid = sh.attrib.get(f"{{{_NS_REL}}}id")
            target = rel_map.get(rid or "")
            if target and target in names:
                result.append((sh_name, target))
            else:
                fallback = f"xl/worksheets/sheet{idx + 1}.xml"
                if fallback in names:
                    result.append((sh_name, fallback))
        return result

    def _load_shared_strings(self, zf: zipfile.ZipFile) -> list[str]:
        if "xl/sharedStrings.xml" not in zf.namelist():
            return []
        self._set_progress(percent=4, message="Reading shared text table...")
        strings: list[str] = []
        with zf.open("xl/sharedStrings.xml") as handle:
            for _, elem in etree.iterparse(handle, events=("end",), tag=_TAG_SI):
                if self._closed:
                    return strings
                texts = [t_el.text or "" for t_el in elem.iter(_TAG_T)]
                strings.append("".join(texts))
                elem.clear()
                while elem.getprevious() is not None:
                    del elem.getparent()[0]
        return strings

    def _load_xlsx(self, path: Path) -> None:
        if not path.is_file():
            raise ValueError(f"File not found: {path}")
        size_bytes = path.stat().st_size
        if size_bytes > MAX_XLSX_BYTES:
            size_mb = size_bytes / (1024 * 1024)
            raise ValueError(
                f"File is too large ({size_mb:.1f} MB). Deskforge Sheets supports .xlsx files up to 200 MB."
            )
        if not zipfile.is_zipfile(path):
            raise ValueError(
                "This file is not a valid Excel (.xlsx) workbook. It may be corrupted or an unsupported format."
            )

        with zipfile.ZipFile(path) as zf:
            sheet_entries = self._resolve_xlsx_sheets(zf)
            if not sheet_entries:
                meta = {"sheet_idx": 0, "name": "Sheet1", "rowCount": DEFAULT_ROWS, "colCount": DEFAULT_COLS}
                self._sheets_meta = [meta]
                return

            shared_strings = self._load_shared_strings(zf)
            total_xml_bytes = sum(max(1, zf.getinfo(entry[1]).file_size) for entry in sheet_entries)
            done_xml_bytes = 0
            total_rows_loaded = 0
            metas: list[dict[str, Any]] = []

            for s_idx, (sh_name, xml_path) in enumerate(sheet_entries):
                info = zf.getinfo(xml_path)
                max_row = 0
                max_col = 0
                batch: list[tuple[int, int, int, str, str]] = []
                est_rows_in_sheet = max(1, info.file_size // 180)
                sheet_rows = 0

                self._set_progress(
                    percent=max(8, int((done_xml_bytes / max(1, total_xml_bytes)) * 90) + 6),
                    message=f"Streaming {sh_name}...",
                )

                with zf.open(xml_path) as handle:
                    for _, elem in etree.iterparse(handle, events=("end",), tag=_TAG_ROW):
                        if self._closed:
                            return
                        sheet_rows += 1
                        r_attr = elem.attrib.get("r")
                        fallback_row = int(r_attr) - 1 if r_attr and r_attr.isdigit() else sheet_rows - 1
                        max_row = max(max_row, fallback_row + 1)

                        next_col_fallback = 0
                        for c_el in elem:
                            if c_el.tag != _TAG_C:
                                continue
                            ref = c_el.attrib.get("r")
                            if ref:
                                parsed = _parse_ref(ref)
                                if parsed:
                                    r_idx, c_idx = parsed
                                else:
                                    r_idx, c_idx = fallback_row, next_col_fallback
                            else:
                                r_idx, c_idx = fallback_row, next_col_fallback
                            next_col_fallback = c_idx + 1
                            max_row = max(max_row, r_idx + 1)
                            max_col = max(max_col, c_idx + 1)

                            cell_type = c_el.attrib.get("t", "")
                            f_text: str | None = None
                            v_text: str | None = None
                            is_text: str | None = None
                            for child in c_el:
                                if child.tag == _TAG_F and child.text:
                                    f_text = child.text
                                elif child.tag == _TAG_V and child.text is not None:
                                    v_text = child.text
                                elif child.tag == _TAG_IS:
                                    is_text = "".join(t.text or "" for t in child.iter(_TAG_T))

                            display_val = ""
                            if cell_type == "inlineStr":
                                display_val = is_text or ""
                            elif cell_type == "s":
                                if v_text is not None and v_text.isdigit():
                                    ss_idx = int(v_text)
                                    display_val = shared_strings[ss_idx] if 0 <= ss_idx < len(shared_strings) else ""
                            elif cell_type == "b":
                                display_val = "TRUE" if v_text == "1" else "FALSE"
                            else:
                                display_val = v_text if v_text is not None else ""

                            raw_val = f"={f_text}" if f_text else display_val
                            if raw_val != "" or display_val != "":
                                batch.append((s_idx, r_idx, c_idx, raw_val, display_val))

                        if len(batch) >= 25_000:
                            with self._lock:
                                self._conn.executemany("INSERT OR REPLACE INTO cells VALUES (?, ?, ?, ?, ?)", batch)
                                self._conn.commit()
                            batch.clear()
                            frac = min(1.0, sheet_rows / est_rows_in_sheet)
                            pct = min(97, max(8, int(((done_xml_bytes + info.file_size * frac) / max(1, total_xml_bytes)) * 88) + 8))
                            self._set_progress(
                                percent=pct,
                                rows_loaded=total_rows_loaded + sheet_rows,
                                message=f"Loading {sh_name} ({total_rows_loaded + sheet_rows:,} rows)...",
                            )

                        elem.clear()
                        while elem.getprevious() is not None:
                            del elem.getparent()[0]

                if batch:
                    with self._lock:
                        self._conn.executemany("INSERT OR REPLACE INTO cells VALUES (?, ?, ?, ?, ?)", batch)

                done_xml_bytes += info.file_size
                total_rows_loaded += sheet_rows
                meta = {
                    "sheet_idx": s_idx,
                    "name": sh_name,
                    "rowCount": max(DEFAULT_ROWS, max_row),
                    "colCount": max(DEFAULT_COLS, max_col),
                }
                metas.append(meta)
                with self._lock:
                    self._conn.execute(
                        "INSERT OR REPLACE INTO sheets VALUES (?, ?, ?, ?)",
                        (s_idx, meta["name"], meta["rowCount"], meta["colCount"]),
                    )
                    self._conn.commit()

            self._sheets_meta = metas
            self._set_progress(rows_loaded=total_rows_loaded, percent=99)

    def get_initial_workbook(self, initial_rows: int = 300) -> dict[str, Any]:
        """Return workbook skeleton with initial slice of rows for instant render."""
        sheets: list[dict[str, Any]] = []
        for meta in self._sheets_meta:
            s_idx = meta["sheet_idx"]
            cells = self.fetch_rows(s_idx, 0, initial_rows - 1) if s_idx == 0 else {}
            sheets.append({
                "name": meta["name"],
                "rowCount": meta["rowCount"],
                "colCount": meta["colCount"],
                "colWidths": {},
                "rowHeights": {},
                "frozenRows": 0,
                "frozenCols": 0,
                "merges": [],
                "isLargePaged": True,
                "cells": cells,
            })
        return {"activeSheetIndex": 0, "sheets": sheets}

    def fetch_rows(self, sheet_idx: int, start_row: int, end_row: int) -> dict[str, dict[str, Any]]:
        """Fetch a contiguous vertical slice of cells for the viewport."""
        out: dict[str, dict[str, Any]] = {}
        with self._lock:
            if sheet_idx in self._active_view_rows:
                cur = self._conn.execute(
                    "SELECT v.view_row, c.col_idx, c.raw, c.value "
                    "FROM view_map v "
                    "JOIN cells c ON c.sheet_idx = v.sheet_idx AND c.row_idx = v.orig_row "
                    "WHERE v.sheet_idx = ? AND v.view_row BETWEEN ? AND ?",
                    (sheet_idx, start_row, end_row),
                )
            else:
                cur = self._conn.execute(
                    "SELECT row_idx, col_idx, raw, value FROM cells "
                    "WHERE sheet_idx = ? AND row_idx BETWEEN ? AND ?",
                    (sheet_idx, start_row, end_row),
                )
            for row_idx, col_idx, raw, val in cur:
                out[f"{row_idx},{col_idx}"] = {
                    "raw": raw,
                    "value": _scalar_for_json(val),
                }
        return out

    def update_cells(self, sheet_idx: int, updates: list[dict[str, Any]]) -> None:
        """Persist inline edits back to SQLite so Save includes user edits."""
        if not updates:
            return
        with self._lock:
            has_view = sheet_idx in self._active_view_rows
            for item in updates:
                r = int(item["row"])
                if has_view:
                    mapped = self._conn.execute(
                        "SELECT orig_row FROM view_map WHERE sheet_idx = ? AND view_row = ?",
                        (sheet_idx, r),
                    ).fetchone()
                    if mapped is not None:
                        r = int(mapped[0])
                c = int(item["col"])
                raw = str(item.get("raw") or "")
                val = str(item.get("value") if item.get("value") is not None else raw)
                if raw == "":
                    self._conn.execute(
                        "DELETE FROM cells WHERE sheet_idx = ? AND row_idx = ? AND col_idx = ?",
                        (sheet_idx, r, c),
                    )
                else:
                    self._conn.execute(
                        "INSERT OR REPLACE INTO cells VALUES (?, ?, ?, ?, ?)",
                        (sheet_idx, r, c, raw, val),
                    )
            self._conn.commit()

    def apply_view_query(
        self,
        sheet_idx: int,
        *,
        query: str = "",
        filter_col: int | None = None,
        sort_col: int | None = None,
        sort_asc: bool = True,
        keep_header: bool = True,
    ) -> dict[str, Any]:
        """Filter and/or sort an entire 1M+ row sheet via SQLite and return initial rows."""
        base_row_count = DEFAULT_ROWS
        for meta in self._sheets_meta:
            if int(meta["sheet_idx"]) == sheet_idx:
                base_row_count = int(meta["rowCount"])
                break

        trimmed = query.strip()
        if not trimmed and sort_col is None:
            with self._lock:
                self._conn.execute("DELETE FROM view_map WHERE sheet_idx = ?", (sheet_idx,))
                self._conn.commit()
                self._active_view_rows.pop(sheet_idx, None)
            return {
                "ok": True,
                "active": False,
                "rowCount": base_row_count,
                "matchedRows": base_row_count,
                "totalRows": base_row_count,
                "cells": self.fetch_rows(sheet_idx, 0, 299),
            }

        with self._lock:
            has_header = False
            if keep_header:
                hdr = self._conn.execute(
                    "SELECT 1 FROM cells WHERE sheet_idx = ? AND row_idx = 0 LIMIT 1",
                    (sheet_idx,),
                ).fetchone()
                has_header = hdr is not None

            if trimmed:
                pattern = f"%{trimmed}%"
                if filter_col is not None:
                    cur = self._conn.execute(
                        "SELECT DISTINCT row_idx FROM cells "
                        "WHERE sheet_idx = ? AND col_idx = ? "
                        "AND (value LIKE ? COLLATE NOCASE OR raw LIKE ? COLLATE NOCASE) "
                        "ORDER BY row_idx",
                        (sheet_idx, int(filter_col), pattern, pattern),
                    )
                else:
                    cur = self._conn.execute(
                        "SELECT DISTINCT row_idx FROM cells "
                        "WHERE sheet_idx = ? "
                        "AND (value LIKE ? COLLATE NOCASE OR raw LIKE ? COLLATE NOCASE) "
                        "ORDER BY row_idx",
                        (sheet_idx, pattern, pattern),
                    )
            else:
                cur = self._conn.execute(
                    "SELECT DISTINCT row_idx FROM cells WHERE sheet_idx = ? ORDER BY row_idx",
                    (sheet_idx,),
                )

            data_rows = [int(r[0]) for r in cur if not (has_header and int(r[0]) == 0)]

            if sort_col is not None and data_rows:
                val_rows = self._conn.execute(
                    "SELECT row_idx, value FROM cells WHERE sheet_idx = ? AND col_idx = ?",
                    (sheet_idx, int(sort_col)),
                )
                val_map = {int(r): str(v) for r, v in val_rows}

                non_empty: list[int] = []
                empty_rows: list[int] = []
                for r_idx in data_rows:
                    if val_map.get(r_idx, "").strip() == "":
                        empty_rows.append(r_idx)
                    else:
                        non_empty.append(r_idx)

                def _sort_key(r_idx: int) -> tuple[int, float | str, int]:
                    txt = val_map.get(r_idx, "").strip()
                    try:
                        return (0, float(txt.replace(",", "")), r_idx)
                    except ValueError:
                        return (1, txt.lower(), r_idx)

                non_empty.sort(key=_sort_key, reverse=not sort_asc)
                data_rows = non_empty + empty_rows

            final_rows = ([0] if has_header else []) + data_rows
            matched_count = len(final_rows)
            display_count = max(25, matched_count)

            self._conn.execute("DELETE FROM view_map WHERE sheet_idx = ?", (sheet_idx,))
            if final_rows:
                self._conn.executemany(
                    "INSERT INTO view_map VALUES (?, ?, ?)",
                    ((sheet_idx, view_idx, orig_r) for view_idx, orig_r in enumerate(final_rows)),
                )
            self._conn.commit()
            self._active_view_rows[sheet_idx] = display_count

        return {
            "ok": True,
            "active": True,
            "rowCount": display_count,
            "matchedRows": matched_count,
            "totalRows": base_row_count,
            "cells": self.fetch_rows(sheet_idx, 0, min(299, display_count - 1)),
        }

    def find_matches(self, sheet_idx: int, query: str, limit: int = 500) -> list[dict[str, int]]:
        """Search all rows in SQLite quickly without scanning 1M rows in JS."""
        trimmed = query.strip()
        if not trimmed:
            return []
        pattern = f"%{trimmed}%"
        matches: list[dict[str, int]] = []
        with self._lock:
            if sheet_idx in self._active_view_rows:
                cur = self._conn.execute(
                    "SELECT v.view_row, c.col_idx FROM view_map v "
                    "JOIN cells c ON c.sheet_idx = v.sheet_idx AND c.row_idx = v.orig_row "
                    "WHERE v.sheet_idx = ? AND (c.raw LIKE ? COLLATE NOCASE OR c.value LIKE ? COLLATE NOCASE) "
                    "ORDER BY v.view_row, c.col_idx LIMIT ?",
                    (sheet_idx, pattern, pattern, limit),
                )
            else:
                cur = self._conn.execute(
                    "SELECT row_idx, col_idx FROM cells "
                    "WHERE sheet_idx = ? AND (raw LIKE ? COLLATE NOCASE OR value LIKE ? COLLATE NOCASE) "
                    "ORDER BY row_idx, col_idx LIMIT ?",
                    (sheet_idx, pattern, pattern, limit),
                )
            for row_idx, col_idx in cur:
                matches.append({"row": row_idx, "col": col_idx})
        return matches

    def export_to_csv(self, sheet_idx: int, target_path: Path) -> Path:
        """Stream active sheet rows from SQLite out to CSV atomically."""
        target = target_path.expanduser().resolve()
        target.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_str = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
        os.close(fd)
        tmp = Path(tmp_str)
        try:
            with tmp.open("w", encoding="utf-8", newline="") as handle:
                writer = csv.writer(handle, lineterminator="\n")
                with self._lock:
                    cur = self._conn.execute(
                        "SELECT row_idx, col_idx, value FROM cells WHERE sheet_idx = ? ORDER BY row_idx, col_idx",
                        (sheet_idx,),
                    )
                    current_row = -1
                    row_vals: dict[int, str] = {}
                    max_col = -1
                    for r_idx, c_idx, val in cur:
                        if r_idx != current_row:
                            if current_row >= 0:
                                writer.writerow([row_vals.get(c, "") for c in range(max_col + 1)])
                            # Emit any empty intermediate rows between previous row and r_idx
                            for _empty in range(current_row + 1, r_idx):
                                writer.writerow([])
                            current_row = r_idx
                            row_vals = {}
                            max_col = -1
                        row_vals[c_idx] = val
                        max_col = max(max_col, c_idx)
                    if current_row >= 0:
                        writer.writerow([row_vals.get(c, "") for c in range(max_col + 1)])
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp, target)
        except Exception:
            tmp.unlink(missing_ok=True)
            raise
        return target

    def export_to_xlsx(self, target_path: Path) -> Path:
        """Stream all sheets from SQLite out to .xlsx using openpyxl write_only mode."""
        target = target_path.expanduser().resolve()
        target.parent.mkdir(parents=True, exist_ok=True)
        wb = Workbook(write_only=True)
        with self._lock:
            for meta in self._sheets_meta:
                s_idx = meta["sheet_idx"]
                ws = wb.create_sheet(title=meta["name"][:31] or f"Sheet{s_idx + 1}")
                cur = self._conn.execute(
                    "SELECT row_idx, col_idx, raw FROM cells WHERE sheet_idx = ? ORDER BY row_idx, col_idx",
                    (s_idx,),
                )
                current_row = -1
                row_vals: dict[int, Any] = {}
                max_col = -1
                for r_idx, c_idx, raw in cur:
                    if r_idx != current_row:
                        if current_row >= 0:
                            ws.append([row_vals.get(c) for c in range(max_col + 1)])
                        for _empty in range(current_row + 1, r_idx):
                            ws.append([])
                        current_row = r_idx
                        row_vals = {}
                        max_col = -1
                    row_vals[c_idx] = _coerce_literal_for_write(raw)
                    max_col = max(max_col, c_idx)
                if current_row >= 0:
                    ws.append([row_vals.get(c) for c in range(max_col + 1)])

        fd, tmp_str = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
        os.close(fd)
        tmp = Path(tmp_str)
        try:
            wb.save(str(tmp))
            with tmp.open("rb") as handle:
                os.fsync(handle.fileno())
            os.replace(tmp, target)
        except Exception:
            tmp.unlink(missing_ok=True)
            raise
        return target

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        with self._lock:
            try:
                self._conn.close()
            except Exception:
                pass
            try:
                self._tmpdir.cleanup()
            except Exception:
                pass
