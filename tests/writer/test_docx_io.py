from __future__ import annotations

from pathlib import Path

from deskforge_writer.docx_io import (
    default_header_footer,
    default_page_setup,
    empty_document,
    read_docx,
    write_docx,
)


def test_docx_roundtrip_headings_marks_alignment_and_lists(tmp_path: Path) -> None:
    target = tmp_path / "sample.docx"
    sample_doc = {
        "type": "doc",
        "content": [
            {
                "type": "heading",
                "attrs": {"level": 1, "textAlign": "center"},
                "content": [{"type": "text", "text": "Project Proposal"}],
            },
            {
                "type": "paragraph",
                "attrs": {"textAlign": "justify"},
                "content": [
                    {"type": "text", "text": "Normal "},
                    {"type": "text", "text": "Bold", "marks": [{"type": "bold"}]},
                    {"type": "text", "text": " "},
                    {"type": "text", "text": "Italic", "marks": [{"type": "italic"}]},
                    {"type": "text", "text": " "},
                    {"type": "text", "text": "Underlined", "marks": [{"type": "underline"}]},
                ],
            },
            {
                "type": "bulletList",
                "content": [
                    {
                        "type": "listItem",
                        "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "First bullet"}]}
                        ],
                    },
                    {
                        "type": "listItem",
                        "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Second bullet"}]}
                        ],
                    },
                ],
            },
            {
                "type": "orderedList",
                "content": [
                    {
                        "type": "listItem",
                        "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Step one"}]}
                        ],
                    },
                    {
                        "type": "listItem",
                        "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Step two"}]}
                        ],
                    },
                ],
            },
        ],
    }

    write_docx(sample_doc, target)
    assert target.is_file()

    loaded = read_docx(target)
    blocks = loaded["content"]

    assert blocks[0]["type"] == "heading"
    assert blocks[0]["attrs"] == {"level": 1, "textAlign": "center"}
    assert blocks[0]["content"] == [{"type": "text", "text": "Project Proposal"}]

    assert blocks[1]["type"] == "paragraph"
    assert blocks[1]["attrs"] == {"textAlign": "justify"}
    assert blocks[1]["content"][1]["marks"] == [{"type": "bold"}]
    assert blocks[1]["content"][3]["marks"] == [{"type": "italic"}]
    assert blocks[1]["content"][5]["marks"] == [{"type": "underline"}]

    assert blocks[2]["type"] == "bulletList"
    assert len(blocks[2]["content"]) == 2
    assert blocks[2]["content"][0]["content"][0]["content"][0]["text"] == "First bullet"

    assert blocks[3]["type"] == "orderedList"
    assert len(blocks[3]["content"]) == 2
    assert blocks[3]["content"][1]["content"][0]["content"][0]["text"] == "Step two"


def test_empty_docx_returns_single_paragraph(tmp_path: Path) -> None:
    target = tmp_path / "empty.docx"
    write_docx(empty_document(), target)
    loaded = read_docx(target)
    assert loaded["type"] == "doc"
    assert loaded["content"] == [{"type": "paragraph"}]
    assert loaded["pageSetup"] == default_page_setup()
    assert loaded["headerFooter"] == default_header_footer()


def test_docx_roundtrip_font_size_color_and_highlight(tmp_path: Path) -> None:
    target = tmp_path / "styled.docx"
    styled_doc = {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "content": [
                    {
                        "type": "text",
                        "text": "Styled",
                        "marks": [
                            {"type": "bold"},
                            {
                                "type": "textStyle",
                                "attrs": {
                                    "fontFamily": "Ubuntu",
                                    "fontSize": "16pt",
                                    "color": "#1d4ed8",
                                },
                            },
                            {"type": "highlight", "attrs": {"color": "#fef08a"}},
                        ],
                    }
                ],
            }
        ],
    }

    write_docx(styled_doc, target)
    loaded = read_docx(target)
    run_node = loaded["content"][0]["content"][0]

    assert run_node["text"] == "Styled"
    assert {"type": "bold"} in run_node["marks"]
    assert {
        "type": "textStyle",
        "attrs": {
            "fontFamily": "Ubuntu",
            "fontSize": "16pt",
            "color": "#1d4ed8",
        },
    } in run_node["marks"]
    assert {"type": "highlight", "attrs": {"color": "#fef08a"}} in run_node["marks"]


