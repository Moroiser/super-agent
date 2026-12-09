"""Read-only ownership drift checks for Docker Compose workloads."""
from __future__ import annotations

import subprocess
import json
from pathlib import Path
from string import Template
from collections.abc import Callable

Runner = Callable[..., subprocess.CompletedProcess]


def load_runtime_catalog(config_dir: Path) -> dict:
    """Read runtime roles and resolve project-owned names from the registry."""
    runtime = json.loads((config_dir / "runtime.json").read_text(encoding="utf-8"))
    registry = json.loads((config_dir / "project-registry.json").read_text(encoding="utf-8"))
    labels = {p["id"]: p["label"] for p in registry["projects"]}
    for section in ("services", "timers", "probes"):
        for spec in runtime.get(section, []):
            label = spec.get("label")
            if isinstance(label, str) and label.startswith("${"):
                spec["label"] = Template(label).substitute(labels)
    for spec in runtime.get("ai_usage_sources", []):
        if "label" not in spec:
            spec["label"] = labels[spec["id"]]
    return runtime



def unregistered_compose_projects(config: dict, rows: list[tuple[str, str]]) -> dict[str, list[str]]:
    """Return Compose projects with no container represented in runtime.json.

    One registered container establishes the owner of its Compose project. Sibling worker/database
    containers remain under that project's native Compose lifecycle instead of being duplicated in
    the host manifest. Containers without a Compose project label are outside this check.
    """
    registered = {
        str(spec.get("container") or "")
        for spec in config.get("services", [])
        if spec.get("driver") == "docker" and spec.get("container")
    }
    projects: dict[str, list[str]] = {}
    covered: set[str] = set()
    for container, project in rows:
        name = str(container or "").strip()
        project_id = str(project or "").strip()
        if not project_id:
            continue
        projects.setdefault(project_id, []).append(name)
        if name in registered:
            covered.add(project_id)
    return {
        project: sorted(name for name in names if name)
        for project, names in sorted(projects.items())
        if project not in covered
    }


def registration_snapshot(config: dict, *, runner: Runner | None = None) -> dict:
    if config.get("control_plane", {}).get("container_runtime") != "docker":
        return {"ok": True, "enabled": False, "unregistered_projects": {}, "detail": "not enabled"}
    command = ["docker", "ps", "--format", '{{.Names}}\t{{.Label "com.docker.compose.project"}}']
    if runner is None:
        completed = subprocess.run(
            command,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
            timeout=8,
        )
    else:
        completed = runner(command, timeout=8)
    if completed.returncode != 0:
        detail = (completed.stderr or "docker ps unavailable").strip()[-240:]
        return {"ok": False, "enabled": True, "unregistered_projects": {}, "detail": detail}
    rows = []
    for line in completed.stdout.splitlines():
        name, _, project = line.partition("\t")
        rows.append((name.strip(), project.strip()))
    unknown = unregistered_compose_projects(config, rows)
    if not unknown:
        detail = "all running Compose projects have a registered owner"
    else:
        values = "; ".join(f"{project}=[{','.join(names)}]" for project, names in unknown.items())
        detail = "unregistered Compose project(s): " + values
    return {"ok": not unknown, "enabled": True, "unregistered_projects": unknown, "detail": detail}
