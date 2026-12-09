"""Shared pywebview window hosting and JS-to-Python desktop bridge."""

from __future__ import annotations

import logging
import os
import platform
import webbrowser
from pathlib import Path
from typing import Any

from deskforge_core.config import ConfigStore, ThemeMode
from deskforge_core.fonts import list_system_fonts
from deskforge_core.paths import DeskforgePaths
from deskforge_core.recent_files import RecentFilesStore
from deskforge_core.registry import discover_apps, launch_app, resolve_app_for_file
from deskforge_core.updater import CURRENT_VERSION, GITHUB_RELEASES_PAGE, check_for_updates

logger = logging.getLogger(__name__)


def _normalize_dialog_result(selection: Any) -> str | None:
    """Normalize pywebview file dialog return values across platforms."""
    if not selection:
        return None
    if isinstance(selection, (list, tuple)):
        return str(selection[0]) if selection else None
    return str(selection)


class CoreBridge:
    """Common desktop API exposed to every Deskforge frontend window."""

    def __init__(self, app_id: str) -> None:
        self._app_id = app_id
        self._paths = DeskforgePaths.resolve()
        self._paths.ensure_dirs()
        self._config_store = ConfigStore(self._paths)
        self._recent_store = RecentFilesStore(self._paths.recent_files_db)
        self._window: Any = None

    def attach_window(self, window: Any) -> None:
        """Bind the active pywebview window once created."""
        self._window = window

    def cleanup(self) -> None:
        """Release any open stores or background resources when the window closes."""
        return None

    def set_window_title(self, title: str) -> bool:
        """Update the native window title if attached."""
        if self._window is None:
            return False
        self._window.set_title(title)
        return True

    def get_app_info(self) -> dict[str, object]:
        return {
            "app_id": self._app_id,
            "platform": platform.system(),
            "offline_only": True,
        }

    def get_config(self) -> dict[str, object]:
        cfg = self._config_store.load()
        data = cfg.to_dict()
        data["privacy_notice_seen"] = self._app_id in cfg.privacy_notice_seen_apps
        return data

    def set_theme(self, theme: ThemeMode) -> dict[str, object]:
        return self._config_store.set_theme(theme).to_dict()

    def acknowledge_privacy_notice(self) -> dict[str, object]:
        self._config_store.acknowledge_privacy_notice(self._app_id)
        return self.get_config()

    def set_check_updates(self, enabled: bool) -> dict[str, object]:
        return self._config_store.set_check_updates(enabled).to_dict()

    def check_for_updates(self, force: bool = False) -> dict[str, object]:
        config = self._config_store.load()
        if not force and not config.check_updates:
            return {
                "ok": True,
                "status": "disabled",
                "update_available": False,
                "current_version": CURRENT_VERSION,
                "release_url": GITHUB_RELEASES_PAGE,
            }
        return check_for_updates()

    def open_external_url(self, url: str) -> bool:
        """Open an http/https/mailto URL in the system browser if explicitly clicked."""
        trimmed = url.strip()
        if not trimmed.startswith(("http://", "https://", "mailto:")):
            return False
        return webbrowser.open(trimmed)

    def list_apps(self) -> list[dict[str, object]]:
        return [status.to_dict() for status in discover_apps()]

    def list_fonts(self) -> list[str]:
        """Return all installed font family names available on this machine."""
        return list_system_fonts()

    def list_recent_files(self, app_id: str | None = None) -> list[dict[str, object]]:
        limit = self._config_store.load().recent_limit
        return [item.to_dict() for item in self._recent_store.list_recent(app_id=app_id, limit=limit)]

    def remove_recent_file(self, file_path: str) -> bool:
        self._recent_store.remove(file_path)
        return True

    def open_app(
        self,
        app_id: str,
        file_path: str | None = None,
        template: str | None = None,
    ) -> dict[str, object]:
        """Launch a Deskforge app in a new independent window."""
        launch_app(app_id, file_path=file_path, template=template)
        return {"ok": True, "app_id": app_id}

    def open_file_dialog(
        self,
        file_types: list[str] | None = None,
        directory: str | None = None,
    ) -> str | None:
        """Show native Ubuntu file chooser and return the selected path."""
        if self._window is None:
            return None
        import webview

        types_tuple = tuple(file_types) if file_types else ("All files (*.*)",)
        selection = self._window.create_file_dialog(
            webview.OPEN_DIALOG,
            directory=directory or "",
            allow_multiple=False,
            file_types=types_tuple,
        )
        return _normalize_dialog_result(selection)

    def save_file_dialog(
        self,
        default_filename: str = "Untitled",
        file_types: list[str] | None = None,
        directory: str | None = None,
    ) -> str | None:
        """Show native Ubuntu save file chooser and return the chosen path."""
        if self._window is None:
            return None
        import webview

        types_tuple = tuple(file_types) if file_types else ("All files (*.*)",)
        selection = self._window.create_file_dialog(
            webview.SAVE_DIALOG,
            directory=directory or "",
            save_filename=default_filename,
            file_types=types_tuple,
        )
        return _normalize_dialog_result(selection)

    def open_document_from_home(self) -> dict[str, object]:
        """Pick a local document and launch its matching Deskforge app window."""
        chosen = self.open_file_dialog(
            [
                "Office and Text Documents (*.docx;*.txt;*.md;*.xlsx;*.csv;*.pptx)",
                "Word and Text Documents (*.docx;*.txt;*.md)",
                "Spreadsheets (*.xlsx;*.csv)",
                "Presentations (*.pptx)",
            ]
        )
        if not chosen:
            return {"ok": False, "cancelled": True}

        manifest = resolve_app_for_file(chosen)
        if manifest is None:
            return {"ok": False, "error": f"Unsupported file type: {Path(chosen).suffix}"}

        launch_app(manifest.app_id, file_path=chosen)
        return {"ok": True, "app_id": manifest.app_id, "path": chosen}