def test_docx_roundtrip_line_spacing(tmp_path: Path) -> None:
    target = tmp_path / "spacing.docx"
    spaced_doc = {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "attrs": {"lineHeight": "1.5"},
                "content": [{"type": "text", "text": "One and a half spacing"}],
            },
            {
                "type": "heading",
                "attrs": {"level": 2, "lineHeight": "2.0"},
                "content": [{"type": "text", "text": "Double spaced heading"}],
            },
        ],
    }

    write_docx(spaced_doc, target)
    loaded = read_docx(target)
    blocks = loaded["content"]

    assert blocks[0]["attrs"]["lineHeight"] == "1.5"
    assert blocks[1]["attrs"] == {"level": 2, "lineHeight": "2.0"}


def test_docx_roundtrip_paragraph_indents(tmp_path: Path) -> None:
    target = tmp_path / "indents.docx"
    indented_doc = {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "attrs": {"indentLeft": 36, "indentRight": 54},
                "content": [{"type": "text", "text": "Indented paragraph"}],
            },
            {
                "type": "heading",
                "attrs": {"level": 1, "indentLeft": 18},
                "content": [{"type": "text", "text": "Indented heading"}],
            },
        ],
    }

    write_docx(indented_doc, target)
    loaded = read_docx(target)
    blocks = loaded["content"]

    assert blocks[0]["attrs"] == {"indentLeft": 36, "indentRight": 54}
    assert blocks[1]["attrs"] == {"level": 1, "indentLeft": 18}


def test_docx_roundtrip_checklists_and_list_styles(tmp_path: Path) -> None:
    target = tmp_path / "lists.docx"
    lists_doc = {
        "type": "doc",
        "content": [
            {
                "type": "taskList",
                "content": [
                    {
                        "type": "taskItem",
                        "attrs": {"checked": False},
                        "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Todo item"}]}
                        ],
                    },
                    {
                        "type": "taskItem",
                        "attrs": {"checked": True},
                        "content": [
                            {
                                "type": "paragraph",
                                "content": [
                                    {"type": "text", "text": "Done item", "marks": [{"type": "bold"}]}
                                ],
                            }
                        ],
                    },
                ],
            },
            {
                "type": "bulletList",
                "attrs": {"bulletStyle": "square"},
                "content": [
                    {
                        "type": "listItem",
                        "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Square one"}]}
                        ],
                    }
                ],
            },
            {
                "type": "bulletList",
                "attrs": {"bulletStyle": "dash"},
                "content": [
                    {
                        "type": "listItem",
                        "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Dash one"}]}
                        ],
                    }
                ],
            },
            {
                "type": "orderedList",
                "attrs": {"numberStyle": "upper-roman"},
                "content": [
                    {
                        "type": "listItem",
                        "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Roman one"}]}
                        ],
                    }
                ],
            },
            {
                "type": "orderedList",
                "attrs": {"numberStyle": "lower-alpha"},
                "content": [
                    {
                        "type": "listItem",
                        "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Alpha one"}]}
                        ],
                    }
                ],
            },
        ],
    }

    write_docx(lists_doc, target)
    loaded = read_docx(target)
    blocks = loaded["content"]

    assert blocks[0]["type"] == "taskList"
    assert blocks[0]["content"][0]["attrs"] == {"checked": False}
    assert blocks[0]["content"][0]["content"][0]["content"] == [{"type": "text", "text": "Todo item"}]
    assert blocks[0]["content"][1]["attrs"] == {"checked": True}
    assert blocks[0]["content"][1]["content"][0]["content"] == [
        {"type": "text", "text": "Done item", "marks": [{"type": "bold"}]}
    ]

    assert blocks[1]["type"] == "bulletList"
    assert blocks[1]["attrs"] == {"bulletStyle": "square"}

    assert blocks[2]["type"] == "bulletList"
    assert blocks[2]["attrs"] == {"bulletStyle": "dash"}

    assert blocks[3]["type"] == "orderedList"
    assert blocks[3]["attrs"] == {"numberStyle": "upper-roman"}

    assert blocks[4]["type"] == "orderedList"
    assert blocks[4]["attrs"] == {"numberStyle": "lower-alpha"}


