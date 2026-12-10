"""Apply an optional deployer-owned instance overlay onto a staged release tree.

Keeps the public Super Agent repository completely free of private domain packs,
instance-specific Nginx extensions, and host adapters while letting deployers
compose their private overlay cleanly at release build time.
"""
from __future__ import annotations

import pathlib
import shutil

SKIP_DIRS = frozenset({".git", "__pycache__", "node_modules", ".venv"})


def apply_instance_overlay(overlay_root: pathlib.Path, release_root: pathlib.Path) -> list[str]:
    overlay = pathlib.Path(overlay_root)
    release = pathlib.Path(release_root).resolve()
    if overlay.is_symlink() or not overlay.is_dir():
        raise RuntimeError(f"SUPER_AGENT_INSTANCE_OVERLAY must be an existing directory: {overlay}")
    overlay_resolved = overlay.resolve()
    applied: list[str] = []
    for path in sorted(overlay_resolved.rglob("*")):
        rel = path.relative_to(overlay_resolved)
        if any(part in SKIP_DIRS for part in rel.parts):
            continue
        if path.is_symlink():
            raise RuntimeError(f"Refusing to copy symlink from instance overlay: {rel}")
        if path.is_dir():
            continue
        if not path.is_file():
            continue
        dest = (release / rel).resolve()
        if release not in dest.parents:
            raise RuntimeError(f"Unsafe instance overlay target path: {rel}")
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, dest)
        applied.append(rel.as_posix())
    return applied
