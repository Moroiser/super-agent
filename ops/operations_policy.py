"""Load and validate owner-controlled Super Agent operations policy."""
from __future__ import annotations

import json
import os
import pathlib

POLICY_PATH = pathlib.Path(__file__).resolve().parents[1] / "config/operations-policy.json"
CONTROL_PATH = pathlib.Path(
    os.environ.get(
        "SERVER_INFRA_LIFECYCLE_SETTINGS",
        "/var/lib/server-infra/control/lifecycle-settings.json",
    )
).resolve()


def _positive_int(value, path: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise RuntimeError(f"Invalid operations policy: {path} must be a positive integer")
    return value


def _apply_runtime_overrides(policy: dict) -> dict:
    try:
        control = json.loads(CONTROL_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return policy
    if control.get("schema_version") != 1 or not isinstance(control.get("rules"), dict):
        return policy

    rules = control["rules"]
    mapping = {
        "super-agent-backup-daily": (
            policy["backup"]["daily"],
            {"retention_days": "retention_days", "max_copies": "max_copies"},
        ),
        "super-agent-backup-release": (
            policy["backup"]["release"],
            {"max_copies": "max_copies"},
        ),
        "super-agent-releases": (
            policy["release"],
            {"max_copies": "max_installed"},
        ),
        "daily-stock-analysis-update-snapshots": (
            policy.setdefault("maintenance", {}).setdefault("dsa_update", {}),
            {"max_copies": "max_snapshots"},
        ),
    }
    for rule_id, (target, fields) in mapping.items():
        override = rules.get(rule_id)
        if not isinstance(override, dict):
            continue
        for source_key, target_key in fields.items():
            if source_key in override:
                target[target_key] = override[source_key]
    return policy


def load_operations_policy() -> dict:
    try:
        policy = json.loads(POLICY_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise RuntimeError(f"Cannot read operations policy: {POLICY_PATH}") from error

    if policy.get("schema_version") != 1:
        raise RuntimeError("Unsupported operations policy schema_version")

    policy = _apply_runtime_overrides(policy)
    backup = policy.get("backup")
    release = policy.get("release")
    maintenance = policy.get("maintenance", {})
    if not isinstance(backup, dict) or not isinstance(release, dict):
        raise RuntimeError("Invalid operations policy: backup/release sections are required")
    if not isinstance(maintenance, dict):
        raise RuntimeError("Invalid operations policy: maintenance must be an object")

    for kind in ("daily", "release", "legacy"):
        if not isinstance(backup.get(kind), dict):
            raise RuntimeError(f"Invalid operations policy: backup.{kind} is required")

    _positive_int(backup["daily"].get("retention_days"), "backup.daily.retention_days")
    _positive_int(backup["daily"].get("max_copies"), "backup.daily.max_copies")
    _positive_int(backup["release"].get("max_copies"), "backup.release.max_copies")
    _positive_int(backup["legacy"].get("retention_days"), "backup.legacy.retention_days")
    _positive_int(backup["legacy"].get("max_copies"), "backup.legacy.max_copies")
    _positive_int(release.get("max_installed"), "release.max_installed")
    # These admission limits apply to expensive Docker image builds only.
    # Set reasonable defaults for older instance policies during migration.
    release.setdefault("min_build_mem_available_mib", 1536)
    release.setdefault("min_build_disk_free_gib", 8)
    _positive_int(
        release["min_build_mem_available_mib"], "release.min_build_mem_available_mib",
    )
    _positive_int(
        release["min_build_disk_free_gib"], "release.min_build_disk_free_gib",
    )
    dsa_update = maintenance.get("dsa_update", {})
    if dsa_update:
        if not isinstance(dsa_update, dict):
            raise RuntimeError("Invalid operations policy: maintenance.dsa_update must be an object")
        _positive_int(
            dsa_update.get("max_snapshots"),
            "maintenance.dsa_update.max_snapshots",
        )
    return policy
