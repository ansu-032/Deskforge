"""Shared core services for the Deskforge offline desktop suite."""

from deskforge_core.config import AppConfig, ConfigStore, atomic_write_text
from deskforge_core.paths import DeskforgePaths
from deskforge_core.recent_files import RecentFile, RecentFilesStore
from deskforge_core.registry import AppManifest, AppStatus, discover_apps, launch_app

__all__ = [
    "AppConfig",
    "AppManifest",
    "AppStatus",
    "ConfigStore",
    "DeskforgePaths",
    "RecentFile",
    "RecentFilesStore",
    "atomic_write_text",
    "discover_apps",
    "launch_app",
]
