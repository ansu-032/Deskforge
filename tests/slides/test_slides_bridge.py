from __future__ import annotations

from pathlib import Path

from deskforge_home.bridge import HomeBridge
from deskforge_slides.bridge import SlidesBridge
from deskforge_slides.recovery import SlidesRecoveryStore
from deskforge_slides.templates import get_template_deck, list_templates


def test_slides_templates_and_home_catalog() -> None:
    catalog = list_templates()
    assert [t["id"] for t in catalog] == ["blank", "pitch", "status"]

    pitch = get_template_deck("pitch")
    assert len(pitch["slides"]) == 4
    assert pitch["slides"][0]["notes"]

    home_tpls = HomeBridge().list_templates()
    assert any(t["app_id"] == "slides" and t["id"] == "pitch" for t in home_tpls)


def test_slides_recovery_store_roundtrip(tmp_path: Path) -> None:
    store = SlidesRecoveryStore(tmp_path)
    deck = get_template_deck("status")

    store.save_draft(
        "file_abc123",
        file_path=str(tmp_path / "deck.pptx"),
        file_name="deck.pptx",
        deck_json=deck,
    )
    loaded = store._read_draft(store.draft_path("file_abc123"))
    assert loaded is not None
    assert loaded["deck"]["slides"][0]["id"] == "st_1"

    store.clear_draft("file_abc123")
    assert not store.draft_path("file_abc123").exists()


def test_slides_bridge_template_recovery_and_unsaved_close(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("HOME", str(tmp_path))

    bridge = SlidesBridge(template="pitch")
    res = bridge.load_presentation()
    assert res["ok"] is True
    assert len(res["deck"]["slides"]) == 4

    assert bridge.save_recovery_draft(res["deck"]) is True
    assert bridge.discard_recovery_draft() is True

    bad = bridge.open_file_in_window(str(tmp_path / "missing.pptx"))
    assert bad["ok"] is False

    class _DummyWindow:
        def __init__(self, answer: bool) -> None:
            self.answer = answer
            self.prompts = 0

        def set_title(self, _title: str) -> None:
            pass

        def create_confirmation_dialog(self, _t: str, _m: str) -> bool:
            self.prompts += 1
            return self.answer

    win_cancel = _DummyWindow(False)
    bridge.attach_window(win_cancel)
    assert bridge._on_window_closing() is True
    assert win_cancel.prompts == 0

    bridge.set_dirty(True)
    assert bridge._on_window_closing() is False
    assert win_cancel.prompts == 1

    bridge.attach_window(_DummyWindow(True))
    assert bridge._on_window_closing() is True