def resolve_frontend_target(app_id: str, package_dir: Path) -> str:
    """Resolve Vite dev URL or built static index.html for a Deskforge app."""
    specific_env = f"DESKFORGE_{app_id.upper()}_DEV_URL"
    dev_url = os.environ.get(specific_env) or os.environ.get("DESKFORGE_DEV_URL")
    if dev_url:
        return dev_url

    packaged_dist = package_dir / "ui_dist" / "index.html"
    if packaged_dist.is_file():
        return packaged_dist.resolve().as_uri()

    for ancestor in package_dir.parents:
        repo_dist = ancestor / "frontend" / "packages" / app_id / "dist" / "index.html"
        if repo_dist.is_file():
            return repo_dist.resolve().as_uri()

    raise FileNotFoundError(
        f"Built frontend for '{app_id}' was not found. "
        f"Run 'npm run build' inside frontend/ or set {specific_env}."
    )


def resolve_app_icon_path(app_id: str, package_dir: Path) -> Path | None:
    """Locate the Deskforge composite SVG icon for this app ID."""
    candidates: list[Path] = []
    snap_root = os.environ.get("SNAP")
    if snap_root:
        snap_path = Path(snap_root)
        candidates.append(snap_path / "meta" / "gui" / f"deskforge-{app_id}.svg")
        candidates.append(snap_path / "meta" / "gui" / "deskforge.svg")
        candidates.append(
            snap_path / "usr" / "share" / "icons" / "hicolor" / "scalable" / "apps" / f"deskforge-{app_id}.svg"
        )
        candidates.append(
            snap_path / "usr" / "share" / "icons" / "hicolor" / "scalable" / "apps" / "deskforge.svg"
        )
    for ancestor in package_dir.parents:
        icons_dir = ancestor / "packaging" / "linux" / "icons"
        candidates.append(icons_dir / f"deskforge-{app_id}.svg")
        candidates.append(icons_dir / "deskforge.svg")
    installed_icons = Path.home() / ".local" / "share" / "icons" / "hicolor" / "scalable" / "apps"
    candidates.append(installed_icons / f"deskforge-{app_id}.svg")
    candidates.append(installed_icons / "deskforge.svg")

    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


