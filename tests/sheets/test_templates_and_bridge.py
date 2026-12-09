from __future__ import annotations

from pathlib import Path

from deskforge_sheets.bridge import SheetsBridge
from deskforge_sheets.templates import get_template_workbook, list_templates


def test_sheets_templates_catalog_and_workbooks(tmp_path: Path) -> None:
    from deskforge_sheets.xlsx_io import read_xlsx, write_xlsx

    catalog = list_templates()
    ids = [item["id"] for item in catalog]
    assert ids == [
        "blank",
        "budget",
        "tracker",
        "invoice",
        "sales_dashboard",
        "inventory",
        "gradebook",
        "project_timeline",
        "payroll",
        "emi_loan",
    ]

    for tpl_id in ids:
        wb = get_template_workbook(tpl_id)
        assert isinstance(wb["sheets"], list)
        assert len(wb["sheets"]) >= 1
        assert wb["sheets"][0]["rowCount"] >= 100
        assert wb["sheets"][0]["colCount"] >= 26

        # Every built-in Excel template must export cleanly to .xlsx and re-open
        out_path = tmp_path / f"{tpl_id}.xlsx"
        write_xlsx(wb, out_path)
        reloaded = read_xlsx(out_path)
        assert len(reloaded["sheets"]) == len(wb["sheets"])

    assert len(get_template_workbook("budget")["sheets"]) == 2
    assert len(get_template_workbook("sales_dashboard")["sheets"]) == 2


def test_sheets_bridge_template_csv_and_recovery(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("HOME", str(tmp_path))

    tpl_bridge = SheetsBridge(template="budget")
    loaded_tpl = tpl_bridge.load_workbook()
    assert loaded_tpl["ok"] is True
    assert loaded_tpl["recovery_draft"] is None
    assert loaded_tpl["workbook"]["sheets"][0]["name"] == "Budget"

    csv_file = tmp_path / "data.csv"
    csv_file.write_text("Name,Score\nAlice,95\n", encoding="utf-8")
    csv_bridge = SheetsBridge(initial_file=csv_file)
    loaded_csv = csv_bridge.load_workbook()
    assert loaded_csv["ok"] is True
    assert loaded_csv["is_csv"] is True
    assert loaded_csv["workbook"]["sheets"][0]["cells"]["1,0"]["raw"] == "Alice"

    assert csv_bridge.save_recovery_draft(loaded_csv["workbook"]) is True
    reopened = SheetsBridge(initial_file=csv_file)
    assert reopened.load_workbook()["recovery_draft"] is not None
    assert reopened.discard_recovery_draft() is True


def test_sheets_bridge_open_file_in_window_and_rollback(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("HOME", str(tmp_path))
    from deskforge_sheets.xlsx_io import empty_workbook, write_xlsx

    xlsx_path = tmp_path / "sales.xlsx"
    wb = empty_workbook()
    wb["sheets"][0]["cells"] = {"0,0": {"raw": "Total", "value": "Total"}}
    write_xlsx(wb, xlsx_path)

    bridge = SheetsBridge()
    assert bridge.get_initial_context()["file_path"] is None

    bad_res = bridge.open_file_in_window(str(tmp_path / "missing.xlsx"))
    assert bad_res["ok"] is False
    assert bridge.get_initial_context()["file_path"] is None

    ok_res = bridge.open_file_in_window(str(xlsx_path))
    assert ok_res["ok"] is True
    assert ok_res["file_path"] == str(xlsx_path)
    assert ok_res["workbook"]["sheets"][0]["cells"]["0,0"]["raw"] == "Total"


def test_sheets_bridge_unsaved_close_confirmation(tmp_path: Path, monkeypatch) -> None:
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

    bridge = SheetsBridge()
    win_keep = DummyWindow(answer=False)
    bridge.attach_window(win_keep)

    assert bridge._on_window_closing() is True
    assert win_keep.prompts == 0

    bridge.set_dirty(True)
    assert bridge._on_window_closing() is False
    assert win_keep.prompts == 1

    win_close = DummyWindow(answer=True)
    bridge.attach_window(win_close)
    assert bridge._on_window_closing() is True
    assert win_close.prompts == 1