def test_docx_roundtrip_table_in_body_order(tmp_path: Path) -> None:
    target = tmp_path / "table.docx"
    table_doc = {
        "type": "doc",
        "content": [
            {"type": "paragraph", "content": [{"type": "text", "text": "Before table"}]},
            {
                "type": "table",
                "content": [
                    {
                        "type": "tableRow",
                        "content": [
                            {
                                "type": "tableHeader",
                                "content": [
                                    {
                                        "type": "paragraph",
                                        "content": [
                                            {"type": "text", "text": "Name", "marks": [{"type": "bold"}]}
                                        ],
                                    }
                                ],
                            },
                            {
                                "type": "tableHeader",
                                "content": [
                                    {"type": "paragraph", "content": [{"type": "text", "text": "Role"}]}
                                ],
                            },
                        ],
                    },
                    {
                        "type": "tableRow",
                        "content": [
                            {
                                "type": "tableCell",
                                "content": [
                                    {"type": "paragraph", "content": [{"type": "text", "text": "Alice"}]}
                                ],
                            },
                            {
                                "type": "tableCell",
                                "content": [
                                    {"type": "paragraph", "content": [{"type": "text", "text": "Engineer"}]}
                                ],
                            },
                        ],
                    },
                ],
            },
            {"type": "paragraph", "content": [{"type": "text", "text": "After table"}]},
        ],
    }

    write_docx(table_doc, target)
    loaded = read_docx(target)
    blocks = loaded["content"]

    assert [b["type"] for b in blocks] == ["paragraph", "table", "paragraph"]
    assert blocks[0]["content"] == [{"type": "text", "text": "Before table"}]
    assert blocks[2]["content"] == [{"type": "text", "text": "After table"}]

    tbl = blocks[1]
    assert len(tbl["content"]) == 2
    header_row = tbl["content"][0]["content"]
    body_row = tbl["content"][1]["content"]
    assert header_row[0]["type"] == "tableHeader"
    assert header_row[0]["content"][0]["content"] == [
        {"type": "text", "text": "Name", "marks": [{"type": "bold"}]}
    ]
    assert body_row[0]["type"] == "tableCell"
    assert body_row[1]["content"][0]["content"] == [{"type": "text", "text": "Engineer"}]


def test_docx_roundtrip_table_dimensions(tmp_path: Path) -> None:
    target = tmp_path / "sized_table.docx"
    sized_doc = {
        "type": "doc",
        "content": [
            {
                "type": "table",
                "attrs": {"tableWidthPx": 420},
                "content": [
                    {
                        "type": "tableRow",
                        "attrs": {"rowHeightPx": 60},
                        "content": [
                            {"type": "tableCell", "content": [{"type": "paragraph"}]},
                            {"type": "tableCell", "content": [{"type": "paragraph"}]},
                        ],
                    }
                ],
            }
        ],
    }

    write_docx(sized_doc, target)
    loaded = read_docx(target)
    tbl = loaded["content"][0]

    assert tbl["attrs"] == {"tableWidthPx": 420}
    assert tbl["content"][0]["attrs"] == {"rowHeightPx": 60}