def resolve_gtk_window(window: Any) -> Any:
    """Return the underlying Gtk.Window for a pywebview Window (where window.native is Gtk.ApplicationWindow)."""
    if window is None:
        return None
    native_obj = getattr(window, "native", None)
    if native_obj is None:
        return None
    try:
        import gi

        gi.require_version("Gtk", "3.0")
        from gi.repository import Gtk

        if isinstance(native_obj, Gtk.Window):
            return native_obj
        nested = getattr(native_obj, "window", None)
        if isinstance(nested, Gtk.Window):
            return nested
    except Exception:
        logger.debug("Could not inspect GTK window object", exc_info=True)
    return getattr(native_obj, "window", None) or native_obj


def resolve_gtk_webkit_view(window: Any) -> Any:
    """Locate the WebKit2.WebView inside a pywebview GTK window."""
    if window is None:
        return None
    native_obj = getattr(window, "native", None)
    if native_obj is not None:
        direct = getattr(native_obj, "webview", None)
        if direct is not None:
            return direct

    uid = getattr(window, "uid", None)
    if uid is not None:
        try:
            from webview.platforms.gtk import BrowserView

            bv = BrowserView.instances.get(uid)
            if bv is not None and getattr(bv, "webview", None) is not None:
                return bv.webview
        except Exception:
            logger.debug("Could not inspect pywebview BrowserView registry", exc_info=True)

    gtk_win = resolve_gtk_window(window)
    if gtk_win is not None and hasattr(gtk_win, "get_children"):
        try:
            import gi

            gi.require_version("WebKit2", "4.1")
            from gi.repository import WebKit2

            stack = list(gtk_win.get_children())
            while stack:
                widget = stack.pop()
                if isinstance(widget, WebKit2.WebView):
                    return widget
                if hasattr(widget, "get_children"):
                    stack.extend(widget.get_children())
        except Exception:
            logger.debug("Could not search GTK widget tree for WebKit2.WebView", exc_info=True)
    return None


def confirm_discard_unsaved_changes(window: Any, entity_label: str = "document") -> bool:
    """Prompt the user before closing a dirty window without deadlocking the GTK main loop.

    Returns True when the window should close and discard changes, False to keep editing.
    """
    if window is None:
        return True

    title = "Unsaved changes"
    message = (
        f"This {entity_label} has unsaved changes. "
        "Close anyway and discard your edits?"
    )

    try:
        import gi

        gi.require_version("Gtk", "3.0")
        from gi.repository import GLib, Gtk

        parent_win = resolve_gtk_window(window)
        if GLib.main_depth() > 0 and (isinstance(parent_win, Gtk.Window) or getattr(window, "native", None) is not None):
            dialog = Gtk.MessageDialog(
                transient_for=parent_win if isinstance(parent_win, Gtk.Window) else None,
                modal=True,
                destroy_with_parent=isinstance(parent_win, Gtk.Window),
                message_type=Gtk.MessageType.WARNING,
                buttons=Gtk.ButtonsType.NONE,
                text=title,
            )
            dialog.format_secondary_text(
                f"Your {entity_label} has unsaved edits.\n\n"
                "Choose 'Keep Editing' to return and save (Ctrl+S), "
                "or 'Discard & Close' to exit without saving."
            )
            dialog.add_button("Keep Editing", Gtk.ResponseType.CANCEL)
            discard_btn = dialog.add_button("Discard & Close", Gtk.ResponseType.OK)
            discard_btn.get_style_context().add_class("destructive-action")
            dialog.set_default_response(Gtk.ResponseType.CANCEL)
            response = dialog.run()
            dialog.destroy()
            return response == Gtk.ResponseType.OK
    except Exception:
        logger.debug("GTK confirmation dialog unavailable; falling back to pywebview", exc_info=True)

    return bool(window.create_confirmation_dialog(title, message))


