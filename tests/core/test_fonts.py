from __future__ import annotations

from deskforge_core.fonts import list_system_fonts, parse_fc_list_output


def test_parse_fc_list_output_deduplicates_and_sorts() -> None:
    raw = "\n".join(
        [
            "Ubuntu Sans,Ubuntu Sans Thin",
            "DejaVu Sans",
            "ubuntu sans",
            "Liberation Serif,Liberation Serif Bold",
            "   ",
            "Arial",
        ]
    )
    assert parse_fc_list_output(raw) == [
        "Arial",
        "DejaVu Sans",
        "Liberation Serif",
        "Ubuntu Sans",
    ]


def test_list_system_fonts_falls_back_when_fc_list_missing(monkeypatch) -> None:
    monkeypatch.setattr("deskforge_core.fonts.shutil.which", lambda _name: None)
    fonts = list_system_fonts()
    assert "Liberation Sans" in fonts
    assert "Times New Roman" in fonts
