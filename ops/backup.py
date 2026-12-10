"""Create an online-consistent Super Agent backup with explicit lifecycle class."""
from __future__ import annotations

import argparse
import datetime
import fcntl
import grp
import json
import os
import pathlib
import pwd
import re
import shutil
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "modules/server-infrastructure"))
from backup_integrity import sha256, snapshot_sqlite

from operations_policy import load_operations_policy
from instance_config import BACKUP_ROOT, CURRENT, NGINX_SITE, SOURCE_REPO, STATE_ROOT, WEB_ROOT

STATUS_PATH = STATE_ROOT / "core/backup-status.json"
POLICY = load_operations_policy()
DAILY_RETENTION_DAYS = POLICY["backup"]["daily"]["retention_days"]
DAILY_RETENTION_COPIES = POLICY["backup"]["daily"]["max_copies"]
RELEASE_RETENTION_COPIES = POLICY["backup"]["release"]["max_copies"]
LEGACY_RETENTION_DAYS = POLICY["backup"]["legacy"]["retention_days"]
LEGACY_RETENTION_COPIES = POLICY["backup"]["legacy"]["max_copies"]
STAMP_RE = re.compile(r"^\d{8}T\d{6}Z$")


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--kind", choices=("daily", "release"), default="daily")
    return parser.parse_args()


def parse_stamp(value: str):
    try:
        return datetime.datetime.strptime(value, "%Y%m%dT%H%M%SZ").replace(
            tzinfo=datetime.timezone.utc
        )
    except ValueError:
        return None


def verified_backups(root: pathlib.Path):
    if not root.is_dir():
        return []
    return sorted(
        path for path in root.iterdir()
        if path.is_dir() and (path / "verified.json").is_file()
    )


def migrate_flat_backups():
    legacy = BACKUP_ROOT / "legacy"
    legacy.mkdir(parents=True, exist_ok=True)
    for path in list(BACKUP_ROOT.iterdir()):
        if not path.is_dir() or not STAMP_RE.fullmatch(path.name):
            continue
        destination = legacy / path.name
        if destination.exists():
            raise RuntimeError(f"Legacy backup collision: {destination}")
        path.rename(destination)


def prune_legacy(now):
    legacy = BACKUP_ROOT / "legacy"
    if not legacy.is_dir():
        return
    cutoff = now - datetime.timedelta(days=LEGACY_RETENTION_DAYS)
    retained = []
    for path in sorted(legacy.iterdir()):
        if not path.is_dir():
            continue
        created = parse_stamp(path.name)
        if created is not None and created < cutoff:
            shutil.rmtree(path)
        else:
            retained.append(path)
    for path in retained[:-LEGACY_RETENTION_COPIES]:
        shutil.rmtree(path)


def prune_current(kind: str, now):
    root = BACKUP_ROOT / kind
    backups = verified_backups(root)
    if kind == "daily":
        cutoff = now - datetime.timedelta(days=DAILY_RETENTION_DAYS)
        retained = []
        for path in backups:
            created = parse_stamp(path.name)
            if created is not None and created < cutoff:
                shutil.rmtree(path)
            else:
                retained.append(path)
        for path in retained[:-DAILY_RETENTION_COPIES]:
            shutil.rmtree(path)
    else:
        for path in backups[:-RELEASE_RETENTION_COPIES]:
            shutil.rmtree(path)


def retention_counts():
    return {
        "daily": len(verified_backups(BACKUP_ROOT / "daily")),
        "release": len(verified_backups(BACKUP_ROOT / "release")),
        "legacy": len([
            path for path in (BACKUP_ROOT / "legacy").iterdir()
            if path.is_dir()
        ]) if (BACKUP_ROOT / "legacy").is_dir() else 0,
    }


def write_status(*, target, stamp, kind, database_count):
    previous = {}
    if STATUS_PATH.is_file():
        try:
            previous = json.loads(STATUS_PATH.read_text(encoding="utf-8"))
        except Exception:
            previous = {}
    counts = retention_counts()
    status = {
        "backup_id": target.name,
        "backup_kind": kind,
        "created_at": stamp,
        "integrity": "ok",
        "database_count": database_count,
        "database_checks_ok": True,
        "cross_database_atomicity": False,
        "retained": counts["daily"] + counts["release"],
        "retained_daily": counts["daily"],
        "retained_release": counts["release"],
        "legacy_retained": counts["legacy"],
        "retention_daily_days": DAILY_RETENTION_DAYS,
        "retention_daily_copies": DAILY_RETENTION_COPIES,
        "retention_release_copies": RELEASE_RETENTION_COPIES,
        "verification_status": "backup-created",
        "verified_backup_id": previous.get("verified_backup_id"),
        "verified_at": previous.get("verified_at"),
        "verified_by_kind": previous.get("verified_by_kind", {}),
    }
    STATUS_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATUS_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(status, sort_keys=True) + "\n")
    tmp.chmod(0o640)
    ubuntu = pwd.getpwnam("ubuntu")
    group = grp.getgrnam("ubuntu")
    os.chown(tmp, ubuntu.pw_uid, group.gr_gid)
    tmp.replace(STATUS_PATH)


