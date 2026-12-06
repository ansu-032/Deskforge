from __future__ import annotations

from pathlib import Path

import pytest

import deskforge_writer.docx_io as docx_io
from deskforge_writer.bridge import WriterBridge
from deskforge_writer.docx_io import read_plain_text_doc
from deskforge_writer.templates import get_template_doc, list_templates


def test_templates_catalog_and_documents() -> None:
    catalog = list_templates()
    ids = [item["id"] for item in catalog]
    assert ids == ["blank", "resume", "report", "letter"]

    for tpl_id in ids:
        doc = get_template_doc(tpl_id)
        assert doc["type"] == "doc"
        assert isinstance(doc["content"], list)
        assert len(doc["content"]) >= 1
        assert "pageSetup" in doc
        assert "headerFooter" in doc


def test_read_plain_text_and_markdown_documents(tmp_path: Path, monkeypatch) -> None:
    txt_file = tmp_path / "notes.txt"
    txt_file.write_text("Line one\nLine two", encoding="utf-8")
    txt_doc = read_plain_text_doc(txt_file)
    assert len(txt_doc["content"]) == 2
    assert txt_doc["content"][0]["content"][0]["text"] == "Line one"

    md_file = tmp_path / "guide.md"
    md_file.write_text("# Heading\n> Quote line\n---\nBody", encoding="utf-8")
    md_doc = read_plain_text_doc(md_file)
    types = [block["type"] for block in md_doc["content"]]
    assert types == ["heading", "blockquote", "horizontalRule", "paragraph"]

    monkeypatch.setattr(docx_io, "MAX_TEXT_BYTES", 5)
    with pytest.raises(ValueError, match="too large"):
        read_plain_text_doc(txt_file)


def test_writer_bridge_loads_template_and_converts_txt_safely(
    tmp_path: Path,
    monkeypatch,
) -> None:
    monkeypatch.setenv("HOME", str(tmp_path))

    bridge_tpl = WriterBridge(template="report")
    loaded_tpl = bridge_tpl.load_document()
    assert loaded_tpl["ok"] is True
    assert loaded_tpl["recovery_draft"] is None
    assert loaded_tpl["doc"]["headerFooter"]["showPageNumber"] is True

    txt_path = tmp_path / "draft_note.txt"
    txt_path.write_text("Hello plain text", encoding="utf-8")
    bridge_txt = WriterBridge(initial_file=txt_path)
    loaded_txt = bridge_txt.load_document()
    assert loaded_txt["ok"] is True
    assert loaded_txt["file_path"] is None
    assert loaded_txt["file_name"] == "draft_note.docx"
    assert loaded_txt["doc"]["content"][0]["content"][0]["text"] == "Hello plain text"
