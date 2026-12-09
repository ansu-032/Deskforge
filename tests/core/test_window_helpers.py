from __future__ import annotations

from types import SimpleNamespace

import pytest

from deskforge_core.window import (
    confirm_discard_unsaved_changes,
    resolve_gtk_webkit_view,
    resolve_gtk_window,
)


def test_resolve_gtk_window_direct_and_nested() -> None:
    gi = pytest.importorskip("gi")
    gi.require_version("Gtk", "3.0")
    from gi.repository import Gtk

    real_win = Gtk.Window()
    try:
        assert resolve_gtk_window(SimpleNamespace(native=real_win)) is real_win
        assert resolve_gtk_window(SimpleNamespace(native=SimpleNamespace(window=real_win))) is real_win
        assert resolve_gtk_window(None) is None
    finally:
        real_win.destroy()


def test_resolve_gtk_webkit_view_checks_browser_view_registry(monkeypatch: pytest.MonkeyPatch) -> None:
    import webview.platforms.gtk as gtk_platform

    fake_webview = object()
    fake_view = SimpleNamespace(webview=fake_webview)
    monkeypatch.setitem(gtk_platform.BrowserView.instances, "test-uid-1", fake_view)

    win = SimpleNamespace(uid="test-uid-1", native=object())
    assert resolve_gtk_webkit_view(win) is fake_webview


def test_confirm_discard_unsaved_changes_avoids_pywebview_deadlock_on_gtk_main_thread(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    gi = pytest.importorskip("gi")
    gi.require_version("Gtk", "3.0")
    from gi.repository import GLib, Gtk

    real_win = Gtk.Window()
    created_responses: list[Gtk.ResponseType] = [Gtk.ResponseType.CANCEL, Gtk.ResponseType.OK]

    class _FakeMessageDialog:
        def __init__(self, **_kwargs) -> None:
            self.destroyed = False

        def format_secondary_text(self, _txt: str) -> None:
            pass

        def add_button(self, _label: str, _resp: Gtk.ResponseType):
            class _Btn:
                def get_style_context(self):
                    return SimpleNamespace(add_class=lambda _c: None)

            return _Btn()

        def set_default_response(self, _resp: Gtk.ResponseType) -> None:
            pass

        def run(self) -> Gtk.ResponseType:
            return created_responses.pop(0)

        def destroy(self) -> None:
            self.destroyed = True

    monkeypatch.setattr(GLib, "main_depth", staticmethod(lambda: 1))
    monkeypatch.setattr(Gtk, "MessageDialog", _FakeMessageDialog)

    class _DeadlockIfCalledWindow:
        native = real_win

        def create_confirmation_dialog(self, _title: str, _msg: str) -> bool:
            raise AssertionError("create_confirmation_dialog must not run on GTK main loop")

    try:
        assert confirm_discard_unsaved_changes(_DeadlockIfCalledWindow(), "document") is False
        assert confirm_discard_unsaved_changes(_DeadlockIfCalledWindow(), "document") is True
    finally:
        real_win.destroy()


def test_all_dialog_file_filters_match_pywebview_syntax() -> None:
    from webview.util import parse_file_type

    filters = [
        "Office and Text Documents (*.docx;*.txt;*.md;*.xlsx;*.csv;*.pptx)",
        "Word and Text Documents (*.docx;*.txt;*.md)",
        "Spreadsheets (*.xlsx;*.csv)",
        "Presentations (*.pptx)",
        "Documents (*.docx;*.txt;*.md)",
        "Word Documents (*.docx)",
        "Text and Markdown (*.txt;*.md)",
        "Excel Workbook (*.xlsx)",
        "Excel Workbooks (*.xlsx)",
        "CSV Files (*.csv)",
        "PDF Documents (*.pdf)",
        "Image files (*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp)",
    ]
    for pattern in filters:
        desc, exts = parse_file_type(pattern)
        assert desc
        assert exts


def test_cleanup_after_window_exit_clears_bridge_and_window() -> None:
    from deskforge_core.window import CoreBridge, cleanup_after_window_exit

    cleaned: list[bool] = []

    class _DummyBridge(CoreBridge):
        def __init__(self) -> None:
            self._window = object()

        def cleanup(self) -> None:
            cleaned.append(True)

    b = _DummyBridge()
    stray = cleanup_after_window_exit(b, force_exit_grace_s=0.0, shutdown_logging=False)
    assert cleaned == [True]
    assert b._window is None
    assert stray is False
