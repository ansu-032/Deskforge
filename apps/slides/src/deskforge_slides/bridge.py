"""Desktop bridge for Deskforge Slides."""

from __future__ import annotations

import base64
import logging
import mimetypes
from pathlib import Path
from typing import Any

from deskforge_core.window import CoreBridge, confirm_discard_unsaved_changes
from deskforge_slides.pdf_export import export_webview_to_pdf
from deskforge_slides.pptx_io import empty_deck, read_pptx, write_pptx
from deskforge_slides.recovery import SlidesRecoveryStore
from deskforge_slides.templates import get_template_deck, list_templates

logger = logging.getLogger(__name__)


def _ensure_extension(path: Path, ext: str) -> Path:
    normalized = ext if ext.startswith(".") else f".{ext}"
    if path.suffix.lower() != normalized.lower():
        return path.with_suffix(f"{path.suffix}{normalized}" if path.suffix else normalized)
    return path


class SlidesBridge(CoreBridge):
    """Bridge methods exposed to a Deskforge Slides window."""

    def __init__(self, initial_file: Path | None = None, template: str | None = None) -> None:
        super().__init__(app_id="slides")
        self._current_file: Path | None = initial_file
        self._initial_template: str | None = template
        self._is_dirty = False
        self._recovery = SlidesRecoveryStore(self._paths.recovery_dir)
        self._recovery_key = (
            self._recovery.key_for_file(initial_file)
            if initial_file is not None
            else self._recovery.new_untitled_key()
        )
        if initial_file is not None and initial_file.exists():
            self._recent_store.record_open(initial_file, app_id="slides")

    def attach_window(self, window: Any) -> None:
        super().attach_window(window)
        if hasattr(window, "events") and hasattr(window.events, "closing"):
            window.events.closing += self._on_window_closing

    def _on_window_closing(self) -> bool:
        if self._is_dirty and not confirm_discard_unsaved_changes(self._window, "presentation"):
            return False
        self._recovery.clear_draft(self._recovery_key)
        return True

    def _window_title(self) -> str:
        name = self._current_file.name if self._current_file else "Untitled.pptx"
        prefix = "*" if self._is_dirty else ""
        return f"{prefix}{name} — Deskforge Slides"

    def _sync_window_title(self) -> None:
        self.set_window_title(self._window_title())

    def get_initial_context(self) -> dict[str, object]:
        return {
            "app_id": "slides",
            "file_path": str(self._current_file) if self._current_file else None,
            "file_name": self._current_file.name if self._current_file else "Untitled.pptx",
        }

    def list_templates(self) -> list[dict[str, str]]:
        """Return built-in Slides starter templates."""
        return list_templates()

    def load_presentation(self) -> dict[str, Any]:
        """Load the initial .pptx file, template, or blank presentation."""
        if self._current_file is None:
            if self._initial_template:
                return {
                    "ok": True,
                    "file_path": None,
                    "file_name": "Untitled.pptx",
                    "deck": get_template_deck(self._initial_template),
                    "recovery_draft": None,
                }
            orphan = self._recovery.find_orphaned_untitled_draft(self._recovery_key)
            return {
                "ok": True,
                "file_path": None,
                "file_name": "Untitled.pptx",
                "deck": empty_deck(),
                "recovery_draft": orphan,
            }

        if not self._current_file.exists():
            return {
                "ok": False,
                "error": f"File not found: {self._current_file}",
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "deck": empty_deck(),
                "recovery_draft": None,
            }

        try:
            deck_json = read_pptx(self._current_file)
            self._recent_store.record_open(self._current_file, app_id="slides")
            self._is_dirty = False
            self._sync_window_title()
            draft = self._recovery.load_draft_for_file(self._current_file)
            return {
                "ok": True,
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "deck": deck_json,
                "recovery_draft": draft,
            }
        except Exception as exc:
            logger.exception("Failed to read presentation at %s", self._current_file)
            return {
                "ok": False,
                "error": f"Could not open presentation: {exc}",
                "file_path": str(self._current_file),
                "file_name": self._current_file.name,
                "deck": empty_deck(),
                "recovery_draft": None,
            }

    def open_file_in_window(self, file_path: str) -> dict[str, Any]:
        """Open a .pptx file into the current Slides window."""
        prev_file = self._current_file
        prev_key = self._recovery_key
        prev_dirty = self._is_dirty

        target = Path(file_path).expanduser().resolve()
        self._current_file = target
        self._initial_template = None
        self._recovery_key = self._recovery.key_for_file(target)

        result = self.load_presentation()
        if not result.get("ok"):
            self._current_file = prev_file
            self._recovery_key = prev_key
            self._is_dirty = prev_dirty
            self._sync_window_title()
            return result

        if prev_key != self._recovery_key:
            self._recovery.clear_draft(prev_key)
        return result

    def set_dirty(self, dirty: bool) -> bool:
        self._is_dirty = bool(dirty)
        self._sync_window_title()
        return self._is_dirty

    def save_recovery_draft(self, deck_json: dict[str, Any]) -> bool:
        try:
            self._recovery.save_draft(
                self._recovery_key,
                file_path=str(self._current_file) if self._current_file else None,
                file_name=self._current_file.name if self._current_file else "Untitled.pptx",
                deck_json=deck_json,
            )
            return True
        except Exception:
            logger.exception("Failed to write Slides recovery draft")
            return False

    def discard_recovery_draft(self, draft_key: str | None = None) -> bool:
        self._recovery.clear_draft(draft_key or self._recovery_key)
        return True

    def save_presentation(self, deck_json: dict[str, Any]) -> dict[str, Any]:
        if self._current_file is None:
            return self.save_presentation_as(deck_json)
        return self._write_to_path(deck_json, self._current_file)

    def save_presentation_as(self, deck_json: dict[str, Any]) -> dict[str, Any]:
        default_name = self._current_file.name if self._current_file else "Untitled.pptx"
        target_dir = self._paths.default_save_directory(self._current_file)
        chosen = self.save_file_dialog(
            default_filename=default_name,
            file_types=["PowerPoint Presentations (*.pptx)"],
            directory=str(target_dir),
        )
        if not chosen:
            return {"ok": False, "cancelled": True}

        target = _ensure_extension(Path(chosen).expanduser().resolve(), ".pptx")
        return self._write_to_path(deck_json, target)

    def _write_to_path(self, deck_json: dict[str, Any], target: Path) -> dict[str, Any]:
        try:
            write_pptx(deck_json, target)
            old_key = self._recovery_key
            self._current_file = target
            self._recovery_key = self._recovery.key_for_file(target)
            self._recovery.clear_draft(old_key)
            self._recovery.clear_draft(self._recovery_key)
            self._is_dirty = False
            self._recent_store.record_open(target, app_id="slides")
            self._sync_window_title()
            return {
                "ok": True,
                "file_path": str(target),
                "file_name": target.name,
            }
        except Exception as exc:
            logger.exception("Failed to write presentation at %s", target)
            return {
                "ok": False,
                "error": f"Could not save presentation: {exc}",
            }

    def export_pdf(self) -> dict[str, Any]:
        base_stem = self._current_file.stem if self._current_file else "Untitled"
        target_dir = self._paths.default_save_directory(self._current_file)
        chosen = self.save_file_dialog(
            default_filename=f"{base_stem}.pdf",
            file_types=["PDF Documents (*.pdf)"],
            directory=str(target_dir),
        )
        if not chosen:
            return {"ok": False, "cancelled": True}

        target = _ensure_extension(Path(chosen).expanduser().resolve(), ".pdf")
        try:
            exported = export_webview_to_pdf(self._window, target)
            return {"ok": True, "file_path": str(exported), "file_name": exported.name}
        except Exception as exc:
            logger.exception("Failed to export presentation PDF to %s", target)
            return {"ok": False, "error": f"Could not export PDF: {exc}"}

    def pick_image_file(self) -> dict[str, Any]:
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
