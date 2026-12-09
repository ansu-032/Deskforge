from __future__ import annotations

from pathlib import Path

import pytest

import deskforge_writer.docx_io as docx_io
from deskforge_writer.bridge import WriterBridge
from deskforge_writer.docx_io import read_plain_text_doc
from deskforge_writer.templates import get_template_doc, list_templates


def test_templates_catalog_and_documents(tmp_path: Path) -> None:
    from deskforge_writer.docx_io import read_docx, write_docx

    catalog = list_templates()
    ids = [item["id"] for item in catalog]
    assert ids == [
        "blank",
        "resume",
        "report",
        "letter",
        "invoice",
        "meeting_notes",
        "proposal",
        "academic_paper",
        "sop",
        "newsletter",
    ]

    for tpl_id in ids:
        doc = get_template_doc(tpl_id)
        assert doc["type"] == "doc"
        assert isinstance(doc["content"], list)
        assert len(doc["content"]) >= 1
        assert "pageSetup" in doc
        assert "headerFooter" in doc
        assert "docDefaults" in doc

        # Every built-in Writer template must export cleanly to .docx and re-open
        out_path = tmp_path / f"{tpl_id}.docx"
        write_docx(doc, out_path)
        reloaded = read_docx(out_path)
        assert reloaded["type"] == "doc"
        assert len(reloaded["content"]) >= 1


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


def test_writer_bridge_open_file_in_window_and_rollback(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("HOME", str(tmp_path))
    from deskforge_writer.docx_io import write_docx

    doc_path = tmp_path / "existing.docx"
    write_docx(
        {"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "In window"}]}]},
        doc_path,
    )

    bridge = WriterBridge()
    assert bridge.get_initial_context()["file_path"] is None

    bad_res = bridge.open_file_in_window(str(tmp_path / "missing.docx"))
    assert bad_res["ok"] is False
    assert bridge.get_initial_context()["file_path"] is None

    ok_res = bridge.open_file_in_window(str(doc_path))
    assert ok_res["ok"] is True
    assert ok_res["file_path"] == str(doc_path)
    assert ok_res["doc"]["content"][0]["content"][0]["text"] == "In window"


def test_writer_bridge_unsaved_close_confirmation(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("HOME", str(tmp_path))

    class DummyEvents:
        class _Sig:
            def __init__(self) -> None:
                self.handlers = []

            def __iadd__(self, fn):
                self.handlers.append(fn)
                return self

        def __init__(self) -> None:
            self.closing = self._Sig()

    class DummyWindow:
        def __init__(self, answer: bool) -> None:
            self.events = DummyEvents()
            self.title = ""
            self.prompts = 0
            self.answer = answer

        def set_title(self, title: str) -> None:
            self.title = title

        def create_confirmation_dialog(self, title: str, message: str) -> bool:
            self.prompts += 1
            return self.answer

    clean_win = DummyWindow(answer=False)
    bridge = WriterBridge()
    bridge.attach_window(clean_win)
    assert bridge._on_window_closing() is True
    assert clean_win.prompts == 0

    keep_win = DummyWindow(answer=False)
    bridge.attach_window(keep_win)
    bridge.set_dirty(True)
    assert bridge._on_window_closing() is False
    assert keep_win.prompts == 1

    discard_win = DummyWindow(answer=True)
    bridge.attach_window(discard_win)
    assert bridge._on_window_closing() is True
    assert discard_win.prompts == 1
