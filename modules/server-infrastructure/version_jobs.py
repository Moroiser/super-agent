"""Shared native version-job state and locking; callers retain authorization and dispatch."""
from contextlib import contextmanager
from datetime import datetime, timezone
import fcntl
import json
import os
from pathlib import Path
import re
import tempfile

OID = re.compile(r"[0-9a-f]{40}")
VERSION = re.compile(r"\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?")
TAG = re.compile(r"v\d+\.\d+\.\d+")
JOB = re.compile(r"server-version-[0-9a-f]{12}")
PROJECT = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}")


def exact_revision(revision, *, kind="commit"):
    patterns = {"commit": OID, "version": VERSION, "tag": TAG}
    if kind not in patterns:
        raise ValueError("Unknown revision kind")
    return isinstance(revision, str) and bool(patterns[kind].fullmatch(revision))


@contextmanager
def exclusive(path):
    with path.open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise RuntimeError(f"Version operation already running ({path.name})") from error
        yield


def _validate_job(job):
    if not isinstance(job, str) or not JOB.fullmatch(job):
        raise ValueError("Invalid job ID")


def _validate_identity(job, project):
    _validate_job(job)
    if not isinstance(project, str) or not PROJECT.fullmatch(project) or JOB.fullmatch(project):
        raise ValueError("Invalid project ID")


def save(root, job, state, *, latest=True):
    project = state["project"]
    _validate_identity(job, project)
    if state.get("job") != job:
        raise ValueError("Job record identity mismatch")
    body = json.dumps(state, ensure_ascii=False) + "\n"
    for name in ((job, project) if latest else (job,)):
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=root, delete=False) as out:
            pending = Path(out.name)
            try:
                out.write(body)
                out.flush()
                os.fchmod(out.fileno(), 0o644)
                os.fsync(out.fileno())
                pending.replace(root / (name + ".json"))
            finally:
                pending.unlink(missing_ok=True)


def load_job(root, job):
    _validate_job(job)
    try:
        return json.loads((root / f"{job}.json").read_text())
    except FileNotFoundError:
        return {"job": job, "status": "not recorded"}


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def run_job(root, state, dispatch, *, emit=lambda state: None):
    """Run an already authorized operation under the existing native lock."""
    state = dict(state)
    job = state["job"]
    _validate_identity(job, state["project"])
    if state.get("status") != "running":
        raise ValueError("Expected a running job record")
    acquired = False
    try:
        with exclusive(root / "write.lock"):
            acquired = True
            save(root, job, state)
            try:
                emit(dict(state))
                state.update(status="succeeded", result=dispatch())
            except BaseException:
                state["status"] = "failed"
                raise
            finally:
                state["finished_at"] = now()
                save(root, job, state)
    except RuntimeError:
        if not acquired:
            state.update(status="busy", finished_at=now())
            save(root, job, state, latest=False)
        raise
    return state
