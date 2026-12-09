#!/usr/bin/env python3
"""Write a small, non-sensitive host status snapshot from the canonical runtime manifest."""
from __future__ import annotations

import argparse
import datetime
import grp
import json
import os
import pathlib
import pwd
import shutil
import ssl
import subprocess
import sys
import tempfile
import urllib.request

from runtime_registration import registration_snapshot, load_runtime_catalog
from .storage_usage import directory_size
from .ai_usage import ai_usage_snapshot
from .ai_usage_history import snapshot as usage_history_snapshot
from .git_repos import git_workspace_snapshot
from .site_diagnostics import clock_check, publication_snapshot

STORAGE_REFRESH_SECONDS = 3600


def load_runtime(config_dir) -> dict:
    value = load_runtime_catalog(config_dir)
    if value.get("schema_version") != 1:
        raise RuntimeError("unsupported runtime manifest schema")
    for key in ("services", "timers", "storage_targets"):
        if not isinstance(value.get(key), list):
            raise RuntimeError(f"runtime manifest missing {key}")
    return value




def show(unit: str, properties: list[str]) -> dict[str, str]:
    command = ["systemctl", "show", unit]
    for prop in properties:
        command += ["-p", prop]
    completed = subprocess.run(
        command,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=False,
        timeout=8,
    )
    if completed.returncode != 0:
        return {}
    result: dict[str, str] = {}
    for line in completed.stdout.splitlines():
        if "=" in line:
            key, value = line.split("=", 1)
            result[key] = value
    return result


def user_show(unit: str, user: str, properties: list[str]) -> dict[str, str]:
    command = ["systemctl", "--user", f"--machine={user}@.host", "show", unit]
    for prop in properties:
        command += ["-p", prop]
    completed = subprocess.run(
        command,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=False,
        timeout=8,
    )
    if completed.returncode != 0:
        return {}
    result: dict[str, str] = {}
    for line in completed.stdout.splitlines():
        if "=" in line:
            key, value = line.split("=", 1)
            result[key] = value
    return result


def integer(value: str | None) -> int | None:
    try:
        number = int(value or "")
        return number if number >= 0 else None
    except ValueError:
        return None


def timer_next(unit: str, fallback: str | None) -> str | None:
    if fallback:
        return fallback
    completed = subprocess.run(
        ["systemctl", "list-timers", unit, "--all", "--no-legend", "--no-pager"],
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=False,
        timeout=8,
    )
    line = completed.stdout.strip().splitlines()
    if completed.returncode != 0 or not line:
        return None
    parts = line[0].split()
    return " ".join(parts[:4]) if len(parts) >= 4 and parts[0] != "-" else None


def previous_payload(status) -> dict:
    try:
        value = json.loads(status.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError, TypeError):
        return {}


def read_json(path: pathlib.Path) -> dict:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError, TypeError):
        return {}


def curl_check(spec: dict) -> dict:
    command = ["curl", "-ksS", "--max-time", "5", "-w", "\n%{http_code}"]
    if spec.get("resolve"):
        command += ["--resolve", spec["resolve"]]
    if spec.get("user_agent"):
        command += ["-A", spec["user_agent"]]
    command.append(spec["url"])
    completed = subprocess.run(
        command, text=True, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        check=False, timeout=8,
    )
    body = completed.stdout
    code = 0
    if "\n" in body:
        payload, raw_code = body.rsplit("\n", 1)
        try:
            code = int(raw_code.strip())
        except ValueError:
            code = 0
    else:
        payload = body
    accepted = {int(value) for value in spec.get("expected_status", [200])}
    healthy = completed.returncode == 0 and code in accepted
    needle = spec.get("contains")
    if needle:
        healthy = healthy and needle in payload
    return {
        "id": spec["id"],
        "label": spec["label"],
        "ok": healthy,
        "detail": f"HTTP {code}" if code else "unreachable",
    }


