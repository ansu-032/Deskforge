from __future__ import annotations

from pathlib import Path

from deskforge_core.recent_files import RecentFilesStore


def test_recent_files_crud_and_ordering(tmp_path: Path) -> None:
    db_path = tmp_path / "recent_files.db"
    store = RecentFilesStore(db_path)

    doc_a = tmp_path / "a.docx"
    doc_b = tmp_path / "b.xlsx"
    doc_a.write_text("a", encoding="utf-8")
    doc_b.write_text("b", encoding="utf-8")

    store.record_open(doc_a, "writer")
    store.record_open(doc_b, "sheets")
    store.record_open(doc_a, "writer")

    all_recent = store.list_recent()
    assert [item.name for item in all_recent] == ["a.docx", "b.xlsx"]
    assert all(item.exists for item in all_recent)

    writer_only = store.list_recent(app_id="writer")
    assert [item.name for item in writer_only] == ["a.docx"]

    store.remove(doc_a)
    assert [item.name for item in store.list_recent()] == ["b.xlsx"]

    store.clear()
    assert store.list_recent() == []
