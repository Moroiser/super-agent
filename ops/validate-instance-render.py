#!/usr/bin/env python3
"""Validate portable Core instance template rendering in an isolated temp copy."""
from __future__ import annotations

import os
import pathlib
import shutil
import subprocess
import sys
import tempfile

REPO = pathlib.Path(__file__).resolve().parents[1]
EXPECTED = (
    "ops/nginx.conf",
    "ops/super-agent-site.service",
    "ops/super-agent-backup-daily.service",
    "ops/super-agent-backup-verify.service",
)


def main() -> int:
    with tempfile.TemporaryDirectory(prefix="sa-render-check-") as tmp:
        work = pathlib.Path(tmp) / "repo"
        shutil.copytree(REPO / "ops", work / "ops")
        env = {
            **os.environ,
            "SUPER_AGENT_INSTANCE_ENV": "/nonexistent/instance.env",
            "SUPER_AGENT_PUBLIC_ORIGIN": "https://www.example.org",
            "SUPER_AGENT_BASE": "/srv/super-agent",
            "SUPER_AGENT_SERVICE_USER": "super-agent",
            "SUPER_AGENT_SERVICE_GROUP": "super-agent",
        }
        subprocess.run(
            [sys.executable, str(work / "ops" / "render-instance.py"), "--root", str(work)],
            check=True,
            env=env,
        )
        for rel in EXPECTED:
            target = work / rel
            if not target.is_file() or "@@" in target.read_text(encoding="utf-8"):
                raise RuntimeError(f"Invalid rendered template: {rel}")
    print("instance-render-ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
