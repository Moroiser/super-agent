"""Use real temporary SQLite databases and file manifests, never production data."""
import hashlib
from contextlib import closing
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest

from backup_integrity import sha256, verify_checksums, snapshot_sqlite, sqlite_checks


class BackupIntegrityTests(unittest.TestCase):
    def test_checksums_detect_missing_and_changed_artifacts(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            artifact = root / "sample.bin"
            artifact.write_bytes(b"example")
            manifest = {"sample.bin": hashlib.sha256(b"example").hexdigest()}
            self.assertEqual(sha256(artifact), manifest["sample.bin"])
            verify_checksums(root, manifest)
            artifact.write_bytes(b"changed")
            with self.assertRaisesRegex(RuntimeError, "checksum"):
                verify_checksums(root, manifest)
            artifact.unlink()
            with self.assertRaisesRegex(RuntimeError, "missing"):
                verify_checksums(root, manifest)

    def test_manifest_cannot_read_outside_backup_root(self):
        with TemporaryDirectory() as directory:
            root = Path(directory) / "backup"
            root.mkdir()
            outside = root.parent / "fixture"
            outside.write_bytes(b"outside")
            expected = hashlib.sha256(b"outside").hexdigest()
            (root / "link").symlink_to(outside)
            for relative in ("../fixture", str(outside), "link"):
                with self.subTest(relative=relative), self.assertRaisesRegex(RuntimeError, "outside"):
                    verify_checksums(root, {relative: expected})

    def test_online_snapshot_includes_committed_wal_data(self):
        with TemporaryDirectory() as directory:
            source = Path(directory) / "live ?#.sqlite"
            target = Path(directory) / "snapshot.sqlite"
            with closing(sqlite3.connect(source)) as db, db:
                db.execute("PRAGMA journal_mode=WAL")
                db.execute("CREATE TABLE sample (value TEXT)")
                db.execute("INSERT INTO sample VALUES ('committed')")
                db.commit()
                self.assertEqual(snapshot_sqlite(source, target, foreign_keys=True),
                                 {"integrity_check": "ok", "foreign_key_errors": 0})
                with closing(sqlite3.connect(target)) as restored, restored:
                    self.assertEqual(restored.execute("SELECT value FROM sample").fetchone(), ("committed",))
                    restored.execute("UPDATE sample SET value='restored'")
                self.assertEqual(db.execute("SELECT value FROM sample").fetchone(), ("committed",))

    def test_foreign_key_policy_is_opt_in(self):
        with TemporaryDirectory() as directory:
            source = Path(directory) / "source.db"
            with closing(sqlite3.connect(source)) as db, db:
                db.executescript("CREATE TABLE parent(id INTEGER PRIMARY KEY); CREATE TABLE child(id REFERENCES parent(id)); INSERT INTO child VALUES(1);")
            target = Path(directory) / "target.db"
            self.assertEqual(snapshot_sqlite(source, target), {"integrity_check": "ok"})
            with self.assertRaisesRegex(RuntimeError, "Foreign key"):
                sqlite_checks(target, foreign_keys=True)

    def test_empty_file_preservation_requires_explicit_opt_in(self):
        with TemporaryDirectory() as directory:
            source = Path(directory) / "empty.db"
            source.touch()
            target = Path(directory) / "copy.db"
            with self.assertRaisesRegex(RuntimeError, "empty"):
                snapshot_sqlite(source, target)
            self.assertEqual(snapshot_sqlite(source, target, allow_empty=True), {"integrity_check": "empty"})
            self.assertEqual(target.stat().st_size, 0)
            with self.assertRaisesRegex(RuntimeError, "missing"):
                snapshot_sqlite(source.parent / "missing", source.parent / "other")

    def test_existing_recovery_point_cannot_be_overwritten(self):
        with TemporaryDirectory() as directory:
            source = Path(directory) / "live.db"
            with closing(sqlite3.connect(source)) as db, db:
                db.execute("CREATE TABLE example(value)")
            target = Path(directory) / "previous.db"
            target.write_bytes(b"previous recovery point")
            with self.assertRaisesRegex(RuntimeError, "already exists"):
                snapshot_sqlite(source, target)
            self.assertEqual(target.read_bytes(), b"previous recovery point")