args = parse_args()
kind = args.kind
os.umask(0o077)
BACKUP_ROOT.mkdir(parents=True, exist_ok=True)

with open(BACKUP_ROOT / ".lock", "w") as lock:
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    now = datetime.datetime.now(datetime.timezone.utc)
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    migrate_flat_backups()
    prune_legacy(now)

    kind_root = BACKUP_ROOT / kind
    kind_root.mkdir(parents=True, exist_ok=True)
    pending = kind_root / (".partial-" + stamp)
    target = kind_root / stamp
    if pending.exists() or target.exists():
        raise RuntimeError(f"Backup target already exists: {target}")
    pending.mkdir()
    try:
        databases = {
            "community.sqlite": STATE_ROOT / "core/community.sqlite",
        }
        for spec in os.environ.get("SUPER_AGENT_EXTRA_BACKUP_DBS", "").split(","):
            spec = spec.strip()
            if "=" in spec:
                db_name, rel_path = spec.split("=", 1)
                if db_name.strip() and rel_path.strip():
                    databases[db_name.strip()] = STATE_ROOT / rel_path.strip()
        forum = STATE_ROOT / "core/main-community"
        if (forum / "community.sqlite").is_file():
            databases["main-community.sqlite"] = forum / "community.sqlite"
        database_checks = {}
        for name, source in databases.items():
            if not source.is_file():
                raise RuntimeError("Missing database: " + name)
            database_checks[name] = {
                "snapshot": "sqlite_online_backup",
                **snapshot_sqlite(source, pending / name, foreign_keys=True),
            }

        if (forum / "media").is_dir():
            shutil.copytree(forum / "media", pending / "main-community-media")

        media = STATE_ROOT / "core/media"
        if media.is_dir():
            shutil.copytree(media, pending / "media")

        subprocess.run(
            [
                "tar", "-czf", str(pending / "source-and-ops.tar.gz"),
                "--exclude=node_modules", "--exclude=dist", "--exclude=.git",
                "-C", str(CURRENT), ".",
            ],
            check=True,
        )
        if NGINX_SITE.is_file():
            shutil.copy2(NGINX_SITE, pending / "nginx.conf")
        else:
            (pending / "nginx.conf.missing").write_text("not installed\n")

        manifest = WEB_ROOT / "platform/deployment.json"
        if manifest.is_file():
            shutil.copy2(manifest, pending / "native-versions.json")
        else:
            (pending / "native-versions.json").write_text(
                json.dumps({"status": "missing at backup time"}) + "\n"
            )
        # Public product backups carry their own recovery contract. Owner-private
        # handoff/runbook material lives in the private operations repository and
        # must not be a dependency of a portable Super Agent release backup.
        shutil.copy2(
            SOURCE_REPO / "docs/SELF-HOSTING.md",
            pending / "recovery-readme.md",
        )

        private = pending / "private-config"
        private.mkdir(mode=0o700)
        for label, source in {
            "dsa-service.env": "/etc/super-agent/daily-stock-analysis/service.env",
            "dsa-runtime.env": str(STATE_ROOT / "apps/daily-stock-analysis/data/runtime.env"),
        }.items():
            file = pathlib.Path(source)
            if file.is_file():
                shutil.copyfile(file, private / label)
                (private / label).chmod(0o600)

        units = pending / "systemd"
        units.mkdir()
        for source in pathlib.Path("/etc/systemd/system").glob("super-agent-*"):
            if source.is_file():
                shutil.copy2(source, units / source.name)
            elif source.is_dir():
                shutil.copytree(source, units / source.name)

        checksums = {}
        for file in sorted(path for path in pending.rglob("*") if path.is_file()):
            checksums[str(file.relative_to(pending))] = sha256(file)

        (pending / "verified.json").write_text(
            json.dumps(
                {
                    "kind": kind,
                    "created_at": stamp,
                    "databases": list(databases),
                    "database_checks": database_checks,
                    "cross_database_atomicity": False,
                    "integrity": "ok",
                    "checksums": checksums,
                },
                sort_keys=True,
            ) + "\n"
        )
        pending.rename(target)
    except Exception:
        shutil.rmtree(pending, ignore_errors=True)
        raise

    prune_current(kind, now)
    write_status(
        target=target,
        stamp=stamp,
        kind=kind,
        database_count=len(databases),
    )

print(json.dumps({
    "backup": str(target),
    "kind": kind,
    "integrity": "ok",
    "retention": {
        "daily_days": DAILY_RETENTION_DAYS,
        "daily_copies": DAILY_RETENTION_COPIES,
        "release_copies": RELEASE_RETENTION_COPIES,
    },
}))
