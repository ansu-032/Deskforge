from __future__ import annotations

from pathlib import Path

from deskforge_writer.recovery import RecoveryStore


def test_recovery_store_save_load_and_clear(tmp_path: Path) -> None:
    store = RecoveryStore(tmp_path / "recovery")
    doc_file = tmp_path / "notes.docx"
    doc_file.write_text("placeholder", encoding="utf-8")

    key = store.key_for_file(doc_file)
    sample_doc = {"type": "doc", "content": [{"type": "paragraph"}]}

    store.save_draft(key, file_path=str(doc_file), file_name="notes.docx", doc_json=sample_doc)
    loaded = store.load_draft_for_file(doc_file)
    assert loaded is not None
    assert loaded["file_name"] == "notes.docx"
    assert loaded["doc"] == sample_doc

    store.clear_draft(key)
    assert store.load_draft_for_file(doc_file) is None


def test_recovery_store_detects_orphaned_untitled_draft(tmp_path: Path, monkeypatch) -> None:
    store = RecoveryStore(tmp_path / "recovery")
    dead_key = "untitled_99999999_1"
    store.save_draft(
        dead_key,
        file_path=None,
        file_name="Untitled.docx",
        doc_json={"type": "doc", "content": [{"type": "paragraph"}]},
    )

    monkeypatch.setattr("deskforge_writer.recovery._is_pid_running", lambda _pid: False)
    orphan = store.find_orphaned_untitled_draft("untitled_current")
    assert orphan is not None
    assert orphan["key"] == dead_key