def test_docx_roundtrip_hyperlinks_and_images(tmp_path: Path) -> None:
    import base64

    # 1x1 valid PNG pixel
    png_bytes = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X8QAAAAASUVORK5CYII="
    )
    data_url = f"data:image/png;base64,{base64.b64encode(png_bytes).decode('ascii')}"

    target = tmp_path / "media.docx"
    media_doc = {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "content": [
                    {"type": "text", "text": "Visit "},
                    {
                        "type": "text",
                        "text": "Deskforge",
                        "marks": [
                            {"type": "bold"},
                            {"type": "link", "attrs": {"href": "https://example.com"}},
                        ],
                    },
                ],
            },
            {
                "type": "richImage",
                "attrs": {
                    "src": data_url,
                    "alt": "pixel.png",
                    "widthPx": 320,
                    "heightPx": 180,
                    "align": "center",
                    "fitMode": "cover",
                    "placement": "background",
                    "bgOpacity": 0.3,
                },
            },
        ],
    }

    write_docx(media_doc, target)
    loaded = read_docx(target)
    blocks = loaded["content"]

    assert blocks[0]["type"] == "paragraph"
    link_run = blocks[0]["content"][1]
    assert link_run["text"] == "Deskforge"
    assert {"type": "bold"} in link_run["marks"]
    assert {"type": "link", "attrs": {"href": "https://example.com"}} in link_run["marks"]

    assert blocks[1]["type"] == "richImage"
    img_attrs = blocks[1]["attrs"]
    assert img_attrs["src"].startswith("data:image/png;base64,")
    assert img_attrs["alt"] == "pixel.png"
    assert img_attrs["widthPx"] == 320
    assert img_attrs["heightPx"] == 180
    assert img_attrs["placement"] == "background"
    assert img_attrs["bgOpacity"] == 0.3


def test_docx_roundtrip_page_setup_header_footer_breaks_and_scripts(tmp_path: Path) -> None:
    target = tmp_path / "full_layout.docx"
    layout_doc = {
        "type": "doc",
        "pageSetup": {
            "paperSize": "Letter",
            "orientation": "landscape",
            "marginTopIn": 0.5,
            "marginBottomIn": 0.5,
            "marginLeftIn": 1.0,
            "marginRightIn": 1.0,
        },
        "headerFooter": {
            "headerText": "Annual Report",
            "footerText": "Deskforge Suite",
            "showPageNumber": True,
        },
        "content": [
            {
                "type": "paragraph",
                "content": [
                    {"type": "text", "text": "Strike", "marks": [{"type": "strike"}]},
                    {"type": "text", "text": "H2O", "marks": [{"type": "subscript"}]},
                    {"type": "text", "text": "x2", "marks": [{"type": "superscript"}]},
                ],
            },
            {
                "type": "blockquote",
                "content": [
                    {"type": "paragraph", "content": [{"type": "text", "text": "Quoted text"}]}
                ],
            },
            {"type": "pageBreak"},
            {
                "type": "paragraph",
                "content": [{"type": "text", "text": "Page two text"}],
            },
        ],
    }

    write_docx(layout_doc, target)
    loaded = read_docx(target)

    assert loaded["pageSetup"] == {
        "paperSize": "Letter",
        "orientation": "landscape",
        "marginTopIn": 0.5,
        "marginBottomIn": 0.5,
        "marginLeftIn": 1.0,
        "marginRightIn": 1.0,
    }
    assert loaded["headerFooter"]["headerText"] == "Annual Report"
    assert "Deskforge Suite" in loaded["headerFooter"]["footerText"]
    assert loaded["headerFooter"]["showPageNumber"] is True

    blocks = loaded["content"]
    assert blocks[0]["content"][0]["marks"] == [{"type": "strike"}]
    assert blocks[0]["content"][1]["marks"] == [{"type": "subscript"}]
    assert blocks[0]["content"][2]["marks"] == [{"type": "superscript"}]
    assert blocks[1]["type"] == "blockquote"
    assert blocks[1]["content"][0]["content"] == [{"type": "text", "text": "Quoted text"}]
    assert blocks[2]["type"] == "pageBreak"
    assert blocks[3]["content"] == [{"type": "text", "text": "Page two text"}]


