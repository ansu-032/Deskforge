from __future__ import annotations

from deskforge_core.registry import discover_apps, resolve_app_for_file


def test_resolve_app_for_supported_extensions() -> None:
    assert resolve_app_for_file("report.docx").app_id == "writer"  # type: ignore[union-attr]
    assert resolve_app_for_file("budget.XLSX").app_id == "sheets"  # type: ignore[union-attr]
    assert resolve_app_for_file("data.csv").app_id == "sheets"  # type: ignore[union-attr]
    assert resolve_app_for_file("deck.pptx").app_id == "slides"  # type: ignore[union-attr]
    assert resolve_app_for_file("archive.zip") is None


def test_discover_apps_reports_all_known_modules() -> None:
    statuses = {app.app_id: app for app in discover_apps()}
    assert set(statuses) == {"writer", "sheets", "slides"}
    assert statuses["writer"].installed is True
    assert statuses["writer"].ready is True
    assert statuses["sheets"].installed is False
    assert statuses["slides"].installed is False
