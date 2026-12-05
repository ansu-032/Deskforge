"""Local file and stderr logging setup for Deskforge applications."""

from __future__ import annotations

import logging
from logging.handlers import RotatingFileHandler

from deskforge_core.paths import DeskforgePaths


def configure_logging(app_id: str, level: int = logging.INFO) -> None:
    """Configure local rotating file logs for a Deskforge app."""
    paths = DeskforgePaths.resolve()
    paths.ensure_dirs()
    log_file = paths.logs_dir / f"{app_id}.log"

    root = logging.getLogger()
    if root.handlers:
        return

    formatter = logging.Formatter(
        fmt="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    file_handler = RotatingFileHandler(
        log_file,
        maxBytes=1_000_000,
        backupCount=3,
        encoding="utf-8",
    )
    file_handler.setFormatter(formatter)

    stream_handler = logging.StreamHandler()
    stream_handler.setFormatter(formatter)

    root.setLevel(level)
    root.addHandler(file_handler)
    root.addHandler(stream_handler)
