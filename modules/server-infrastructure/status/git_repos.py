#!/usr/bin/env python3
"""Native, read-only Git inventory for server owner console.

No clones, fetch, remote calls, merging, new agent, or background process.
Reads only the existing project-registry manifest and local git metadata.
"""
import json
import subprocess
from pathlib import Path



def git(repository: Path, *args: str, timeout=4) -> str:
    result = subprocess.run(
        ["git", "--no-optional-locks", "-c", f"safe.directory={repository}", "-C", str(repository), *args],
        capture_output=True, text=True, timeout=timeout, check=False,
    )
    if result.returncode:
        raise RuntimeError(f"native git command failed: {args[0]}")
    return result.stdout.strip()


def git_workspace_snapshot(registry: Path) -> dict:
    project_data = json.loads(Path(registry).read_text(encoding="utf-8"))
    projects = []
    for project in project_data["projects"]:
        config = project.get("git") or {}
        if not config.get("enabled"):
            continue
        # Isolate malformed registrations before accessing the filesystem.
        missing = [name for obj, names in (
            (project, ("id", "repo", "label")),
            (config, ("workspace_mode", "integration", "remote_sync")),
        ) for name in names if not isinstance(obj.get(name), str) or not obj[name].strip()]
        if missing:
            projects.append({
                "id": project.get("id") or "unknown", "label": project.get("label") or "Unknown",
                "state": "invalid-config", "missing": missing,
            })
            continue
        repo = Path(project["repo"])
        entry = {
            "id": project["id"], "label": project["label"],
            "mode": config["workspace_mode"], "integration": config["integration"],
            "remote_policy": config["remote_sync"], "state": "unavailable",
        }
        try:
            if not repo.is_dir():
                raise FileNotFoundError("repo absent")
            entry["branch"] = git(repo, "branch", "--show-current")
            entry["commit"] = git(repo, "rev-parse", "--short=9", "HEAD")
            changes = git(repo, "status", "--porcelain=v1", "--untracked-files=normal")
            entry["changed_paths"] = len(changes.splitlines()) if changes else 0
            entry["remotes"] = git(repo, "remote").splitlines()
            entry["state"] = "modified" if changes else "clean"
            # Upstream revs only from local refs, with no network fetch.
            upstream = subprocess.run(
                ["git", "--no-optional-locks", "-c", f"safe.directory={repo}", "-C", str(repo),
                 "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"],
                capture_output=True, text=True, timeout=4,
            )
            if upstream.returncode == 0:
                entry["upstream"] = upstream.stdout.strip()
                divergence = git(repo, "rev-list", "--left-right", "--count", "HEAD...@{upstream}")
                parts = divergence.split()
                if len(parts) == 2:
                    entry["ahead"], entry["behind"] = [int(part) for part in parts]
        except (RuntimeError, OSError, subprocess.TimeoutExpired, ValueError):
            pass
        projects.append(entry)
    return {"projects": projects, "policy": "read-only,local-git-no-network"}


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("registry", type=Path)
    print(json.dumps(git_workspace_snapshot(parser.parse_args().registry), ensure_ascii=False))
