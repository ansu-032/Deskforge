"""Persistent local configuration and atomic file writes for Deskforge."""

from __future__ import annotations

import json
import logging
import os
import tempfile
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Literal

from deskforge_core.paths import DeskforgePaths

logger = logging.getLogger(__name__)

ThemeMode = Literal["system", "light", "dark"]
VALID_THEMES: tuple[ThemeMode, ...] = ("system", "light", "dark")


def atomic_write_text(target: Path, content: str, encoding: str = "utf-8") -> None:
    """Write text atomically via a same-directory temp file and os.replace."""
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_path_str = tempfile.mkstemp(
        prefix=f".{target.name}.",
        suffix=".tmp",
        dir=str(target.parent),
    )
    tmp_path = Path(tmp_path_str)
    try:
        with os.fdopen(fd, "w", encoding=encoding) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_path, target)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise


@dataclass
class AppConfig:
    """Shared user settings across all Deskforge applications."""

    theme: ThemeMode = "system"
    recent_limit: int = 20
    autosave_interval_seconds: int = 30
    privacy_notice_seen: bool = False
    privacy_notice_seen_apps: list[str] = field(default_factory=list)
    check_updates: bool = True

    def to_dict(self) -> dict[str, object]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: dict[str, object]) -> AppConfig:
        theme_val = raw.get("theme", "system")
        theme: ThemeMode = theme_val if theme_val in VALID_THEMES else "system"  # type: ignore[assignment]

        recent_raw = raw.get("recent_limit", 20)
        recent_limit = recent_raw if isinstance(recent_raw, int) and 1 <= recent_raw <= 200 else 20

        autosave_raw = raw.get("autosave_interval_seconds", 30)
        autosave_interval = (
            autosave_raw if isinstance(autosave_raw, int) and 5 <= autosave_raw <= 600 else 30
        )

        privacy_seen = bool(raw.get("privacy_notice_seen", False))
        raw_apps = raw.get("privacy_notice_seen_apps")
        if isinstance(raw_apps, list):
            seen_apps = [str(item) for item in raw_apps if isinstance(item, str) and item.strip()]
        elif privacy_seen:
            # Preserve Writer acknowledgment from earlier single-flag configs without skipping Sheets
            seen_apps = ["writer"]
        else:
            seen_apps = []

        check_updates = bool(raw.get("check_updates", True))

        return cls(
            theme=theme,
            recent_limit=recent_limit,
            autosave_interval_seconds=autosave_interval,
            privacy_notice_seen=privacy_seen,
            privacy_notice_seen_apps=seen_apps,
            check_updates=check_updates,
        )


class ConfigStore:
    """Reads and writes Deskforge configuration locally on disk."""

    def __init__(self, paths: DeskforgePaths | None = None) -> None:
        self._paths = paths or DeskforgePaths.resolve()

    @property
    def config_path(self) -> Path:
        return self._paths.config_file

    def load(self) -> AppConfig:
        """Load configuration from disk, returning defaults if absent or invalid."""
        if not self.config_path.exists():
            return AppConfig()
        try:
            raw = json.loads(self.config_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            logger.warning("Failed to read config at %s (%s); using defaults", self.config_path, exc)
            return AppConfig()
        if not isinstance(raw, dict):
            return AppConfig()
        return AppConfig.from_dict(raw)

    def save(self, config: AppConfig) -> None:
        """Persist configuration atomically."""
        payload = json.dumps(config.to_dict(), indent=2) + "\n"
        atomic_write_text(self.config_path, payload)

    def set_theme(self, theme: ThemeMode) -> AppConfig:
        """Update and persist the UI theme preference."""
        if theme not in VALID_THEMES:
            raise ValueError(f"Unsupported theme: {theme!r}")
        config = self.load()
        config.theme = theme
        self.save(config)
        return config

    def acknowledge_privacy_notice(self, app_id: str | None = None) -> AppConfig:
        """Record that the user acknowledged the first-run local-only privacy notice."""
        config = self.load()
        config.privacy_notice_seen = True
        if app_id and app_id not in config.privacy_notice_seen_apps:
            config.privacy_notice_seen_apps.append(app_id)
        self.save(config)
        return config

    def set_check_updates(self, enabled: bool) -> AppConfig:
        """Enable or disable periodic public release update checks."""
        config = self.load()
        config.check_updates = bool(enabled)
        self.save(config)
        return config
