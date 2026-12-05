"""Desktop bridge for Deskforge Writer."""

from __future__ import annotations

from pathlib import Path

from deskforge_core.window import CoreBridge


class WriterBridge(CoreBridge):
    """Bridge methods exposed to a Deskforge Writer window."""

    def __init__(self, initial_file: Path | None = None) -> None:
        super().__init__(app_id="writer")
        self._initial_file = initial_file
        if initial_file is not None and initial_file.exists():
            self._recent_store.record_open(initial_file, app_id="writer")

    def get_initial_context(self) -> dict[str, object]:
        return {
            "app_id": "writer",
            "file_path": str(self._initial_file) if self._initial_file else None,
            "file_name": self._initial_file.name if self._initial_file else "Untitled.docx",
        }
