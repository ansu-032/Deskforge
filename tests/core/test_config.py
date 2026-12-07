from __future__ import annotations

from pathlib import Path

import pytest

from deskforge_core.config import AppConfig, ConfigStore, atomic_write_text
from deskforge_core.paths import DeskforgePaths


def _make_paths(tmp_path: Path) -> DeskforgePaths:
    return DeskforgePaths(
        config_dir=tmp_path / "config",
        data_dir=tmp_path / "data",
        state_dir=tmp_path / "state",
    )


def test_atomic_write_text_overwrites_cleanly(tmp_path: Path) -> None:
    target = tmp_path / "nested" / "file.txt"
    atomic_write_text(target, "first")
    assert target.read_text(encoding="utf-8") == "first"

    atomic_write_text(target, "second")
    assert target.read_text(encoding="utf-8") == "second"
    assert list(target.parent.iterdir()) == [target]


def test_config_store_roundtrip_and_corrupt_fallback(tmp_path: Path) -> None:
    store = ConfigStore(_make_paths(tmp_path))
    defaults = store.load()
    assert defaults == AppConfig()
    assert defaults.theme == "light"

    updated = store.set_theme("dark")
    assert updated.theme == "dark"
    assert store.load().theme == "dark"

    store.config_path.write_text("{not valid json", encoding="utf-8")
    assert store.load() == AppConfig()


def test_set_theme_rejects_invalid_value(tmp_path: Path) -> None:
    store = ConfigStore(_make_paths(tmp_path))
    with pytest.raises(ValueError):
        store.set_theme("neon")  # type: ignore[arg-type]


def test_privacy_notice_and_update_check_flags(tmp_path: Path) -> None:
    store = ConfigStore(_make_paths(tmp_path))
    cfg = store.load()
    assert cfg.privacy_notice_seen is False
    assert cfg.check_updates is True

    cfg = store.acknowledge_privacy_notice("writer")
    assert cfg.privacy_notice_seen is True
    assert "writer" in cfg.privacy_notice_seen_apps
    assert "sheets" not in cfg.privacy_notice_seen_apps

    cfg = store.acknowledge_privacy_notice("sheets")
    assert cfg.privacy_notice_seen_apps == ["writer", "sheets"]
    assert store.load().privacy_notice_seen_apps == ["writer", "sheets"]

    # Legacy single-flag migration should mark writer seen without skipping sheets
    migrated = AppConfig.from_dict({"privacy_notice_seen": True})
    assert migrated.privacy_notice_seen_apps == ["writer"]

    cfg = store.set_check_updates(False)
    assert cfg.check_updates is False
    assert store.load().check_updates is False
