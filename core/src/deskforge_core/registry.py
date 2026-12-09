"""Modular app discovery and separate-window process launching for Deskforge."""

from __future__ import annotations

import importlib
import importlib.util
import subprocess
import sys
from dataclasses import asdict, dataclass
from pathlib import Path


@dataclass(frozen=True)
class AppManifest:
    """Static metadata describing a Deskforge application module."""

    app_id: str
    name: str
    description: str
    extensions: tuple[str, ...]
    package_name: str
    entry_module: str


@dataclass(frozen=True)
class AppStatus:
    """Runtime availability of a Deskforge application on this system."""

    app_id: str
    name: str
    description: str
    extensions: tuple[str, ...]
    installed: bool
    ready: bool

    def to_dict(self) -> dict[str, object]:
        data = asdict(self)
        data["extensions"] = list(self.extensions)
        return data


KNOWN_APPS: tuple[AppManifest, ...] = (
    AppManifest(
        app_id="writer",
        name="Deskforge Writer",
        description="Word documents, letters, resumes, and reports (.docx, .txt, .md, PDF)",
        extensions=(".docx", ".txt", ".md"),
        package_name="deskforge_writer",
        entry_module="deskforge_writer.main",
    ),
    AppManifest(
        app_id="sheets",
        name="Deskforge Sheets",
        description="Excel & CSV spreadsheets with formulas, filters, and charts (.xlsx, .csv, PDF)",
        extensions=(".xlsx", ".csv"),
        package_name="deskforge_sheets",
        entry_module="deskforge_sheets.main",
    ),
    AppManifest(
        app_id="slides",
        name="Deskforge Slides",
        description="PowerPoint presentations, themes, and presenter mode (.pptx, PDF)",
        extensions=(".pptx",),
        package_name="deskforge_slides",
        entry_module="deskforge_slides.main",
    ),
)

_MANIFEST_BY_ID: dict[str, AppManifest] = {app.app_id: app for app in KNOWN_APPS}


def _is_module_available(module_name: str) -> bool:
    try:
        return importlib.util.find_spec(module_name) is not None
    except (ImportError, ValueError):
        return False


def _read_ready_flag(manifest: AppManifest) -> bool:
    if not _is_module_available(manifest.package_name):
        return False
    try:
        mod = importlib.import_module(f"{manifest.package_name}.manifest")
        return bool(getattr(mod, "IS_READY", False))
    except ImportError:
        return False


def discover_apps() -> list[AppStatus]:
    """Inspect which Deskforge apps are installed and ready on this machine."""
    statuses: list[AppStatus] = []
    for manifest in KNOWN_APPS:
        installed = _is_module_available(manifest.entry_module)
        ready = installed and _read_ready_flag(manifest)
        statuses.append(
            AppStatus(
                app_id=manifest.app_id,
                name=manifest.name,
                description=manifest.description,
                extensions=manifest.extensions,
                installed=installed,
                ready=ready,
            )
        )
    return statuses


def resolve_app_for_file(file_path: Path | str) -> AppManifest | None:
    """Return the Deskforge app manifest matching a file extension, if any."""
    suffix = Path(file_path).suffix.lower()
    for manifest in KNOWN_APPS:
        if suffix in manifest.extensions:
            return manifest
    return None


def launch_app(
    app_id: str,
    file_path: Path | str | None = None,
    template: str | None = None,
) -> subprocess.Popen[bytes]:
    """Spawn a Deskforge app in its own separate desktop window/process."""
    manifest = _MANIFEST_BY_ID.get(app_id)
    if manifest is None:
        raise ValueError(f"Unknown Deskforge app: {app_id!r}")
    if not _is_module_available(manifest.entry_module):
        raise RuntimeError(f"{manifest.name} is not installed on this system.")

    cmd = [sys.executable, "-m", manifest.entry_module]
    if file_path is not None:
        cmd.append(str(Path(file_path).expanduser().resolve()))
    elif template:
        cmd.extend(["--template", template])

    return subprocess.Popen(cmd, start_new_session=True)
