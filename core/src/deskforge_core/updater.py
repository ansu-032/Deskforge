"""Lightweight offline-safe update notification check against GitHub Releases."""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from typing import Any

CURRENT_VERSION = "1.0.1"
GITHUB_RELEASES_API = "https://api.github.com/repos/ansu-032/Deskforge/releases/latest"
GITHUB_RELEASES_PAGE = "https://github.com/ansu-032/Deskforge/releases"


def parse_semver(raw: str) -> tuple[int, ...]:
    """Extract numeric version segments for clean version comparison."""
    cleaned = raw.strip().lstrip("vV")
    nums = [int(part) for part in re.findall(r"\d+", cleaned.split("-")[0])]
    return tuple(nums) if nums else (0,)


def is_newer_version(latest: str, current: str = CURRENT_VERSION) -> bool:
    """Return True when `latest` represents a strictly higher semver than `current`."""
    latest_parts = parse_semver(latest)
    curr_parts = parse_semver(current)
    max_len = max(len(latest_parts), len(curr_parts))
    padded_latest = latest_parts + (0,) * (max_len - len(latest_parts))
    padded_curr = curr_parts + (0,) * (max_len - len(curr_parts))
    return padded_latest > padded_curr


def check_for_updates(
    api_url: str = GITHUB_RELEASES_API,
    *,
    current_version: str = CURRENT_VERSION,
    timeout: float = 3.5,
) -> dict[str, Any]:
    """Query public GitHub Release metadata without sending any user or file data."""
    req = urllib.request.Request(
        api_url,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": f"Deskforge/{current_version}",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return {
                "ok": True,
                "status": "up_to_date",
                "update_available": False,
                "current_version": current_version,
                "latest_version": current_version,
                "release_url": GITHUB_RELEASES_PAGE,
            }
        return {
            "ok": False,
            "status": "offline",
            "update_available": False,
            "current_version": current_version,
            "release_url": GITHUB_RELEASES_PAGE,
            "error": f"HTTP {exc.code}",
        }
    except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        return {
            "ok": False,
            "status": "offline",
            "update_available": False,
            "current_version": current_version,
            "release_url": GITHUB_RELEASES_PAGE,
            "error": str(exc),
        }

    if not isinstance(payload, dict):
        return {
            "ok": False,
            "status": "offline",
            "update_available": False,
            "current_version": current_version,
            "release_url": GITHUB_RELEASES_PAGE,
        }

    tag = str(payload.get("tag_name") or "").strip()
    release_url = str(payload.get("html_url") or GITHUB_RELEASES_PAGE)
    release_name = str(payload.get("name") or tag or "New Release").strip()
    raw_body = str(payload.get("body") or "").strip()
    summary = raw_body[:360] + ("..." if len(raw_body) > 360 else "")

    newer = bool(tag) and is_newer_version(tag, current_version)
    return {
        "ok": True,
        "status": "update_available" if newer else "up_to_date",
        "update_available": newer,
        "current_version": current_version,
        "latest_version": tag.lstrip("vV") if tag else current_version,
        "release_name": release_name,
        "release_notes": summary,
        "release_url": release_url,
    }
