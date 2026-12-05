"""SQLite-backed recent files tracking shared across Deskforge apps."""

from __future__ import annotations

import sqlite3
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path

from deskforge_core.paths import DeskforgePaths

_SCHEMA = """
CREATE TABLE IF NOT EXISTS recent_files (
    path TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    app_id TEXT NOT NULL,
    last_opened_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recent_files_last_opened
    ON recent_files (last_opened_at DESC);
"""


@dataclass(frozen=True)
class RecentFile:
    """Metadata for a recently opened local document."""

    path: str
    name: str
    app_id: str
    last_opened_at: str
    exists: bool

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


class RecentFilesStore:
    """Persists and queries recently opened documents in a local SQLite database."""

    def __init__(self, db_path: Path | None = None) -> None:
        self._db_path = db_path or DeskforgePaths.resolve().recent_files_db
        self._ensure_schema()

    def _connect(self) -> sqlite3.Connection:
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self._db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _ensure_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(_SCHEMA)

    def record_open(self, file_path: Path | str, app_id: str) -> RecentFile:
        """Record or update a document's last-opened timestamp."""
        resolved = Path(file_path).expanduser().resolve()
        timestamp = datetime.now(UTC).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO recent_files (path, name, app_id, last_opened_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(path) DO UPDATE SET
                    name = excluded.name,
                    app_id = excluded.app_id,
                    last_opened_at = excluded.last_opened_at
                """,
                (str(resolved), resolved.name, app_id, timestamp),
            )
        return RecentFile(
            path=str(resolved),
            name=resolved.name,
            app_id=app_id,
            last_opened_at=timestamp,
            exists=resolved.exists(),
        )

    def list_recent(self, app_id: str | None = None, limit: int = 20) -> list[RecentFile]:
        """List recent files ordered from most recently opened to oldest."""
        query = "SELECT path, name, app_id, last_opened_at FROM recent_files"
        params: list[object] = []
        if app_id is not None:
            query += " WHERE app_id = ?"
            params.append(app_id)
        query += " ORDER BY last_opened_at DESC LIMIT ?"
        params.append(max(1, limit))

        with self._connect() as conn:
            rows = conn.execute(query, params).fetchall()

        return [
            RecentFile(
                path=row["path"],
                name=row["name"],
                app_id=row["app_id"],
                last_opened_at=row["last_opened_at"],
                exists=Path(row["path"]).exists(),
            )
            for row in rows
        ]

    def remove(self, file_path: Path | str) -> None:
        """Remove a specific file path from recent history."""
        resolved = str(Path(file_path).expanduser().resolve())
        with self._connect() as conn:
            conn.execute("DELETE FROM recent_files WHERE path = ?", (resolved,))

    def clear(self) -> None:
        """Remove all entries from recent history."""
        with self._connect() as conn:
            conn.execute("DELETE FROM recent_files")
