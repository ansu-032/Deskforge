from __future__ import annotations

from unittest.mock import patch

from deskforge_core.registry import discover_apps, launch_app, resolve_app_for_file


def test_resolve_app_for_supported_extensions() -> None:
    assert resolve_app_for_file("report.docx").app_id == "writer"  # type: ignore[union-attr]
    assert resolve_app_for_file("notes.txt").app_id == "writer"  # type: ignore[union-attr]
    assert resolve_app_for_file("readme.MD").app_id == "writer"  # type: ignore[union-attr]
    assert resolve_app_for_file("budget.XLSX").app_id == "sheets"  # type: ignore[union-attr]
    assert resolve_app_for_file("data.csv").app_id == "sheets"  # type: ignore[union-attr]
    assert resolve_app_for_file("deck.pptx").app_id == "slides"  # type: ignore[union-attr]
    assert resolve_app_for_file("archive.zip") is None


def test_discover_apps_reports_all_known_modules() -> None:
    statuses = {app.app_id: app for app in discover_apps()}
    assert set(statuses) == {"writer", "sheets", "slides"}
    assert statuses["writer"].installed is True
    assert statuses["writer"].ready is True
    assert statuses["sheets"].installed is True
    assert statuses["sheets"].ready is True
    assert statuses["slides"].installed is True
    assert statuses["slides"].ready is True


def test_launch_app_forwards_template_flag() -> None:
    with patch("deskforge_core.registry.subprocess.Popen") as mock_popen:
        launch_app("writer", template="resume")
        mock_popen.assert_called_once()
        cmd = mock_popen.call_args.args[0]
        assert "--template" in cmd
        assert "resume" in cmd
