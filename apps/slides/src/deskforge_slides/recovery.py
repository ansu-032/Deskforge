"""Local crash-recovery draft management for Deskforge Slides."""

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


class SlidesRecoveryStore:
    """Persists unsaved presentation recovery snapshots inside recovery_dir/slides."""

    def __init__(self, recovery_dir: Path) -> None:
        self._dir = recovery_dir / "slides"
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
        deck_json: dict[str, Any],
    ) -> None:
        payload = {
            "app_id": "slides",
            "key": key,
            "pid": os.getpid(),
            "file_path": file_path,
            "file_name": file_name,
            "saved_at": time.time(),
            "deck": deck_json,
        }
        atomic_write_text(self.draft_path(key), json.dumps(payload, ensure_ascii=False))

    def load_draft_for_file(self, file_path: Path | str) -> dict[str, Any] | None:
        key = self.key_for_file(file_path)
        return self._read_draft(self.draft_path(key))

    def find_orphaned_untitled_draft(self, current_key: str) -> dict[str, Any] | None:
        newest: dict[str, Any] | None = None
        for candidate in sorted(self._dir.glob("untitled_*.json")):
            if candidate.stem == current_key:
                continue
            draft = self._read_draft(candidate)
            if draft is None:
                continue
            pid = draft.get("pid")
            if isinstance(pid, int) and _is_pid_running(pid):
                continue
            if newest is None or float(draft.get("saved_at", 0)) > float(newest.get("saved_at", 0)):
                newest = draft
        return newest

    def _read_draft(self, path: Path) -> dict[str, Any] | None:
        if not path.is_file():
            return None
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            logger.warning("Ignoring corrupt Slides recovery draft %s (%s)", path, exc)
            return None
        if not isinstance(data, dict) or not isinstance(data.get("deck"), dict):
            return None
        return data

    def clear_draft(self, key: str) -> None:
        try:
            self.draft_path(key).unlink(missing_ok=True)
        except OSError:
            logger.debug("Could not remove Slides recovery draft %s", key, exc_info=True)
