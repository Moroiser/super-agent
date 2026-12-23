"""Verify optional instance-repository lifecycle overrides do not change repository defaults."""
from __future__ import annotations

import json
import pathlib
import tempfile
from unittest import mock

import operations_policy as policy_module


with tempfile.TemporaryDirectory(prefix="super-agent-policy-override-") as directory:
    control = pathlib.Path(directory) / "lifecycle-settings.json"
    control.write_text(json.dumps({
        "schema_version": 1,
        "rules": {
            "super-agent-backup-daily": {"retention_days": 14, "max_copies": 10},
            "super-agent-backup-release": {"max_copies": 5},
            "super-agent-releases": {"max_copies": 4},
            "daily-stock-analysis-update-snapshots": {"max_copies": 3},
        },
    }))
    with mock.patch.object(policy_module, "CONTROL_PATH", control):
        policy = policy_module.load_operations_policy()
    assert policy["backup"]["daily"] == {"retention_days": 14, "max_copies": 10}
    assert policy["backup"]["release"]["max_copies"] == 5
    assert policy["release"]["max_installed"] == 4
    assert policy["release"]["min_build_mem_available_mib"] == 1536
    assert policy["release"]["min_build_disk_free_gib"] == 8
    assert policy["maintenance"]["dsa_update"]["max_snapshots"] == 3

    control.write_text("not-json")
    with mock.patch.object(policy_module, "CONTROL_PATH", control):
        fallback = policy_module.load_operations_policy()
    assert fallback["backup"]["daily"]["retention_days"] == 7
    assert fallback["release"]["max_installed"] == 3

print("PASS: operations policy runtime override")
