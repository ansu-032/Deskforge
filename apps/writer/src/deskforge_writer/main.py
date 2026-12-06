"""Entry point for Deskforge Writer."""

from __future__ import annotations

import argparse
from pathlib import Path

from deskforge_core.logging_setup import configure_logging
from deskforge_core.window import run_window
from deskforge_writer.bridge import WriterBridge


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="deskforge-writer", description="Deskforge Writer")
    parser.add_argument("file", nargs="?", help="Optional path to a document file to open")
    parser.add_argument("--template", default=None, help="Optional starter template ID")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    configure_logging("writer")
    args = _parse_args(argv)
    initial_file = Path(args.file).expanduser().resolve() if args.file else None

    title_prefix = initial_file.name if initial_file else "Untitled.docx"
    bridge = WriterBridge(initial_file=initial_file, template=args.template)
    run_window(
        app_id="writer",
        title=f"{title_prefix} — Deskforge Writer",
        package_dir=Path(__file__).resolve().parent,
        bridge=bridge,
        width=1240,
        height=840,
        min_size=(880, 580),
    )


if __name__ == "__main__":
    main()
