from __future__ import annotations

import io
import json
import urllib.error
from unittest.mock import patch

from deskforge_core.updater import check_for_updates, is_newer_version


def test_version_comparison() -> None:
    assert is_newer_version("v0.2.0", "0.1.0") is True
    assert is_newer_version("1.0.0", "0.9.9") is True
    assert is_newer_version("v0.1.0", "0.1.0") is False
    assert is_newer_version("0.0.9", "0.1.0") is False


def test_check_for_updates_handles_newer_404_and_offline() -> None:
    class _FakeResp:
        def __init__(self, data: dict) -> None:
            self._buf = io.BytesIO(json.dumps(data).encode("utf-8"))

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self) -> bytes:
            return self._buf.read()

    with patch(
        "deskforge_core.updater.urllib.request.urlopen",
        return_value=_FakeResp({
            "tag_name": "v0.2.0",
            "name": "Deskforge v0.2.0",
            "html_url": "https://github.com/ansu-032/Deskforge/releases/tag/v0.2.0",
            "body": "Faster grid and Slides preview.",
        }),
    ):
        res = check_for_updates(current_version="0.1.0")
        assert res["ok"] is True
        assert res["update_available"] is True
        assert res["latest_version"] == "0.2.0"

    http_404 = urllib.error.HTTPError(
        url="https://example.com", code=404, msg="Not Found", hdrs=None, fp=None  # type: ignore[arg-type]
    )
    with patch("deskforge_core.updater.urllib.request.urlopen", side_effect=http_404):
        res_404 = check_for_updates(current_version="0.1.0")
        assert res_404["ok"] is True
        assert res_404["update_available"] is False

    with patch(
        "deskforge_core.updater.urllib.request.urlopen",
        side_effect=urllib.error.URLError("offline"),
    ):
        res_off = check_for_updates(current_version="0.1.0")
        assert res_off["ok"] is False
        assert res_off["status"] == "offline"
        assert res_off["update_available"] is False
