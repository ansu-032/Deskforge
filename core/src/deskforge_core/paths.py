"""XDG-compliant local storage paths for Deskforge."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

APP_DIR_NAME = "deskforge"


@dataclass(frozen=True)
class DeskforgePaths:
    """Resolved local directories for configuration, data, and runtime state."""

    config_dir: Path
    data_dir: Path
    state_dir: Path

    @classmethod
    def resolve(cls) -> DeskforgePaths:
        """Resolve standard Linux XDG directories with safe home fallbacks."""
        home = Path.home()
        config_home = Path(os.environ.get("XDG_CONFIG_HOME") or (home / ".config"))
        data_home = Path(os.environ.get("XDG_DATA_HOME") or (home / ".local" / "share"))
        state_home = Path(os.environ.get("XDG_STATE_HOME") or (home / ".local" / "state"))

        return cls(
            config_dir=config_home / APP_DIR_NAME,
            data_dir=data_home / APP_DIR_NAME,
            state_dir=state_home / APP_DIR_NAME,
        )

    @property
    def config_file(self) -> Path:
        return self.config_dir / "config.json"

    @property
    def recent_files_db(self) -> Path:
        return self.data_dir / "recent_files.db"

    @property
    def recovery_dir(self) -> Path:
        return self.data_dir / "recovery"

    @property
    def logs_dir(self) -> Path:
        return self.state_dir / "logs"

    @property
    def documents_dir(self) -> Path:
        """Default user-facing folder under real Home for saving new Deskforge files."""
        snap_name = os.environ.get("SNAP_NAME", "")
        real_home = os.environ.get("SNAP_REAL_HOME") if snap_name.startswith("deskforge") else None
        base_home = Path(real_home) if real_home else Path.home()
        return base_home / "Deskforge"

    def default_save_directory(self, current_file: Path | None = None) -> Path:
        """Return existing file's folder, or ensure and return ~/Deskforge for new files."""
        if current_file is not None and current_file.parent.is_dir():
            return current_file.parent
        docs_dir = self.documents_dir
        docs_dir.mkdir(parents=True, exist_ok=True)
        return docs_dir

    def ensure_dirs(self) -> None:
        """Create required local Deskforge directories if they do not exist."""
        self.config_dir.mkdir(parents=True, exist_ok=True)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.recovery_dir.mkdir(parents=True, exist_ok=True)
        self.logs_dir.mkdir(parents=True, exist_ok=True)
