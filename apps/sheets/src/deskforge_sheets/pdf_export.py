"""Headless PDF export via WebKit2GTK PrintOperation for Deskforge Sheets."""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Any


from deskforge_core.window import resolve_gtk_webkit_view


def export_webview_to_pdf(
    window: Any,
    target_path: Path,
    *,
    landscape: bool = True,
) -> Path:
    """Render the active Sheets WebKit2WebView directly to a local PDF file."""
    webkit_view = resolve_gtk_webkit_view(window)
    if webkit_view is None:
        raise RuntimeError("PDF export is only supported inside the desktop GTK WebKit window.")

    import gi

    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", "4.1")
    from gi.repository import GLib, Gtk, WebKit2

    target = target_path.expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)

    gtk_paper = Gtk.PaperSize.new(Gtk.PAPER_NAME_A4)
    gtk_page_setup = Gtk.PageSetup.new()
    gtk_page_setup.set_paper_size(gtk_paper)
    gtk_page_setup.set_orientation(
        Gtk.PageOrientation.LANDSCAPE if landscape else Gtk.PageOrientation.PORTRAIT
    )
    gtk_page_setup.set_top_margin(0.45, Gtk.Unit.INCH)
    gtk_page_setup.set_bottom_margin(0.45, Gtk.Unit.INCH)
    gtk_page_setup.set_left_margin(0.45, Gtk.Unit.INCH)
    gtk_page_setup.set_right_margin(0.45, Gtk.Unit.INCH)

    settings = Gtk.PrintSettings.new()
    settings.set(Gtk.PRINT_SETTINGS_OUTPUT_FILE_FORMAT, "pdf")
    settings.set(Gtk.PRINT_SETTINGS_OUTPUT_URI, target.as_uri())
    settings.set_print_pages(Gtk.PrintPages.ALL)

    done_event = threading.Event()
    errors: list[str] = []

    def _start_export() -> bool:
        try:
            op = WebKit2.PrintOperation.new(webkit_view)
            op.set_print_settings(settings)
            op.set_page_setup(gtk_page_setup)

            def _on_finished(_op: Any) -> None:
                done_event.set()

            def _on_failed(_op: Any, err: Any) -> None:
                errors.append(str(err))
                done_event.set()

            op.connect("finished", _on_finished)
            op.connect("failed", _on_failed)
            op.print_()
        except Exception as exc:
            errors.append(str(exc))
            done_event.set()
        return False

    GLib.idle_add(_start_export)
    if not done_event.wait(timeout=30.0):
        raise TimeoutError("Timed out while exporting PDF.")
    if errors:
        raise RuntimeError(f"PDF export failed: {errors[0]}")
    if not target.is_file():
        raise RuntimeError("PDF export finished without producing a file.")
    return target
