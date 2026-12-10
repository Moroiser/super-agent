"""Verify a finished Super Agent backup without reading or changing production data."""
from __future__ import annotations

import argparse
import datetime
import grp
import json
import os
import pathlib
import pwd
import tarfile
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "modules/server-infrastructure"))
from backup_integrity import sqlite_checks, verify_checksums

from operations_policy import load_operations_policy
from instance_config import BACKUP_ROOT, STATE_ROOT

ROOT = BACKUP_ROOT
STATUS_PATH = STATE_ROOT / "core/backup-status.json"
EXPECTED_DATABASES = ["community.sqlite"] + [
    spec.split("=", 1)[0].strip()
    for spec in os.environ.get("SUPER_AGENT_EXTRA_BACKUP_DBS", "").split(",")
    if "=" in spec and spec.split("=", 1)[0].strip()
]
KINDS = ("daily", "release", "legacy")
POLICY = load_operations_policy()
DAILY_RETENTION_DAYS = POLICY["backup"]["daily"]["retention_days"]
DAILY_RETENTION_COPIES = POLICY["backup"]["daily"]["max_copies"]
RELEASE_RETENTION_COPIES = POLICY["backup"]["release"]["max_copies"]


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--kind", choices=KINDS)
    return parser.parse_args()


def list_backups(kind=None):
    roots = [ROOT / kind] if kind else [ROOT / value for value in KINDS]
    rows = []
    for root in roots:
        if not root.is_dir():
            continue
        rows.extend(
            path for path in root.iterdir()
            if path.is_dir() and (path / "verified.json").is_file()
        )
    return sorted(rows, key=lambda path: path.name)


def counts():
    result = {}
    for kind in KINDS:
        root = ROOT / kind
        result[kind] = len([
            path for path in root.iterdir()
            if path.is_dir() and (path / "verified.json").is_file()
        ]) if root.is_dir() else 0
    return result


args = parse_args()
backups = list_backups(args.kind)
if not backups:
    raise RuntimeError(f"No verified backup exists for kind={args.kind or 'any'}")
backup = backups[-1]
metadata = json.loads((backup / "verified.json").read_text(encoding="utf-8"))
kind = metadata.get("kind") or backup.parent.name
if (backup / "main-community.sqlite").is_file():
    EXPECTED_DATABASES.append("main-community.sqlite")
if metadata.get("integrity") != "ok" or metadata.get("databases") != EXPECTED_DATABASES:
    raise RuntimeError("Backup metadata is incomplete")

checks = {}
for name in EXPECTED_DATABASES:
    checks[name] = sqlite_checks(backup / name, foreign_keys=True)

verify_checksums(backup, metadata.get("checksums", {}))

with tarfile.open(backup / "source-and-ops.tar.gz", "r:gz") as archive:
    names = {name.removeprefix("./") for name in archive.getnames()}
    for required in ["server/src/server.js", "web/src/main.jsx", "ops/backup.py"]:
        if required not in names:
            raise RuntimeError(f"Source archive is incomplete: {required}")

manifest = json.loads((backup / "native-versions.json").read_text(encoding="utf-8"))
if not isinstance(manifest.get("upstreams"), list) or not manifest.get("release"):
    raise RuntimeError("Deployment manifest is incomplete")
recovery_readme = next(
    (
        path
        for path in (
            backup / "recovery-readme.md",
            backup / "canonical-readme.md",  # compatibility with pre-split backups
        )
        if path.is_file()
    ),
    None,
)
if recovery_readme is None or not recovery_readme.read_text(encoding="utf-8").strip():
    raise RuntimeError("Backup recovery README is missing or empty")

previous = {}
if STATUS_PATH.is_file():
    try:
        previous = json.loads(STATUS_PATH.read_text(encoding="utf-8"))
    except Exception:
        previous = {}
retained = counts()
verified_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
verified_by_kind = previous.get("verified_by_kind", {})
verified_by_kind[kind] = {"backup_id": backup.name, "verified_at": verified_at}

status = {
    "backup_id": backup.name,
    "backup_kind": kind,
    "created_at": metadata.get("created_at", backup.name),
    "integrity": metadata.get("integrity"),
    "database_count": len(EXPECTED_DATABASES),
    "database_checks_ok": all(
        row["integrity_check"] == "ok" and row["foreign_key_errors"] == 0
        for row in checks.values()
    ),
    "cross_database_atomicity": metadata.get("cross_database_atomicity", False),
    "retained": retained["daily"] + retained["release"],
    "retained_daily": retained["daily"],
    "retained_release": retained["release"],
    "legacy_retained": retained["legacy"],
    "retention_daily_days": DAILY_RETENTION_DAYS,
    "retention_daily_copies": DAILY_RETENTION_COPIES,
    "retention_release_copies": RELEASE_RETENTION_COPIES,
    "verification_status": "artifacts-readable",
    "verified_backup_id": backup.name,
    "verified_at": verified_at,
    "verified_by_kind": verified_by_kind,
}
STATUS_PATH.parent.mkdir(parents=True, exist_ok=True)
tmp = STATUS_PATH.with_suffix(".tmp")
tmp.write_text(json.dumps(status, sort_keys=True) + "\n")
tmp.chmod(0o640)
ubuntu = pwd.getpwnam("ubuntu")
group = grp.getgrnam("ubuntu")
os.chown(tmp, ubuntu.pw_uid, group.gr_gid)
tmp.replace(STATUS_PATH)

print(json.dumps({
    "backup": backup.name,
    "kind": kind,
    "database_snapshots": checks,
    "checksums": "verified" if metadata.get("checksums") else "legacy-metadata",
    "source_archive": "readable",
    "deployment_manifest": "readable",
    "status": "artifacts-readable",
}, sort_keys=True))