def panel_check(runtime) -> dict:
    cp = runtime["control_plane"]
    try:
        port = pathlib.Path(cp["panel_port_file"]).read_text().strip()
        entry = pathlib.Path(cp["panel_path_file"]).read_text().strip()
        if not port.isdigit() or not entry.startswith("/"):
            raise ValueError("invalid panel endpoint")
        command = [
            "curl", "-kLsS", "-A",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/152 Safari/537.36",
            "-o", "/dev/null", "-w", "%{http_code}", "--max-time", "5",
            f"https://127.0.0.1:{port}{entry}",
        ]
        completed = subprocess.run(
            command, text=True, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            check=False, timeout=8,
        )
        code = int(completed.stdout.strip() or 0)
        return {"id":"bt-panel-login","label":"Host Panel Login","ok":completed.returncode == 0 and code == 200,"detail":f"HTTP {code}" if code else "unreachable"}
    except Exception:
        return {"id":"bt-panel-login","label":"Host Panel Login","ok":False,"detail":"unavailable"}


def certificate_check(spec: dict) -> dict:
    try:
        info = ssl._ssl._test_decode_cert(spec["path"])
        raw = info["notAfter"]
        expires = datetime.datetime.strptime(raw, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=datetime.timezone.utc)
        remaining = int((expires - datetime.datetime.now(datetime.timezone.utc)).total_seconds() // 86400)
        return {
            "id": spec["id"],
            "label": spec["label"],
            "ok": remaining >= int(spec.get("min_days", 14)),
            "detail": f"{remaining} 天",
            "expires_at": expires.isoformat(),
        }
    except Exception:
        return {"id":spec["id"],"label":spec["label"],"ok":False,"detail":"certificate unavailable"}


def storage_snapshot(prior: dict, runtime: dict) -> dict:
    previous = prior.get("storage") if isinstance(prior.get("storage"), dict) else {}
    measured_at = previous.get("measured_at")
    try:
        measured = datetime.datetime.fromisoformat(str(measured_at).replace("Z", "+00:00"))
        if measured.tzinfo is None:
            measured = measured.replace(tzinfo=datetime.timezone.utc)
        age = (datetime.datetime.now(datetime.timezone.utc) - measured).total_seconds()
    except (TypeError, ValueError):
        age = STORAGE_REFRESH_SECONDS + 1
    expected_ids = [row["id"] for row in runtime["storage_targets"]]
    previous_rows = previous.get("directories")
    previous_ids = [
        row.get("id") for row in previous_rows
        if isinstance(row, dict)
    ] if isinstance(previous_rows, list) else []
    if 0 <= age < STORAGE_REFRESH_SECONDS and previous_ids == expected_ids:
        return previous

    usage = shutil.disk_usage("/")
    directories = [
        {
            "id": row["id"],
            "label": row["label"],
            "bytes": directory_size(pathlib.Path(row["path"]), single_fs=row["id"] == "docker"),
        }
        for row in runtime["storage_targets"]
    ]
    return {
        "measured_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "root_total_bytes": usage.total,
        "root_used_bytes": usage.used,
        "root_free_bytes": usage.free,
        "root_used_percent": round(usage.used / usage.total * 100, 1) if usage.total else None,
        "directories": directories,
    }


def memory_snapshot() -> dict:
    values: dict[str, int] = {}
    try:
        for line in pathlib.Path("/proc/meminfo").read_text(encoding="utf-8").splitlines():
            key, raw = line.split(":", 1)
            if key in {"SwapTotal", "SwapFree"}:
                values[key] = int(raw.strip().split()[0]) * 1024
    except (OSError, ValueError, IndexError):
        pass
    total = values.get("SwapTotal")
    free = values.get("SwapFree")
    used = max(0, total - free) if total is not None and free is not None else None
    return {
        "swap_total_bytes": total,
        "swap_free_bytes": free,
        "swap_used_bytes": used,
        "swap_used_percent": round(used / total * 100, 1) if total and used is not None else 0,
    }


def base_row(spec: dict) -> dict:
    return {
        "id": spec["id"],
        "unit": spec.get("unit") or spec.get("container") or spec["id"],
        "label": spec["label"],
        "driver": spec["driver"],
        "owner": spec.get("owner"),
        "runtime": spec.get("runtime"),
        "visibility": spec.get("visibility"),
        "listen": spec.get("listen", []),
    }


def systemd_service(spec: dict, *, user: str | None = None) -> dict:
    props = [
        "LoadState", "ActiveState", "SubState", "Result", "MainPID",
        "MemoryCurrent", "NRestarts", "ActiveEnterTimestamp",
    ]
    row = user_show(spec["unit"], user, props) if user else show(spec["unit"], props)
    return {
        **base_row(spec),
        "load_state": row.get("LoadState") or "unknown",
        "active_state": row.get("ActiveState") or "unknown",
        "sub_state": row.get("SubState") or "unknown",
        "result": row.get("Result") or None,
        "main_pid": integer(row.get("MainPID")),
        "memory_bytes": integer(row.get("MemoryCurrent")),
        "restarts": integer(row.get("NRestarts")) or 0,
        "started_at": row.get("ActiveEnterTimestamp") or None,
    }


def docker_service(spec: dict) -> dict:
    container = spec["container"]
    completed = subprocess.run(
        ["docker", "inspect", container],
        text=True, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        check=False, timeout=8,
    )
    if completed.returncode != 0:
        return {
            **base_row(spec), "load_state": "not-found",
            "active_state": "inactive", "sub_state": "missing",
            "result": "missing", "main_pid": None, "memory_bytes": None,
            "restarts": 0, "started_at": None,
        }
    data = json.loads(completed.stdout)[0]
    state = data.get("State", {})
    health = (state.get("Health") or {}).get("Status")
    running = state.get("Status") == "running"
    healthy = running and health != "unhealthy"
    return {
        **base_row(spec),
        "load_state": "loaded",
        "active_state": "active" if healthy else "failed" if running else "inactive",
        "sub_state": health or state.get("Status") or "unknown",
        "result": None if healthy else state.get("Error") or state.get("Status"),
        "main_pid": integer(str(state.get("Pid") or "")),
        "memory_bytes": None,
        "restarts": integer(str(data.get("RestartCount") or 0)) or 0,
        "started_at": state.get("StartedAt") or None,
    }


def process_service(spec: dict) -> dict:
    pids: list[int] = []
    healthy = True
    memory_kib = 0
    for name, minimum in spec.get("required_processes", {}).items():
        completed = subprocess.run(
            ["pgrep", "-x", name],
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            check=False,
            timeout=5,
        )
        found = [int(value) for value in completed.stdout.split() if value.isdigit()]
        if len(found) < int(minimum):
            healthy = False
        pids.extend(found)
    probe_url = spec.get("probe_url")
    if healthy and probe_url:
        try:
            with urllib.request.urlopen(probe_url, timeout=1) as response:
                healthy = 200 <= response.status < 500
        except Exception:
            healthy = False
    if pids:
        completed = subprocess.run(
            ["ps", "-o", "rss=", "-p", ",".join(str(pid) for pid in pids)],
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            check=False,
            timeout=5,
        )
        for value in completed.stdout.split():
            try:
                memory_kib += int(value)
            except ValueError:
                pass
    return {
        **base_row(spec),
        "load_state": "loaded",
        "active_state": "active" if healthy else "inactive",
        "sub_state": "running" if healthy else "stopped",
        "result": None,
        "main_pid": pids[0] if pids else None,
        "memory_bytes": memory_kib * 1024 if memory_kib else None,
        "restarts": 0,
        "started_at": None,
    }


def write_snapshot(path, value, owner=None, group=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
        tmp = pathlib.Path(stream.name)
        try:
            stream.write(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n")
            stream.flush()
            os.fchmod(stream.fileno(), 0o640)
            if owner is not None or group is not None:
                os.fchown(stream.fileno(), pwd.getpwnam(owner).pw_uid if owner else -1, grp.getgrnam(group).gr_gid if group else -1)
            os.fsync(stream.fileno())
            tmp.replace(path)
        finally:
            tmp.unlink(missing_ok=True)


def collect(config_dir, state_dir, *, backup_root, day_offset_hours=0, owner=None, group=None):
    config_dir = pathlib.Path(config_dir).resolve()
    state_dir = pathlib.Path(state_dir).resolve()
    runtime = load_runtime(config_dir)
    runtime.setdefault("control_plane", {})
    status = state_dir / "status/system-status.json"
    history_path = status.with_name("ai-usage-history.json")
    service_rows = []
    for spec in runtime["services"]:
        driver = spec["driver"]
        if driver == "systemd":
            service_rows.append(systemd_service(spec))
        elif driver == "user-systemd":
            service_rows.append(systemd_service(spec, user=spec.get("user", owner or pwd.getpwuid(os.getuid()).pw_name)))
        elif driver == "process":
            service_rows.append(process_service(spec))
        elif driver == "docker":
            service_rows.append(docker_service(spec))
        else:
            raise RuntimeError(f"unknown service driver: {driver}")

    timer_rows = []
    for spec in runtime["timers"]:
        row = show(
            spec["unit"],
            [
                "LoadState", "ActiveState", "SubState", "UnitFileState",
                "LastTriggerUSec", "NextElapseUSecRealtime",
            ],
        )
        timer_rows.append(
            {
                "id": spec["id"],
                "unit": spec.get("unit") or spec.get("container") or spec["id"],
                "label": spec["label"],
                "load_state": row.get("LoadState") or "unknown",
                "active_state": row.get("ActiveState") or "unknown",
                "sub_state": row.get("SubState") or "unknown",
                "enabled": row.get("UnitFileState") or "unknown",
                "last_trigger": row.get("LastTriggerUSec") or None,
                "next_trigger": timer_next(spec["unit"], row.get("NextElapseUSecRealtime")),
                "lifecycle": spec["lifecycle"],
            }
        )

    checks = [curl_check(spec) for spec in runtime.get("probes", [])]
    if runtime["control_plane"].get("panel_port_file") and runtime["control_plane"].get("panel_path_file"):
        checks.append(panel_check(runtime))
    checks.append(clock_check())
    certificates = [certificate_check(spec) for spec in runtime.get("certificates", [])]

    prior = previous_payload(status)
    payload = {
        "schema_version": 2,
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "control_plane": runtime["control_plane"],
        "services": service_rows,
        "timers": timer_rows,
        "checks": checks,
        "hot_publications": publication_snapshot(runtime.get("ai_usage_sources", [])),
        "certificates": certificates,
        "infra_backup": read_json(state_dir / "status/backup-status.json"),
        "runtime_registration": registration_snapshot(runtime),
        "ai_usage": ai_usage_snapshot(runtime.get("ai_usage_sources", [])),
        "git_workspaces": git_workspace_snapshot(config_dir / "project-registry.json"),
        "memory": memory_snapshot(),
        "storage": storage_snapshot(prior, runtime),
    }

    try:
        history = usage_history_snapshot(runtime.get("ai_usage_sources", []), previous=read_json(history_path), backup_root=backup_root, day_offset_hours=day_offset_hours)
        write_snapshot(history_path, history, owner, group)
        payload["ai_usage_history"] = {"generated_at": history["generated_at"]}
    except Exception as error:
        # An unavailable history snapshot must not block other host status reporting.
        print(f"AI usage history unavailable: {type(error).__name__}", file=sys.stderr)
        prior_history = (prior or {}).get("ai_usage_history")
        if prior_history:
            payload["ai_usage_history"] = prior_history
    write_snapshot(status, payload, owner, group)
    return payload



def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config-dir", type=pathlib.Path, required=True)
    parser.add_argument("--state-dir", type=pathlib.Path, required=True)
    parser.add_argument("--backup-root", type=pathlib.Path, required=True)
    parser.add_argument("--day-offset-hours", type=float, default=0)
    parser.add_argument("--owner")
    parser.add_argument("--group")
    args = parser.parse_args()
    collect(args.config_dir, args.state_dir, backup_root=args.backup_root,
            day_offset_hours=args.day_offset_hours, owner=args.owner, group=args.group)


if __name__ == "__main__":
    main()
