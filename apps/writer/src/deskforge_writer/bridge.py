"""Desktop bridge for Deskforge Writer."""

from __future__ import annotations

import base64
import logging
import mimetypes
import webbrowser
from pathlib import Path
from typing import Any

from deskforge_core.window import CoreBridge
from deskforge_writer.docx_io import empty_document, read_docx, write_docx

logger = logging.getLogger(__name__)


def _ensure_docx_extension(path: Path) -> Path:
    if path.suffix.lower() != ".docx":
        return path.with_suffix(f"{path.suffix}.docx" if path.suffix else ".docx")
    return path


class WriterBridge(CoreBridge):
    """Bridge methods exposed to a Deskforge Writer window."""

    def __init__(self, initial_file: Path | None = None) -> None:
        super().__init__(app_id="writer")
        self._current_file: Path | None = initial_file
        self._is_dirty = False
        if initial_file is not None and initial_file.exists():
            self._recent_store.record_open(initial_file, app_id="writer")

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

    def load_document(self) -> dict[str, Any]:
        """Load the initial .docx file or return an empty document."""
        if self._current_file is None:
            return {
                "ok": True,
                "file_path": None,
                "file_name": "Untitled.docx",
                "doc": empty_document(),
            }

        if not self._current_file.exists():
            return {
                "ok": False,
                "error": f"File not found: {self._current_file}",
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "doc": empty_document(),
            }

        try:
            doc_json = read_docx(self._current_file)
            self._recent_store.record_open(self._current_file, app_id="writer")
            self._is_dirty = False
            self._sync_window_title()
            return {
                "ok": True,
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "doc": doc_json,
            }
        except Exception as exc:
            logger.exception("Failed to read .docx at %s", self._current_file)
            return {
                "ok": False,
                "error": f"Could not open document: {exc}",
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "doc": empty_document(),
            }

    def set_dirty(self, dirty: bool) -> bool:
        """Update dirty state and reflect unsaved marker in window title."""
        self._is_dirty = bool(dirty)
        self._sync_window_title()
        return self._is_dirty

    def save_document(self, doc_json: dict[str, Any]) -> dict[str, Any]:
        """Save to the active .docx file, prompting Save As if untitled."""
        if self._current_file is None:
            return self.save_document_as(doc_json)
        return self._write_to_path(doc_json, self._current_file)

    def save_document_as(self, doc_json: dict[str, Any]) -> dict[str, Any]:
        """Prompt for a target .docx path and save atomically."""
        default_name = self._current_file.name if self._current_file else "Untitled.docx"
        chosen = self.save_file_dialog(
            default_filename=default_name,
            file_types=["Word Documents (*.docx)"],
        )
        if not chosen:
            return {"ok": False, "cancelled": True}

        target = _ensure_docx_extension(Path(chosen).expanduser().resolve())
        return self._write_to_path(doc_json, target)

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

    def open_external_url(self, url: str) -> bool:
        """Open an http/https/mailto link in the system browser if explicitly clicked."""
        trimmed = url.strip()
        if not trimmed.startswith(("http://", "https://", "mailto:")):
            return False
        return webbrowser.open(trimmed)

    def _write_to_path(self, doc_json: dict[str, Any], target: Path) -> dict[str, Any]:
        try:
            write_docx(doc_json, target)
            self._current_file = target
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
