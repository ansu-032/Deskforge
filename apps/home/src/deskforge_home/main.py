"""Entry point for Deskforge Home."""

from __future__ import annotations

from pathlib import Path

from deskforge_core.logging_setup import configure_logging
from deskforge_core.window import run_window
from deskforge_home.bridge import HomeBridge


def main() -> None:
    configure_logging("home")
    bridge = HomeBridge()
    run_window(
        app_id="home",
        title="Deskforge",
        package_dir=Path(__file__).resolve().parent,
        bridge=bridge,
        width=1080,
        height=720,
        min_size=(820, 540),
    )


if __name__ == "__main__":
    main()
