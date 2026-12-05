from __future__ import annotations

from pathlib import Path

from deskforge_writer.docx_io import empty_document, read_docx, write_docx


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
    assert loaded == {"type": "doc", "content": [{"type": "paragraph"}]}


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
