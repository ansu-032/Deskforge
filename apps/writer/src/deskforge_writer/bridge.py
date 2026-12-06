"""Desktop bridge for Deskforge Writer."""

from __future__ import annotations

import base64
import logging
import mimetypes
from pathlib import Path
from typing import Any

from deskforge_core.window import CoreBridge
from deskforge_writer.docx_io import empty_document, read_docx, read_plain_text_doc, write_docx
from deskforge_writer.pdf_export import export_webview_to_pdf
from deskforge_writer.recovery import RecoveryStore
from deskforge_writer.templates import get_template_doc, list_templates

logger = logging.getLogger(__name__)


def _ensure_extension(path: Path, ext: str) -> Path:
    normalized = ext if ext.startswith(".") else f".{ext}"
    if path.suffix.lower() != normalized.lower():
        return path.with_suffix(f"{path.suffix}{normalized}" if path.suffix else normalized)
    return path


class WriterBridge(CoreBridge):
    """Bridge methods exposed to a Deskforge Writer window."""

    def __init__(self, initial_file: Path | None = None, template: str | None = None) -> None:
        super().__init__(app_id="writer")
        self._current_file: Path | None = initial_file
        self._initial_template: str | None = template
        self._source_dir: Path | None = None
        self._suggested_name: str | None = None
        self._is_dirty = False
        self._recovery = RecoveryStore(self._paths.recovery_dir)
        self._recovery_key = (
            self._recovery.key_for_file(initial_file)
            if initial_file is not None
            else self._recovery.new_untitled_key()
        )
        if initial_file is not None and initial_file.exists():
            self._recent_store.record_open(initial_file, app_id="writer")

    def attach_window(self, window: Any) -> None:
        super().attach_window(window)
        if hasattr(window, "events") and hasattr(window.events, "closing"):
            window.events.closing += self._on_window_closing

    def _on_window_closing(self) -> bool:
        if self._is_dirty and self._window is not None:
            should_close = self._window.create_confirmation_dialog(
                "Unsaved changes",
                "This document has unsaved changes. Close anyway and discard your edits?",
            )
            if not should_close:
                return False
        self._recovery.clear_draft(self._recovery_key)
        return True

    def _window_title(self) -> str:
        name = self._current_file.name if self._current_file else "Untitled.docx"
        prefix = "*" if self._is_dirty else ""
        return f"{prefix}{name} — Deskforge Writer"

    def _sync_window_title(self) -> None:
        self.set_window_title(self._window_title())

    def get_initial_context(self) -> dict[str, object]:
        return {
            "app_id": "writer",
            "file_path": str(self._current_file) if self._current_file else None,
            "file_name": self._current_file.name if self._current_file else "Untitled.docx",
        }

    def list_templates(self) -> list[dict[str, str]]:
        """Return metadata for built-in starter templates."""
        return list_templates()

    def load_document(self) -> dict[str, Any]:
        """Load the initial document (.docx, .txt, .md), template, or empty doc."""
        if self._current_file is None:
            if self._initial_template:
                return {
                    "ok": True,
                    "file_path": None,
                    "file_name": self._suggested_name or "Untitled.docx",
                    "doc": get_template_doc(self._initial_template),
                    "recovery_draft": None,
                }
            orphan = self._recovery.find_orphaned_untitled_draft(self._recovery_key)
            return {
                "ok": True,
                "file_path": None,
                "file_name": "Untitled.docx",
                "doc": empty_document(),
                "recovery_draft": orphan,
            }

        if not self._current_file.exists():
            return {
                "ok": False,
                "error": f"File not found: {self._current_file}",
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "doc": empty_document(),
                "recovery_draft": None,
            }

        suffix = self._current_file.suffix.lower()
        try:
            if suffix in (".txt", ".md"):
                source_path = self._current_file
                doc_json = read_plain_text_doc(source_path)
                self._recent_store.record_open(source_path, app_id="writer")
                self._source_dir = source_path.parent
                self._suggested_name = f"{source_path.stem}.docx"
                self._current_file = None
                self._recovery_key = self._recovery.new_untitled_key()
                self._is_dirty = False
                self._sync_window_title()
                return {
                    "ok": True,
                    "file_path": None,
                    "file_name": self._suggested_name,
                    "doc": doc_json,
                    "recovery_draft": None,
                }

            doc_json = read_docx(self._current_file)
            self._recent_store.record_open(self._current_file, app_id="writer")
            self._is_dirty = False
            self._sync_window_title()
            draft = self._recovery.load_draft_for_file(self._current_file)
            return {
                "ok": True,
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "doc": doc_json,
                "recovery_draft": draft,
            }
        except Exception as exc:
            logger.exception("Failed to read document at %s", self._current_file)
            return {
                "ok": False,
                "error": f"Could not open document: {exc}",
                "file_path": str(self._current_file) if self._current_file else None,
                "file_name": self._current_file.name if self._current_file else "Untitled.docx",
                "doc": empty_document(),
                "recovery_draft": None,
            }

    def open_file_in_window(self, file_path: str) -> dict[str, Any]:
        """Open a file into the current Writer window when no file is active."""
        prev_file = self._current_file
        prev_key = self._recovery_key
        prev_source_dir = self._source_dir
        prev_suggested = self._suggested_name
        prev_dirty = self._is_dirty

        target = Path(file_path).expanduser().resolve()
        self._current_file = target
        self._initial_template = None
        self._source_dir = None
        self._suggested_name = None
        self._recovery_key = self._recovery.key_for_file(target)

        result = self.load_document()
        if not result.get("ok"):
            self._current_file = prev_file
            self._recovery_key = prev_key
            self._source_dir = prev_source_dir
            self._suggested_name = prev_suggested
            self._is_dirty = prev_dirty
            self._sync_window_title()
            return result

        if prev_key != self._recovery_key:
            self._recovery.clear_draft(prev_key)
        return result

    def set_dirty(self, dirty: bool) -> bool:
        """Update dirty state and reflect unsaved marker in window title."""
        self._is_dirty = bool(dirty)
        self._sync_window_title()
        return self._is_dirty

    def save_recovery_draft(self, doc_json: dict[str, Any]) -> bool:
        """Save a local crash-recovery draft for unsaved edits."""
        try:
            self._recovery.save_draft(
                self._recovery_key,
                file_path=str(self._current_file) if self._current_file else None,
                file_name=self._current_file.name if self._current_file else "Untitled.docx",
                doc_json=doc_json,
            )
            return True
        except Exception:
            logger.exception("Failed to write recovery draft")
            return False

    def discard_recovery_draft(self, draft_key: str | None = None) -> bool:
        """Remove a recovery draft once restored or discarded."""
        self._recovery.clear_draft(draft_key or self._recovery_key)
        return True

    def save_document(self, doc_json: dict[str, Any]) -> dict[str, Any]:
        """Save to the active .docx file, prompting Save As if untitled."""
        if self._current_file is None:
            return self.save_document_as(doc_json)
        return self._write_to_path(doc_json, self._current_file)

    def save_document_as(self, doc_json: dict[str, Any]) -> dict[str, Any]:
        """Prompt for a target .docx path and save atomically."""
        default_name = (
            self._current_file.name
            if self._current_file
            else (self._suggested_name or "Untitled.docx")
        )
        hint_path = self._current_file or (
            self._source_dir / default_name if self._source_dir else None
        )
        target_dir = self._paths.default_save_directory(hint_path)
        chosen = self.save_file_dialog(
            default_filename=default_name,
            file_types=["Word Documents (*.docx)"],
            directory=str(target_dir),
        )
        if not chosen:
            return {"ok": False, "cancelled": True}

        target = _ensure_extension(Path(chosen).expanduser().resolve(), ".docx")
        return self._write_to_path(doc_json, target)

    def _write_to_path(self, doc_json: dict[str, Any], target: Path) -> dict[str, Any]:
        try:
            write_docx(doc_json, target)
            old_key = self._recovery_key
            self._current_file = target
            self._recovery_key = self._recovery.key_for_file(target)
            self._recovery.clear_draft(old_key)
            self._recovery.clear_draft(self._recovery_key)
            self._is_dirty = False
            self._recent_store.record_open(target, app_id="writer")
            self._sync_window_title()
            return {
                "ok": True,
                "file_path": str(target),
                "file_name": target.name,
            }
        except Exception as exc:
            logger.exception("Failed to write .docx at %s", target)
            return {
                "ok": False,
                "error": f"Could not save document: {exc}",
            }

    def export_pdf(self, page_setup: dict[str, Any] | None = None) -> dict[str, Any]:
        """Prompt for a .pdf output path and export the current document cleanly."""
        base_stem = (
            self._current_file.stem
            if self._current_file
            else (Path(self._suggested_name).stem if self._suggested_name else "Untitled")
        )
        hint_path = self._current_file or (
            self._source_dir / f"{base_stem}.pdf" if self._source_dir else None
        )
        target_dir = self._paths.default_save_directory(hint_path)
        chosen = self.save_file_dialog(
            default_filename=f"{base_stem}.pdf",
            file_types=["PDF Documents (*.pdf)"],
            directory=str(target_dir),
        )
        if not chosen:
            return {"ok": False, "cancelled": True}

        target = _ensure_extension(Path(chosen).expanduser().resolve(), ".pdf")
        try:
            exported = export_webview_to_pdf(self._window, target, page_setup=page_setup)
            return {"ok": True, "file_path": str(exported), "file_name": exported.name}
        except Exception as exc:
            logger.exception("Failed to export PDF to %s", target)
            return {"ok": False, "error": f"Could not export PDF: {exc}"}

    def pick_image_file(self) -> dict[str, Any]:
        """Prompt for a local image file and return a base64 data URL."""
        chosen = self.open_file_dialog(["Image files (*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp)"])
        if not chosen:
            return {"ok": False, "cancelled": True}

        path = Path(chosen)
        if not path.is_file():
            return {"ok": False, "error": f"Image file not found: {path}"}

        try:
            raw = path.read_bytes()
        except OSError as exc:
            return {"ok": False, "error": f"Could not read image: {exc}"}

        mime, _ = mimetypes.guess_type(path.name)
        if not mime or not mime.startswith("image/"):
            mime = "image/png"
        b64 = base64.b64encode(raw).decode("ascii")
        return {
            "ok": True,
            "name": path.name,
            "data_url": f"data:{mime};base64,{b64}",
        }
