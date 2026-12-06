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


def test_default_save_directory_uses_home_deskforge_or_existing_parent(
    monkeypatch, tmp_path: Path
) -> None:
    fake_home = tmp_path / "home"
    fake_home.mkdir()
    monkeypatch.setenv("HOME", str(fake_home))

    paths = DeskforgePaths.resolve()
    default_dir = paths.default_save_directory(None)
    assert default_dir == fake_home / "Deskforge"
    assert default_dir.is_dir()

    existing_dir = tmp_path / "projects"
    existing_dir.mkdir()
    existing_file = existing_dir / "report.docx"
    existing_file.write_text("data", encoding="utf-8")

    assert paths.default_save_directory(existing_file) == existing_dir

    real_home = tmp_path / "real_home"
    real_home.mkdir()
    monkeypatch.setenv("SNAP_NAME", "deskforge-writer")
    monkeypatch.setenv("SNAP_REAL_HOME", str(real_home))
    assert paths.documents_dir == real_home / "Deskforge"
    assert paths.default_save_directory(None) == real_home / "Deskforge"
