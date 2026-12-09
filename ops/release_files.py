"""Generate immutable release contents without copying local runtime secrets."""
from __future__ import annotations

import pathlib


def source_copy_command(*, source: pathlib.Path, release: pathlib.Path) -> list[str]:
    """Keep distribution examples but never copy private instance env files."""
    return [
        "rsync", "-a",
        "--exclude=.git", "--exclude=.github", "--exclude=docs",
        "--exclude=web/node_modules", "--exclude=/mcp-operator/",
        "--include=.env.example", "--exclude=.env", "--exclude=.env.*",
        str(source) + "/", str(release) + "/",
    ]
