"""Portable, read-only verification and native SQLite online backup."""
from contextlib import closing
import hashlib
from pathlib import Path
import sqlite3


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def verify_checksums(root: Path, checksums: dict[str, str]) -> None:
    root = root.resolve(strict=True)
    for relative, expected in checksums.items():
        name = Path(relative)
        path = (root / name).resolve()
        if name.is_absolute() or ".." in name.parts or not path.is_relative_to(root):
            raise RuntimeError(f"Backup path outside root: {relative}")
        if not path.is_file():
            raise RuntimeError(f"Backup file is missing: {relative}")
        if sha256(path) != expected:
            raise RuntimeError(f"Backup checksum failed: {relative}")


def _check_database(db, label, *, foreign_keys):
    integrity = db.execute("PRAGMA integrity_check").fetchone()[0]
    if integrity != "ok":
        raise RuntimeError(f"SQLite integrity check failed: {label}")
    result = {"integrity_check": integrity}
    if foreign_keys:
        errors = len(db.execute("PRAGMA foreign_key_check").fetchall())
        if errors:
            raise RuntimeError(f"Foreign key check failed: {label}")
        result["foreign_key_errors"] = errors
    return result


def sqlite_checks(path: Path, *, foreign_keys=False, allow_empty=False) -> dict:
    if not path.is_file():
        raise RuntimeError(f"SQLite file is missing: {path.name}")
    if not path.stat().st_size:
        if allow_empty:
            return {"integrity_check": "empty"}
        raise RuntimeError(f"SQLite file is empty: {path.name}")
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        return _check_database(db, path.name, foreign_keys=foreign_keys)


def snapshot_sqlite(source: Path, target: Path, *, foreign_keys=False, allow_empty=False) -> dict:
    if not source.is_file():
        raise RuntimeError(f"SQLite file is missing: {source.name}")
    # Callers provide a fresh unpublished candidate, never an existing recovery point.
    if target.exists() or target.is_symlink():
        raise RuntimeError(f"SQLite backup target already exists: {target.name}")
    if not source.stat().st_size:
        if not allow_empty:
            raise RuntimeError(f"SQLite file is empty: {source.name}")
        target.touch(exist_ok=False)
        return {"integrity_check": "empty"}
    with closing(sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)) as original:
        with closing(sqlite3.connect(target)) as copy:
            original.backup(copy)
            return _check_database(copy, source.name, foreign_keys=foreign_keys)
