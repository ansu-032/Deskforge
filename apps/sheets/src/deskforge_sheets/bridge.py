"""Desktop bridge for Deskforge Sheets."""

from __future__ import annotations

import logging
import threading
from pathlib import Path
from typing import Any

from deskforge_core.window import CoreBridge, confirm_discard_unsaved_changes
from deskforge_sheets.large_store import LargeWorkbookStore, should_use_large_mode
from deskforge_sheets.pdf_export import export_webview_to_pdf
from deskforge_sheets.recovery import SheetsRecoveryStore
from deskforge_sheets.templates import get_template_workbook, list_templates
from deskforge_sheets.xlsx_io import (
    empty_workbook,
    read_workbook,
    write_csv_workbook,
    write_xlsx,
)

logger = logging.getLogger(__name__)


def _resolve_save_target(path: Path) -> Path:
    suffix = path.suffix.lower()
    if suffix in (".xlsx", ".csv"):
        return path
    return path.with_suffix(f"{path.suffix}.xlsx" if path.suffix else ".xlsx")


class SheetsBridge(CoreBridge):
    """Bridge methods exposed to a Deskforge Sheets window."""

    def __init__(self, initial_file: Path | None = None, template: str | None = None) -> None:
        super().__init__(app_id="sheets")
        self._current_file: Path | None = initial_file
        self._initial_template: str | None = template
        self._is_dirty = False
        self._large_store: LargeWorkbookStore | None = None
        self._load_thread: threading.Thread | None = None
        self._recovery = SheetsRecoveryStore(self._paths.recovery_dir)
        self._recovery_key = (
            self._recovery.key_for_file(initial_file)
            if initial_file is not None
            else self._recovery.new_untitled_key()
        )
        if initial_file is not None and initial_file.exists():
            self._recent_store.record_open(initial_file, app_id="sheets")

    def attach_window(self, window: Any) -> None:
        super().attach_window(window)
        if hasattr(window, "events") and hasattr(window.events, "closing"):
            window.events.closing += self._on_window_closing

    def _on_window_closing(self) -> bool:
        if self._is_dirty and not confirm_discard_unsaved_changes(self._window, "spreadsheet"):
            return False
        self._recovery.clear_draft(self._recovery_key)
        self.cleanup()
        return True

    def cleanup(self) -> None:
        if self._large_store is not None:
            self._large_store.close()
            self._large_store = None

    def _window_title(self) -> str:
        name = self._current_file.name if self._current_file else "Untitled.xlsx"
        prefix = "*" if self._is_dirty else ""
        return f"{prefix}{name} — Deskforge Sheets"

    def _sync_window_title(self) -> None:
        self.set_window_title(self._window_title())

    def get_initial_context(self) -> dict[str, object]:
        return {
            "app_id": "sheets",
            "file_path": str(self._current_file) if self._current_file else None,
            "file_name": self._current_file.name if self._current_file else "Untitled.xlsx",
        }

    def list_templates(self) -> list[dict[str, str]]:
        """Return built-in Sheets starter templates."""
        return list_templates()

    def load_workbook(self) -> dict[str, Any]:
        """Load the initial .xlsx/.csv file, template, or blank workbook."""
        if self._current_file is None:
            if self._initial_template:
                return {
                    "ok": True,
                    "file_path": None,
                    "file_name": "Untitled.xlsx",
                    "workbook": get_template_workbook(self._initial_template),
                    "recovery_draft": None,
                }
            orphan = self._recovery.find_orphaned_untitled_draft(self._recovery_key)
            return {
                "ok": True,
                "file_path": None,
                "file_name": "Untitled.xlsx",
                "workbook": empty_workbook(),
                "recovery_draft": orphan,
            }

        if not self._current_file.exists():
            return {
                "ok": False,
                "error": f"File not found: {self._current_file}",
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "workbook": empty_workbook(),
                "recovery_draft": None,
            }

        try:
            if self._large_store is not None:
                self._large_store.close()
                self._large_store = None

            if should_use_large_mode(self._current_file):
                store = LargeWorkbookStore()
                self._large_store = store
                target_path = self._current_file
                self._load_thread = threading.Thread(
                    target=store.load_file,
                    args=(target_path,),
                    daemon=True,
                )
                self._load_thread.start()
                self._recent_store.record_open(target_path, app_id="sheets")
                self._is_dirty = False
                self._sync_window_title()
                return {
                    "ok": True,
                    "loading_async": True,
                    "is_large": True,
                    "file_path": str(target_path),
                    "file_name": target_path.name,
                    "is_csv": target_path.suffix.lower() == ".csv",
                    "workbook": empty_workbook(),
                    "recovery_draft": None,
                }

            workbook_json = read_workbook(self._current_file)
            self._recent_store.record_open(self._current_file, app_id="sheets")
            self._is_dirty = False
            self._sync_window_title()
            draft = self._recovery.load_draft_for_file(self._current_file)
            return {
                "ok": True,
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "is_csv": self._current_file.suffix.lower() == ".csv",
                "workbook": workbook_json,
                "recovery_draft": draft,
            }
        except Exception as exc:
            logger.exception("Failed to read workbook at %s", self._current_file)
            return {
                "ok": False,
                "error": f"Could not open spreadsheet: {exc}",
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "workbook": empty_workbook(),
                "recovery_draft": None,
            }

    def open_file_in_window(self, file_path: str) -> dict[str, Any]:
        """Open a file into the current Sheets window when no file is active."""
        prev_file = self._current_file
        prev_key = self._recovery_key
        prev_dirty = self._is_dirty

        target = Path(file_path).expanduser().resolve()
        self._current_file = target
        self._initial_template = None
        self._recovery_key = self._recovery.key_for_file(target)

        result = self.load_workbook()
        if not result.get("ok"):
            self._current_file = prev_file
            self._recovery_key = prev_key
            self._is_dirty = prev_dirty
            self._sync_window_title()
            return result

        if prev_key != self._recovery_key:
            self._recovery.clear_draft(prev_key)
        return result

    def get_load_progress(self) -> dict[str, Any]:
        """Poll large-file background loader status and return initial slice once ready."""
        if self._large_store is None:
            return {"status": "idle", "percent": 100, "rows_loaded": 0, "message": ""}
        prog = self._large_store.get_progress()
        if prog.get("status") == "ready":
            prog["workbook"] = self._large_store.get_initial_workbook()
        return prog

    def fetch_sheet_rows(self, sheet_idx: int, start_row: int, end_row: int) -> dict[str, Any]:
        """Return rows in [start_row, end_row] for the active paged large sheet."""
        if self._large_store is None:
            return {}
        return self._large_store.fetch_rows(int(sheet_idx), int(start_row), int(end_row))

    def update_large_cells(self, sheet_idx: int, updates: list[dict[str, Any]]) -> bool:
        """Persist cell edits into the active SQLite large-workbook store."""
        if self._large_store is None:
            return False
        self._large_store.update_cells(int(sheet_idx), updates)
        return True

    def find_in_large_sheet(self, sheet_idx: int, query: str) -> list[dict[str, int]]:
        """Run fast indexed text search across all rows in the active large sheet."""
        if self._large_store is None:
            return []
        return self._large_store.find_matches(int(sheet_idx), query)

    def apply_large_view(
        self,
        sheet_idx: int,
        query: str = "",
        filter_col: int | None = None,
        sort_col: int | None = None,
        sort_asc: bool = True,
    ) -> dict[str, Any]:
        """Filter or sort a 1M+ row sheet in SQLite and return refreshed initial cells."""
        if self._large_store is None:
            return {"ok": False}
        col_filter = int(filter_col) if filter_col is not None else None
        col_sort = int(sort_col) if sort_col is not None else None
        return self._large_store.apply_view_query(
            int(sheet_idx),
            query=query,
            filter_col=col_filter,
            sort_col=col_sort,
            sort_asc=bool(sort_asc),
        )

    def set_dirty(self, dirty: bool) -> bool:
        self._is_dirty = bool(dirty)
        self._sync_window_title()
        return self._is_dirty

    def save_recovery_draft(self, workbook_json: dict[str, Any]) -> bool:
        if self._large_store is not None:
            return True
        try:
            self._recovery.save_draft(
                self._recovery_key,
                file_path=str(self._current_file) if self._current_file else None,
                file_name=self._current_file.name if self._current_file else "Untitled.xlsx",
                workbook_json=workbook_json,
            )
            return True
        except Exception:
            logger.exception("Failed to write Sheets recovery draft")
            return False

    def discard_recovery_draft(self, draft_key: str | None = None) -> bool:
        self._recovery.clear_draft(draft_key or self._recovery_key)
        return True

    def save_workbook(self, workbook_json: dict[str, Any]) -> dict[str, Any]:
        """Save to the active .xlsx/.csv file, prompting Save As if untitled."""
        if self._current_file is None:
            return self.save_workbook_as(workbook_json)
        return self._write_to_path(workbook_json, self._current_file)

    def save_workbook_as(self, workbook_json: dict[str, Any]) -> dict[str, Any]:
        """Prompt for a target .xlsx or .csv path and save atomically."""
        default_name = self._current_file.name if self._current_file else "Untitled.xlsx"
        target_dir = self._paths.default_save_directory(self._current_file)
        chosen = self.save_file_dialog(
            default_filename=default_name,
            file_types=[
                "Excel Workbook (*.xlsx)",
                "CSV Files (*.csv)",
            ],
            directory=str(target_dir),
        )
        if not chosen:
            return {"ok": False, "cancelled": True}

        target = _resolve_save_target(Path(chosen).expanduser().resolve())
        return self._write_to_path(workbook_json, target)

    def _write_to_path(self, workbook_json: dict[str, Any], target: Path) -> dict[str, Any]:
        try:
            if self._large_store is not None:
                active_idx = int(workbook_json.get("activeSheetIndex") or 0)
                if target.suffix.lower() == ".csv":
                    self._large_store.export_to_csv(active_idx, target)
                else:
                    self._large_store.export_to_xlsx(target)
            elif target.suffix.lower() == ".csv":
                write_csv_workbook(workbook_json, target)
            else:
                write_xlsx(workbook_json, target)

            old_key = self._recovery_key
            self._current_file = target
            self._recovery_key = self._recovery.key_for_file(target)
            self._recovery.clear_draft(old_key)
            self._recovery.clear_draft(self._recovery_key)
            self._is_dirty = False
            self._recent_store.record_open(target, app_id="sheets")
            self._sync_window_title()
            return {
                "ok": True,
                "file_path": str(target),
                "file_name": target.name,
                "is_csv": target.suffix.lower() == ".csv",
            }
        except Exception as exc:
            logger.exception("Failed to write workbook at %s", target)
            return {
                "ok": False,
                "error": f"Could not save spreadsheet: {exc}",
            }

    def export_pdf(self) -> dict[str, Any]:
        """Prompt for a .pdf output path and export the active sheet cleanly."""
        base_stem = self._current_file.stem if self._current_file else "Untitled"
        target_dir = self._paths.default_save_directory(self._current_file)
        chosen = self.save_file_dialog(
            default_filename=f"{base_stem}.pdf",
            file_types=["PDF Documents (*.pdf)"],
            directory=str(target_dir),
        )
        if not chosen:
            return {"ok": False, "cancelled": True}

        target = Path(chosen).expanduser().resolve()
        if target.suffix.lower() != ".pdf":
            target = target.with_suffix(f"{target.suffix}.pdf" if target.suffix else ".pdf")

        try:
            exported = export_webview_to_pdf(self._window, target, landscape=True)
            return {"ok": True, "file_path": str(exported), "file_name": exported.name}
        except Exception as exc:
            logger.exception("Failed to export PDF to %s", target)
            return {"ok": False, "error": f"Could not export PDF: {exc}"}
