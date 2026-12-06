"""Local autosave and crash-recovery draft management for Deskforge Sheets."""

from __future__ import annotations

import hashlib
import json
import logging
import os
import time
from pathlib import Path
from typing import Any

from deskforge_core.config import atomic_write_text

logger = logging.getLogger(__name__)


def _is_pid_running(pid: int) -> bool:
    if pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


class SheetsRecoveryStore:
    """Persists unsaved workbook recovery snapshots inside recovery_dir/sheets."""

    def __init__(self, recovery_dir: Path) -> None:
        self._dir = recovery_dir / "sheets"
        self._dir.mkdir(parents=True, exist_ok=True)

    @staticmethod
    def key_for_file(file_path: Path | str) -> str:
        resolved = str(Path(file_path).expanduser().resolve())
        digest = hashlib.sha256(resolved.encode("utf-8")).hexdigest()[:16]
        return f"file_{digest}"

    @staticmethod
    def new_untitled_key() -> str:
        return f"untitled_{os.getpid()}_{int(time.time() * 1000)}"

    def draft_path(self, key: str) -> Path:
        return self._dir / f"{key}.json"

    def save_draft(
        self,
        key: str,
        *,
        file_path: str | None,
        file_name: str,
        workbook_json: dict[str, Any],
    ) -> None:
        payload = {
            "app_id": "sheets",
            "key": key,
            "pid": os.getpid(),
            "file_path": file_path,
            "file_name": file_name,
            "saved_at": time.time(),
            "workbook": workbook_json,
        }
        atomic_write_text(self.draft_path(key), json.dumps(payload))

    def load_draft_for_file(self, file_path: Path) -> dict[str, Any] | None:
        key = self.key_for_file(file_path)
        path = self.draft_path(key)
        if not path.is_file():
            return None
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            logger.warning("Ignoring corrupt Sheets recovery draft %s (%s)", path, exc)
            return None
        if not isinstance(data, dict) or not isinstance(data.get("workbook"), dict):
            return None
        return data

    def find_orphaned_untitled_draft(self, current_key: str) -> dict[str, Any] | None:
        """Return the newest orphaned untitled Sheets draft whose owning process is dead."""
        candidates: list[tuple[float, dict[str, Any]]] = []
        for path in self._dir.glob("untitled_*.json"):
            if path.stem == current_key:
                continue
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if not isinstance(data, dict) or not isinstance(data.get("workbook"), dict):
                continue
            pid = data.get("pid")
            if isinstance(pid, int) and _is_pid_running(pid):
                continue
            saved_at = float(data.get("saved_at") or 0.0)
            candidates.append((saved_at, data))

        if not candidates:
            return None
        candidates.sort(key=lambda pair: pair[0], reverse=True)
        return candidates[0][1]

    def clear_draft(self, key: str) -> None:
        path = self.draft_path(key)
        if path.exists():
            path.unlink(missing_ok=True)
