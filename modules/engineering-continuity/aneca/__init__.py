"""Agent-neutral engineering continuity core; no host or client dependency."""
import json
import os
from pathlib import Path
import re
import tempfile

SCHEMA_VERSION = 1
SLUG = re.compile(r"[a-z0-9][a-z0-9-]{0,39}")
_TRANSITIONS = {
    "update": (("active",), "active"),
    "pause": (("active",), "paused"),
    "resume": (("paused",), "active"),
    "finish": (("active", "paused"), "done"),
}


def reserve(rows, project, scope, workspace, current=None):
    """Check reservations under the caller's native exclusive write lock."""
    for row in rows:
        if row["id"] == current or row["project"] != project or row["state"] == "done":
            continue
        overlaps = row["scope"] in (scope, "all") or scope == "all"
        same_path = workspace and workspace["path"] == (row["worktree"] or {}).get("path")
        if overlaps or same_path:
            raise ValueError(f"{row['id']} already covers this work (revision {row['revision']}, {row['state']})")


def begin(project, scope, workspace, task_id, started_at):
    if not SLUG.fullmatch(scope):
        raise ValueError("Scope must be a short lowercase name such as community, or all")
    return {"id": task_id, "project": project, "scope": scope, "state": "active",
            "revision": 1, "started_at": started_at, "worktree": workspace}


def advance(previous, revision, action):
    """Revision compare-and-swap and lifecycle validation; caller persists atomically."""
    if previous["revision"] != revision:
        raise ValueError(f"Handoff changed. Read revision {previous['revision']} before continuing")
    allowed, target = _TRANSITIONS[action]
    if previous["state"] not in allowed:
        raise ValueError(f"Cannot {action} a {previous['state']} handoff")
    return {**previous, "revision": revision + 1, "state": target}


def write_record(path, row, history, *, prepare=None):
    """Atomically replace one record. Caller owns locking and authorization.

    Optional prepare(fd) sets native ownership/mode before publication. No
    credentials, host paths, elevation or model/session APIs belong here.
    """
    path = Path(path)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as out:
        temp = Path(out.name)
        try:
            json.dump({"events": [*history, row]}, out, ensure_ascii=False)
            out.write("\n")
            if prepare:
                prepare(out.fileno())
            out.flush()
            os.fsync(out.fileno())
            out.close()
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)