def test_paragraph_spacing_hr_and_table_merge_shading_roundtrip(tmp_path: Path) -> None:
    target = tmp_path / "rich_blocks.docx"
    doc_json = {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "attrs": {"spaceBefore": "6pt", "spaceAfter": "12pt"},
                "content": [{"type": "text", "text": "Spaced intro paragraph"}],
            },
            {"type": "horizontalRule"},
            {
                "type": "table",
                "content": [
                    {
                        "type": "tableRow",
                        "content": [
                            {
                                "type": "tableHeader",
                                "attrs": {"colspan": 2, "backgroundColor": "#dbeafe"},
                                "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Wide Header"}]}],
                            },
                            {
                                "type": "tableHeader",
                                "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Side"}]}],
                            },
                        ],
                    },
                    {
                        "type": "tableRow",
                        "content": [
                            {
                                "type": "tableCell",
                                "attrs": {"rowspan": 2, "backgroundColor": "#fef3c7"},
                                "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Merged Vertical"}]}],
                            },
                            {
                                "type": "tableCell",
                                "content": [{"type": "paragraph", "content": [{"type": "text", "text": "R1C2"}]}],
                            },
                            {
                                "type": "tableCell",
                                "content": [{"type": "paragraph", "content": [{"type": "text", "text": "R1C3"}]}],
                            },
                        ],
                    },
                    {
                        "type": "tableRow",
                        "content": [
                            {
                                "type": "tableCell",
                                "content": [{"type": "paragraph", "content": [{"type": "text", "text": "R2C2"}]}],
                            },
                            {
                                "type": "tableCell",
                                "content": [{"type": "paragraph", "content": [{"type": "text", "text": "R2C3"}]}],
                            },
                        ],
                    },
                ],
            },
        ],
    }

    write_docx(doc_json, target)
    loaded = read_docx(target)
    blocks = loaded["content"]

    assert blocks[0]["attrs"]["spaceBefore"] == "6pt"
    assert blocks[0]["attrs"]["spaceAfter"] == "12pt"
    assert blocks[1]["type"] == "horizontalRule"

    table = blocks[2]
    assert table["type"] == "table"
    row0_cells = table["content"][0]["content"]
    assert len(row0_cells) == 2
    assert row0_cells[0]["attrs"]["colspan"] == 2
    assert row0_cells[0]["attrs"]["backgroundColor"] == "#dbeafe"

    row1_cells = table["content"][1]["content"]
    assert len(row1_cells) == 3
    assert row1_cells[0]["attrs"]["rowspan"] == 2
    assert row1_cells[0]["attrs"]["backgroundColor"] == "#fef3c7"

    row2_cells = table["content"][2]["content"]
    assert len(row2_cells) == 2


def test_docx_doc_defaults_first_line_indent_and_pt_line_spacing(tmp_path: Path) -> None:
    from docx import Document
    from docx.shared import Pt

    doc = Document()
    normal = doc.styles["Normal"]
    normal.font.name = "Georgia"
    normal.font.size = Pt(12)
    normal.paragraph_format.line_spacing = 1.15
    normal.paragraph_format.space_after = Pt(4)

    p = doc.add_paragraph("Indented exact-spacing paragraph.")
    p.paragraph_format.first_line_indent = Pt(24)
    p.paragraph_format.line_spacing = Pt(18)

    path = tmp_path / "styled.docx"
    doc.save(str(path))

    loaded = read_docx(path)
    assert loaded["docDefaults"]["fontFamily"] == "Georgia"
    assert loaded["docDefaults"]["fontSizePt"] == 12.0
    assert loaded["docDefaults"]["lineHeight"] == 1.15
    assert loaded["docDefaults"]["spaceAfterPt"] == 4.0

    attrs = loaded["content"][0]["attrs"]
    assert attrs["indentFirstLine"] == 24
    assert float(attrs["lineHeight"]) > 1.5

    roundtrip = tmp_path / "styled_roundtrip.docx"
    write_docx(loaded, roundtrip)
    reloaded = read_docx(roundtrip)
    assert reloaded["docDefaults"]["fontFamily"] == "Georgia"
    assert reloaded["content"][0]["attrs"]["indentFirstLine"] == 24


def test_read_docx_rejects_invalid_and_oversized_files(tmp_path: Path, monkeypatch) -> None:
    import pytest
    import deskforge_writer.docx_io as docx_io

    corrupt = tmp_path / "not_a_docx.docx"
    corrupt.write_bytes(b"not a zip archive at all")
    with pytest.raises(ValueError, match="not a valid Word"):
        read_docx(corrupt)

    tiny_zip = tmp_path / "big_dummy.docx"
    write_docx({"type": "doc", "content": [{"type": "paragraph"}]}, tiny_zip)
    monkeypatch.setattr(docx_io, "MAX_DOCX_BYTES", 10)
    with pytest.raises(ValueError, match="too large"):
        read_docx(tiny_zip)
