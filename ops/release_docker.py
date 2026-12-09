"""Isolated Docker Compose release image preparation and build admission checks.

Candidate images are built from the immutable release directory, NOT the
live /current symlink. A failed build must never switch production.
"""
from __future__ import annotations

import json
import pathlib
import re
import tempfile


def enforce_capacity(
    *,
    meminfo: str,
    free_bytes: int,
    min_available_mib: int,
    min_disk_gib: int,
) -> None:
    """Fail closed before a resource-intensive build touches live state."""
    match = re.search(r"^MemAvailable:\s+(\d+)\s+kB$", meminfo, re.MULTILINE)
    if match is None:
        raise RuntimeError("Cannot determine MemAvailable for release build")
    available_mib = int(match.group(1)) // 1024
    free_gib = free_bytes / (1024 ** 3)
    if available_mib < min_available_mib:
        raise RuntimeError(
            f"Refusing Docker release build: {available_mib} MiB MemAvailable; "
            f"minimum {min_available_mib} MiB (upgrade RAM or reduce workload)."
        )
    if free_gib < min_disk_gib:
        raise RuntimeError(
            f"Refusing Docker release build: {free_gib:.2f} GiB disk free; "
            f"minimum {min_disk_gib} GiB (extend disk or use documented cleanup)."
        )


def build_candidate_image(
    *,
    run,
    compose_file: pathlib.Path,
    release: pathlib.Path,
    base_image: str,
    revision: str,
) -> str:
    """Build a uniquely tagged candidate without changing current or local image.

    The second Compose file overrides only API image and build context; the
    canonical Compose file remains authoritative for every other setting.
    """
    if not re.fullmatch(r"[0-9a-f]{12,40}", revision):
        raise RuntimeError("Invalid release Git revision")
    if not base_image or "@" in base_image:
        raise RuntimeError("Docker Compose API image must use a mutable tag")
    if not (release / "server/Dockerfile").is_file():
        raise RuntimeError("Candidate release has no server/Dockerfile")
    if not compose_file.is_file():
        raise RuntimeError("Docker Compose project manifest is missing")

    tag = f"{base_image}-release-{revision[:12]}"
    content = {
        "services": {
            "api": {
                "image": tag,
                "build": {
                    "context": str(release.resolve(strict=True)),
                    "dockerfile": "server/Dockerfile",
                },
            },
        },
    }
    with tempfile.TemporaryDirectory(prefix="super-agent-release-build-") as directory:
        override = pathlib.Path(directory) / "candidate.json"
        override.write_text(json.dumps(content, indent=2) + "\n", encoding="utf-8")
        run([
            "docker", "compose",
            "-f", str(compose_file), "-f", str(override),
            "build", "api",
        ])
    return tag


def activate_prebuilt_api(*, run, compose, source_image: str, target_image: str) -> None:
    """Activate a prebuilt image, or restore the prior image, without building.

    Both activation and rollback use the same Compose operation to avoid
    diverging behavior when a release fails under memory pressure.
    """
    if not source_image or not target_image:
        raise RuntimeError("API source and target image names are required")
    run(["docker", "image", "tag", source_image, target_image])
    compose("up", "-d", "--no-deps", "--no-build", "--pull", "never", "--force-recreate", "api")


def running_api_image(*, output, compose_file: pathlib.Path) -> str:
    """Resolve the running Compose API image without assuming a container name."""
    container_id = output([
        "docker", "compose", "-f", str(compose_file), "ps", "-q", "api",
    ]).strip()
    if not container_id or "\n" in container_id:
        raise RuntimeError("Cannot identify exactly one running Compose API container")
    image = output([
        "docker", "inspect", "--format", "{{.Image}}", container_id,
    ]).strip()
    if not image:
        raise RuntimeError("Cannot read the running API image digest")
    return image
