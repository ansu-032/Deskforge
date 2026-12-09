"""Headless PDF export via WebKit2GTK PrintOperation (no printer dialog)."""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Any


from deskforge_core.window import resolve_gtk_webkit_view


def export_webview_to_pdf(
    window: Any,
    target_path: Path,
    page_setup: dict[str, Any] | None = None,
) -> Path:
    """Render the active Writer WebKit2WebView directly to a local PDF file."""
    webkit_view = resolve_gtk_webkit_view(window)
    if webkit_view is None:
        raise RuntimeError("PDF export is only supported inside the desktop GTK WebKit window.")

    import gi

    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", "4.1")
    from gi.repository import GLib, Gtk, WebKit2

    target = target_path.expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)

    setup = page_setup if isinstance(page_setup, dict) else {}
    paper_map = {
        "A4": Gtk.PAPER_NAME_A4,
        "Letter": Gtk.PAPER_NAME_LETTER,
        "Legal": Gtk.PAPER_NAME_LEGAL,
    }
    paper_name = paper_map.get(str(setup.get("paperSize") or "A4"), Gtk.PAPER_NAME_A4)
    gtk_paper = Gtk.PaperSize.new(paper_name)

    gtk_page_setup = Gtk.PageSetup.new()
    gtk_page_setup.set_paper_size(gtk_paper)
    if setup.get("orientation") == "landscape":
        gtk_page_setup.set_orientation(Gtk.PageOrientation.LANDSCAPE)
    else:
        gtk_page_setup.set_orientation(Gtk.PageOrientation.PORTRAIT)

    def _margin_in(key: str, default: float) -> float:
        raw = setup.get(key)
        if isinstance(raw, (int, float)) and not isinstance(raw, bool):
            return min(2.5, max(0.25, float(raw)))
        return default

    gtk_page_setup.set_top_margin(_margin_in("marginTopIn", 0.75), Gtk.Unit.INCH)
    gtk_page_setup.set_bottom_margin(_margin_in("marginBottomIn", 0.75), Gtk.Unit.INCH)
    gtk_page_setup.set_left_margin(_margin_in("marginLeftIn", 0.79), Gtk.Unit.INCH)
    gtk_page_setup.set_right_margin(_margin_in("marginRightIn", 0.79), Gtk.Unit.INCH)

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
        raise RuntimeError("PDF file was not created.")
    return target
