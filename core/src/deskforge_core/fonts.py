"""System font discovery utilities for Deskforge applications."""

from __future__ import annotations

import shutil
import subprocess

_FALLBACK_FONTS: tuple[str, ...] = (
    "Arial",
    "Calibri",
    "DejaVu Sans",
    "DejaVu Serif",
    "Georgia",
    "Liberation Mono",
    "Liberation Sans",
    "Liberation Serif",
    "Noto Sans",
    "Noto Serif",
    "Times New Roman",
    "Ubuntu",
    "Ubuntu Mono",
    "Verdana",
)


def parse_fc_list_output(raw_output: str) -> list[str]:
    """Parse raw `fc-list : family` lines into sorted unique primary font names."""
    seen_lower: dict[str, str] = {}
    for line in raw_output.splitlines():
        primary = line.split(",", 1)[0].strip()
        if not primary:
            continue
        key = primary.casefold()
        if key not in seen_lower:
            seen_lower[key] = primary
    return sorted(seen_lower.values(), key=str.casefold)


def list_system_fonts() -> list[str]:
    """Return sorted font family names installed on this system."""
    fc_list = shutil.which("fc-list")
    if not fc_list:
        return list(_FALLBACK_FONTS)

    try:
        result = subprocess.run(
            [fc_list, ":", "family"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return list(_FALLBACK_FONTS)

    if result.returncode != 0:
        return list(_FALLBACK_FONTS)

    parsed = parse_fc_list_output(result.stdout)
    return parsed if parsed else list(_FALLBACK_FONTS)
