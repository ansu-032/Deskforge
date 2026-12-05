from __future__ import annotations

from pathlib import Path

from deskforge_core.paths import DeskforgePaths


def test_resolve_respects_xdg_env(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path / "cfg"))
    monkeypatch.setenv("XDG_DATA_HOME", str(tmp_path / "data"))
    monkeypatch.setenv("XDG_STATE_HOME", str(tmp_path / "state"))

    paths = DeskforgePaths.resolve()
    assert paths.config_dir == tmp_path / "cfg" / "deskforge"
    assert paths.data_dir == tmp_path / "data" / "deskforge"
    assert paths.state_dir == tmp_path / "state" / "deskforge"

    paths.ensure_dirs()
    assert paths.config_dir.is_dir()
    assert paths.recovery_dir.is_dir()
    assert paths.logs_dir.is_dir()
