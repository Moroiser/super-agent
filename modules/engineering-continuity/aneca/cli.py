#!/usr/bin/env python3
"""Shared task checkpoints for authorized operators on this host."""
import argparse
from contextlib import contextmanager
try:
    import fcntl
except ImportError:  # Windows
    fcntl = None
    import msvcrt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from datetime import datetime, timezone
from uuid import uuid4

from . import SCHEMA_VERSION, SLUG, advance, begin, reserve, write_record
ROOT = None
STATE = None
ID = re.compile(r"work-[a-f0-9]{12}")
SHA = re.compile(r"[a-f0-9]{40}")
JOB = re.compile(r"server-version-[a-f0-9]{12}")
VIA = ("ssh", "codex", "mcp", "dsh")




@contextmanager
def _exclusive_lock(fh):
    """Cross-platform exclusive file lock (fcntl on POSIX, msvcrt on Windows)."""
    if fcntl is not None:
        fcntl.flock(fh, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(fh, fcntl.LOCK_UN)
    else:
        fh.seek(0)
        msvcrt.locking(fh.fileno(), msvcrt.LK_LOCK, 1)
        try:
            yield
        finally:
            fh.seek(0)
            msvcrt.locking(fh.fileno(), msvcrt.LK_UNLCK, 1)


def clean(text):
    value = " ".join(text.split())
    if not value or len(value) > 500:
        raise ValueError("Use a short checkpoint of 1–500 characters")
    return value


def time_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def projects():
    registry = json.loads((ROOT / "config/project-registry.json").read_text())
    return {p["id"]: p for p in registry["projects"]}


def git(repo, *args):
    result = subprocess.run(
        ["git", "-c", f"safe.directory={repo}", "-C", str(repo), *args],
        capture_output=True, text=True, check=True, timeout=8,
        env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"},
    )
    return result.stdout.strip()


def worktree(repo, requested):
    if not repo:
        raise ValueError("This project has no registered Git repository")
    canonical = Path(repo).resolve(strict=True)
    path = Path(requested).resolve(strict=True)
    if path == canonical or Path(git(path, "rev-parse", "--show-toplevel")) != path:
        raise ValueError("Use a separate worktree root")
    if git(path, "rev-parse", "--path-format=absolute", "--git-common-dir") != git(
        canonical, "rev-parse", "--path-format=absolute", "--git-common-dir"
    ):
        raise ValueError("The worktree belongs to a different repository")
    branch = git(path, "branch", "--show-current")
    if not branch:
        raise ValueError("Use a named branch when registering a worktree")
    return {"path": str(path), "branch": branch, "base_sha": git(path, "rev-parse", "HEAD")}


def events(id):
    if not ID.fullmatch(id):
        raise ValueError("Invalid handoff ID")
    try:
        return json.loads((STATE / f"{id}.json").read_text())["events"]
    except FileNotFoundError as error:
        raise ValueError(f"No handoff found for {id}") from error


def latest():
    return [
        events(path.stem)[-1] for path in STATE.iterdir()
        if path.suffix == ".json" and ID.fullmatch(path.stem)
    ]



def live_worktree_alerts(registry, project=None):
    """Derive unresolved shared-worktree state from Git, not handoff notes."""
    alerts = []
    for id, item in registry.items():
        if project and id != project:
            continue
        if item.get("git", {}).get("workspace_mode") != "shared-worktree":
            continue
        repo = item.get("repo")
        if not repo or not Path(repo).is_dir():
            continue
        try:
            listing = git(repo, "worktree", "list", "--porcelain")
        except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
            alerts.append({"project": id, "state": "unknown", "reason": "git worktree inventory failed"})
            continue
        for block in listing.split("\n\n"):
            entries = dict(line.split(" ", 1) for line in block.splitlines()
                           if line.startswith(("worktree ", "branch ")))
            path = entries.get("worktree")
            if not path or Path(path) == Path(repo):
                continue
            branch = entries.get("branch", "").removeprefix("refs/heads/")
            alert = {"project": id, "branch": branch, "path": path}
            try:
                changes = len(git(path, "status", "--porcelain=v1", "--untracked-files=normal").splitlines())
                behind_ahead = git(path, "rev-list", "--left-right", "--count", "main...HEAD").split()
                ahead = int(behind_ahead[1])
            except (OSError, ValueError, IndexError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
                alerts.append({**alert, "state": "unknown", "reason": "git status unavailable"})
                continue
            if changes or ahead:
                alerts.append({**alert, "state": "pending", "changed_files": changes,
                               "unmerged_commits": ahead})
    return alerts

def status(project=None, registry=None):
    registry = projects() if registry is None else registry
    if project and project not in registry:
        raise ValueError("Unknown project")
    rows = sorted(
        (row for row in latest() if not project or row["project"] == project),
        key=lambda row: row["updated_at"], reverse=True,
    )
    return {"open": [r for r in rows if r["state"] != "done"],
            "recent_done": [r for r in rows if r["state"] == "done"][:6],
            "worktree_alerts": live_worktree_alerts(registry, project)}


def workflow_index():
    """Return bounded navigation, not a second copy of the workflow rules."""
    path = ROOT / "docs/WORKFLOWS.md"
    info = {"file": str(path), "status": "unavailable", "items": []}
    try:
        raw = path.read_bytes()
        lines = raw.decode("utf-8").splitlines()
    except (OSError, UnicodeError):
        return info

    headings = [i for i, line in enumerate(lines) if line.startswith("## ")]
    review = re.search(r"^核查基线：(\d{4}-\d{2}-\d{2})", "\n".join(lines[:10]), re.M)
    seen = set()
    items = []
    for start, end in zip(headings, headings[1:] + [len(lines)]):
        heading = lines[start]
        if " | " not in heading:
            continue
        topic, label = heading[3:].split(" | ", 1)
        scope = next((s.removeprefix("- 适用：") for s in lines[start + 1:end]
                      if s.startswith("- 适用：")), "")
        if not SLUG.fullmatch(topic) or topic in seen or not label.strip() or not scope:
            return {**info, "status": "invalid"}
        seen.add(topic)
        items.append({"id": topic, "label": label, "scope": scope,
                      "start_line": start + 1, "end_line": end})
    if not items or not review:
        return {**info, "status": "invalid"}
    return {**info, "status": "available", "last_reviewed": review.group(1),
            "revision": hashlib.sha256(raw).hexdigest()[:12],
            "command": "server-ops context --topic <id>",
            "audit_command": "server-ops context --audit",
            "items": items}


def workflow_section(topic_id):
    """Return one workflow topic by stable ID, avoiding line-number drift."""
    nav = workflow_index()
    if nav.get("status") != "available":
        raise ValueError(f"Workflow navigation unavailable ({nav.get('status')})")
    target = next((item for item in nav["items"] if item["id"] == topic_id), None)
    if not target:
        valid = ", ".join(item["id"] for item in nav["items"])
        raise ValueError(f"Unknown workflow topic '{topic_id}'. Available: {valid}")
    lines = (ROOT / "docs/WORKFLOWS.md").read_text(encoding="utf-8").splitlines()
    first_h2 = next((i for i, l in enumerate(lines) if l.startswith("## ")), len(lines))
    global_rules = "\n".join(lines[:first_h2]).strip()
    content = "\n".join(lines[target["start_line"] - 1:target["end_line"]]).strip()
    maint_start = next((i for i, l in enumerate(lines) if l.strip() == "## 维护与验收"), None)
    maintenance = "\n".join(lines[maint_start:]).strip() if maint_start is not None else ""
    return {
        "schema_version": SCHEMA_VERSION,
        "file": nav["file"],
        "last_reviewed": nav["last_reviewed"],
        "revision": nav["revision"],
        "global_rules": global_rules,
        "topic": target,
        "content": content,
        "maintenance": maintenance,
    }


def workflow_audit(today=None, max_age_days=30, max_topic_lines=12, active_hours=48, paused_days=7):
    """Read-only hygiene audit for workflow baseline freshness, bloat, inactive refs, and stale handoffs."""
    now = today or datetime.now(timezone.utc)
    if not isinstance(now, datetime):
        now = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)
    elif now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    nav = workflow_index()
    findings = {
        "schema_version": SCHEMA_VERSION,
        "checked_at": now.isoformat(timespec="seconds"),
        "workflow_status": nav.get("status"),
        "last_reviewed": nav.get("last_reviewed"),
        "baseline_age_days": None,
        "stale_baseline": False,
        "oversized_topics": [],
        "inactive_project_refs": [],
        "stale_handoffs": [],
    }

    if nav.get("status") == "available":
        rev_dt = datetime.strptime(nav["last_reviewed"], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        age_days = max(0, (now.date() - rev_dt.date()).days)
        findings["baseline_age_days"] = age_days
        findings["stale_baseline"] = age_days > max_age_days

        lines = (ROOT / "docs/WORKFLOWS.md").read_text(encoding="utf-8").splitlines()
        inactive_ids = []
        try:
            for pid, item in projects().items():
                if item.get("lifecycle") == "retired" or item.get("status") == "offline":
                    inactive_ids.append((pid, item.get("status") or item.get("lifecycle")))
        except OSError:
            inactive_ids = []

        qualifier_re = re.compile(r"(已下线|已停用|离线|历史|退役|retired|offline)")
        for item in nav["items"]:
            region = [l for l in lines[item["start_line"] - 1:item["end_line"]] if l.strip()]
            if len(region) > max_topic_lines:
                findings["oversized_topics"].append({"id": item["id"], "lines": len(region), "limit": max_topic_lines})
            section_text = "\n".join(region)
            for pid, pstate in inactive_ids:
                for sent in re.split(r"[。；\n]", section_text):
                    if re.search(rf"(?<![a-zA-Z0-9_-]){re.escape(pid)}(?![a-zA-Z0-9_-])", sent):
                        if not qualifier_re.search(sent):
                            findings["inactive_project_refs"].append({
                                "topic": item["id"], "project": pid, "state": pstate,
                                "excerpt": sent.strip()[:120],
                            })

    try:
        open_rows = status().get("open", [])
    except OSError:
        open_rows = []
    for row in open_rows:
        ts = row.get("updated_at") or row.get("started_at")
        if not ts:
            continue
        try:
            updated = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        except ValueError:
            continue
        age_h = (now - updated).total_seconds() / 3600.0
        state = row.get("state")
        if (state == "active" and age_h > active_hours) or (state == "paused" and age_h > paused_days * 24):
            findings["stale_handoffs"].append({
                "id": row.get("id"),
                "project": row.get("project"),
                "scope": row.get("scope"),
                "state": state,
                "age_hours": round(age_h, 1),
                "updated_at": ts,
            })

    has_issues = (
        findings["workflow_status"] != "available"
        or findings["stale_baseline"]
        or bool(findings["oversized_topics"])
        or bool(findings["inactive_project_refs"])
        or bool(findings["stale_handoffs"])
    )
    findings["status"] = "attention" if has_issues else "ok"
    return findings


def context(project=None, resolved=False):
    registry = projects()
    state = status(project, registry)
    guide = ROOT / "AGENTS.md"
    heading, _, body = guide.read_text(encoding="utf-8").partition("\n")
    intro, separator, _ = body.lstrip().partition("\n## ")
    if not heading.startswith("# ") or not intro.strip() or not separator:
        raise ValueError(f"Shared startup rules missing from {guide}")

    def visible(row):
        return row if resolved else {key: value for key, value in row.items()
                                     if key not in ("worktree", "path")}

    return {
        "schema_version": SCHEMA_VERSION,
        "guide": {"file": str(guide), "command": "server-ops guide",
                  "instructions": intro.strip(), "workflows": workflow_index()},
        "projects": [
            {"id": id, "label": item.get("label", id), "lifecycle": item.get("lifecycle", "active"),
             **({"repo": item.get("repo")} if resolved else {})}
            for id, item in registry.items() if not project or id == project
        ],
        "handoff": {"open_count": len(state["open"]),
                    "open": [visible(row) for row in state["open"][:12]],
                    "recent_done": [visible(row) for row in state["recent_done"]]},
        "worktree_alerts": [visible(row) for row in state["worktree_alerts"]],
        "lookup": {"handoff": "server-ops handoff show <ID>",
                   "all_open": "server-ops handoff status [project]",
                   "versions": "server-ops version status [project]"},
    }


def save(row, history):
    def prepare(fd):
        os.fchmod(fd, 0o640)
        os.fchown(fd, -1, STATE.stat().st_gid)
    write_record(STATE / (row["id"] + ".json"), row, history, prepare=prepare)


def check_reservation(project, scope, workspace, current=None):
    reserve(latest(), project, scope, workspace, current)


def start(args):
    item = projects().get(args.project)
    if not item or item.get("lifecycle") == "retired":
        raise ValueError("Unknown or retired project")
    if not SLUG.fullmatch(args.scope):
        raise ValueError("Scope must be a short lowercase name such as community, or all")
    workspace = worktree(item.get("repo"), args.worktree) if args.worktree else None
    check_reservation(args.project, args.scope, workspace)
    return begin(args.project, args.scope, workspace, "work-" + uuid4().hex[:12], time_now())


def update(args, history):
    row = advance(history[-1], args.revision, args.action)
    if args.worktree:
        if args.action not in ("update", "resume"):
            raise ValueError("A worktree can be attached while updating or resuming")
        row["worktree"] = worktree(projects()[row["project"]].get("repo"), args.worktree)
        check_reservation(row["project"], row["scope"], row["worktree"], row["id"])
    return row


def main(argv=None):
    parser = argparse.ArgumentParser(
        description=__doc__,
        epilog="Direct invocation requires: --root <INSTANCE_ROOT> --state <STATE_DIR>",
    )
    sub = parser.add_subparsers(dest="action", required=True)
    overview = sub.add_parser("context")
    overview.add_argument("project", nargs="?")
    overview.add_argument("--resolved", action="store_true")
    overview.add_argument("--topic")
    overview.add_argument("--audit", action="store_true")
    sub.add_parser("status").add_argument("project", nargs="?")
    sub.add_parser("show").add_argument("id")
    for action in ("start", "update", "pause", "resume", "finish"):
        command = sub.add_parser(action)
        if action == "start":
            command.add_argument("project")
            command.add_argument("scope", nargs="?", default="all")
        else:
            command.add_argument("id")
            command.add_argument("revision", type=int)
        command.add_argument("--worktree")
        command.add_argument("--note", required=True, type=clean)
        command.add_argument("--next", type=clean)
        command.add_argument("--commit")
        command.add_argument("--job")
        command.add_argument("--via", choices=VIA, default="ssh")
    args = parser.parse_args(argv)

    if args.action == "context":
        if args.audit:
            return workflow_audit()
        if args.topic:
            return workflow_section(args.topic)
        return context(args.project, args.resolved)
    if args.action == "status":
        return status(args.project)
    if args.action == "show":
        history = events(args.id)
        return {"current": history[-1], "history": history}
    if hasattr(os, "geteuid") and os.geteuid() != 0:
        raise PermissionError("Use sudo for handoff writes")
    with (STATE / "write.lock").open("a+") as lock, _exclusive_lock(lock):
        history = [] if args.action == "start" else events(args.id)
        row = start(args) if args.action == "start" else update(args, history)
        if args.commit:
            if not SHA.fullmatch(args.commit):
                raise ValueError("Use a full Git commit SHA")
            repo = projects()[row["project"]].get("repo")
            if repo:
                git(Path(repo).resolve(), "cat-file", "-e", args.commit + "^{commit}")
            row["commit"] = args.commit
        if args.job:
            if not JOB.fullmatch(args.job):
                raise ValueError("Use the version workflow job ID")
            row["job"] = args.job
        if args.next is not None:
            row["next"] = args.next
        if args.action == "finish":
            row.pop("next", None)
        row.update(action=args.action, note=args.note, via=args.via,
                   actor=os.environ.get("SUDO_USER", "root"), updated_at=time_now())
        save(row, history)
        return row


def run(*, root, state, argv=None):
    """Native launcher supplies instance paths, not untrusted action arguments.

    This is a single-invocation CLI, not a service or an authorization layer.
    Preserve existing OS identities, state directory ownership and write lock.
    """
    global ROOT, STATE
    previous = ROOT, STATE
    try:
        ROOT = Path(root).resolve(strict=True)
        STATE = Path(state).resolve(strict=True)
        if not ROOT.is_dir() or not STATE.is_dir():
            raise ValueError("Instance root and state must be existing directories")
        print(json.dumps(main(argv), ensure_ascii=False))
        return 0
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        print(str(error), file=sys.stderr)
        return 1
    finally:
        ROOT, STATE = previous


if __name__ == "__main__":
    # Direct use by the operator. A privileged native wrapper calls run()
    # with its trusted paths and forwards only action arguments.
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--root", type=Path)
    parser.add_argument("--state", type=Path)
    instance, action = parser.parse_known_args()
    if instance.root is None or instance.state is None:
        if any(flag in ("-h", "--help") for flag in action):
            main(action)
            sys.exit(0)
        parser.error("the following arguments are required: --root, --state")
    sys.exit(run(root=instance.root, state=instance.state, argv=action))
