"""Desktop bridge for Deskforge Home."""

from __future__ import annotations

from collections.abc import Callable
from importlib import import_module

from deskforge_core.window import CoreBridge


class HomeBridge(CoreBridge):
    """Bridge methods specific to the Deskforge Home launcher."""

    def __init__(self) -> None:
        super().__init__(app_id="home")

    def list_templates(self) -> list[dict[str, str]]:
        """Return offline starter templates launchable from Deskforge Home."""
        providers: tuple[tuple[str, str], ...] = (
            ("writer", "deskforge_writer.templates"),
            ("sheets", "deskforge_sheets.templates"),
            ("slides", "deskforge_slides.templates"),
        )
        templates: list[dict[str, str]] = []
        for app_id, module_path in providers:
            try:
                mod = import_module(module_path)
                getter: Callable[[], list[dict[str, str]]] | None = getattr(mod, "list_templates", None)
                if not callable(getter):
                    continue
                for item in getter():
                    tpl_id = str(item.get("id") or "")
                    if app_id != "writer" and tpl_id == "blank":
                        continue
                    templates.append({
                        "id": tpl_id,
                        "app_id": app_id,
                        "name": str(item.get("name") or tpl_id),
                        "description": str(item.get("description") or ""),
                    })
            except ImportError:
                continue
        return templates