def _configure_gtk_webview(window: Any, app_id: str = "writer", icon_path: Path | None = None) -> None:
    """Configure WebKitGTK spellchecking and GTK window icon/app-id on every window."""
    try:
        import gi

        gi.require_version("Gtk", "3.0")
        gi.require_version("GdkPixbuf", "2.0")
        from gi.repository import GdkPixbuf, GLib, Gtk

        GLib.set_prgname(f"deskforge-{app_id}")
        if icon_path is not None and icon_path.is_file():
            pixbuf = GdkPixbuf.Pixbuf.new_from_file_at_scale(str(icon_path), 128, 128, True)
            Gtk.Window.set_default_icon(pixbuf)
            gtk_win = resolve_gtk_window(window)
            if gtk_win is not None and hasattr(gtk_win, "set_icon"):
                gtk_win.set_icon(pixbuf)
    except Exception:
        logger.debug("Could not apply GTK window icon", exc_info=True)

    try:
        webkit_view = resolve_gtk_webkit_view(window)
        if webkit_view is None:
            return
        ctx = webkit_view.get_context()
        ctx.set_spell_checking_enabled(True)
        ctx.set_spell_checking_languages(["en_US", "en"])
    except Exception:
        logger.debug("Could not configure WebKitGTK spellchecking", exc_info=True)


def run_window(
    *,
    app_id: str,
    title: str,
    package_dir: Path,
    bridge: CoreBridge,
    width: int = 1200,
    height: int = 800,
    min_size: tuple[int, int] = (860, 560),
) -> None:
    """Create and start a pywebview desktop window for a Deskforge app."""
    import webview

    icon_path = resolve_app_icon_path(app_id, package_dir)
    try:
        import gi

        gi.require_version("Gtk", "3.0")
        gi.require_version("GdkPixbuf", "2.0")
        from gi.repository import GdkPixbuf, GLib, Gtk

        GLib.set_prgname(f"deskforge-{app_id}")
        if icon_path is not None and icon_path.is_file():
            pixbuf = GdkPixbuf.Pixbuf.new_from_file_at_scale(str(icon_path), 128, 128, True)
            Gtk.Window.set_default_icon(pixbuf)
    except Exception:
        logger.debug("Could not preconfigure GLib prgname / default GTK icon", exc_info=True)

    target_url = resolve_frontend_target(app_id, package_dir)
    logger.info("Starting %s window (%s)", app_id, target_url)

    window = webview.create_window(
        title=title,
        url=target_url,
        js_api=bridge,
        width=width,
        height=height,
        min_size=min_size,
        text_select=True,
    )
    bridge.attach_window(window)
    if hasattr(window, "events") and hasattr(window.events, "closed"):
        window.events.closed += bridge.cleanup
    debug = os.environ.get("DESKFORGE_DEBUG") == "1"
    try:
        webview.start(func=_configure_gtk_webview, args=(window, app_id, icon_path), debug=debug)
    finally:
        cleanup_after_window_exit(bridge)


def cleanup_after_window_exit(
    bridge: CoreBridge,
    *,
    force_exit_grace_s: float = 0.25,
    shutdown_logging: bool = True,
) -> bool:
    """Release bridge/HTTP state after all windows close and ensure no stray threads hang exit.

    Returns True if stray non-daemon threads remained after the grace period.
    """
    import threading

    try:
        bridge.cleanup()
    except Exception:
        logger.debug("Bridge cleanup failed during shutdown", exc_info=True)
    bridge.attach_window(None)

    try:
        import webview.http as wv_http

        srv = getattr(wv_http, "global_server", None)
        if srv is not None and hasattr(srv, "running"):
            srv.running = False
    except Exception:
        pass

    if shutdown_logging:
        logging.shutdown()

    main_t = threading.main_thread()
    stray = [t for t in threading.enumerate() if t is not main_t and not t.daemon and t.is_alive()]
    if stray and force_exit_grace_s > 0:
        for t in stray:
            t.join(timeout=force_exit_grace_s)
        stray = [t for t in threading.enumerate() if t is not main_t and not t.daemon and t.is_alive()]

    if stray:
        os._exit(0)
        return True
    return False
