"""Desktop bridge for Deskforge Home."""

from __future__ import annotations

from deskforge_core.window import CoreBridge


class HomeBridge(CoreBridge):
    """Bridge methods specific to the Deskforge Home launcher."""

    def __init__(self) -> None:
        super().__init__(app_id="home")
