"""Entry point for Deskforge Slides."""

from __future__ import annotations

import argparse
from pathlib import Path

from deskforge_core.logging_setup import configure_logging
from deskforge_core.window import run_window
from deskforge_slides.bridge import SlidesBridge


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="deskforge-slides", description="Deskforge Slides")
    parser.add_argument("file", nargs="?", help="Optional path to a .pptx file to open")
    parser.add_argument("--template", default=None, help="Optional starter template ID")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    configure_logging("slides")
    args = _parse_args(argv)
    initial_file = Path(args.file).expanduser().resolve() if args.file else None

    title_prefix = initial_file.name if initial_file else "Untitled.pptx"
    bridge = SlidesBridge(initial_file=initial_file, template=args.template)
    run_window(
        app_id="slides",
        title=f"{title_prefix} — Deskforge Slides",
        package_dir=Path(__file__).resolve().parent,
        bridge=bridge,
        width=1280,
        height=840,
        min_size=(900, 580),
    )


if __name__ == "__main__":
    main()
