"""Prebuild must be isolated from the active release and reject unsafe capacity."""
from __future__ import annotations

import json
import pathlib
import tempfile
from unittest import mock

from release_docker import activate_prebuilt_api, build_candidate_image, enforce_capacity, running_api_image
from release_files import source_copy_command


with tempfile.TemporaryDirectory(prefix="sa-prebuild-test-") as td:
    root = pathlib.Path(td)
    releases = root / "releases"
    releases.mkdir()
    old = releases / "existing"
    old.mkdir()
    candidate = releases / "candidate"
    (candidate / "server").mkdir(parents=True)
    (candidate / "server/Dockerfile").write_text("FROM scratch\n")
    current = root / "current"
    current.symlink_to(old, target_is_directory=True)
    compose = root / "compose.yaml"
    compose.write_text("services:\n  api:\n    image: test/api:stable\n")
    seen = []

    def fake_run(args):
        assert args[:5] == [
            "docker", "compose", "-f", str(compose), "-f",
        ]
        assert args[-2:] == ["build", "api"]
        override = pathlib.Path(args[5])
        assert override.is_file()
        data = json.loads(override.read_text())
        assert data["services"]["api"]["build"]["context"] == str(candidate)
        assert data["services"]["api"]["image"] == "test/api:stable-release-abc123def456"
        assert current.resolve() == old
        seen.append(override)

    tag = build_candidate_image(
        run=fake_run, compose_file=compose, release=candidate,
        base_image="test/api:stable", revision="abc123def4567890",
    )
    assert tag == "test/api:stable-release-abc123def456"
    assert current.resolve() == old
    assert seen and all(not f.exists() for f in seen)

    def failed_build(args):
        fake_run(args)
        raise RuntimeError("build intentionally failed")

    try:
        build_candidate_image(
            run=failed_build, compose_file=compose, release=candidate,
            base_image="test/api:stable", revision="abc123def4567890",
        )
    except RuntimeError as err:
        assert "intentionally failed" in str(err)
    else:
        raise AssertionError("failed build did not propagate error")
    assert current.resolve() == old

# A published release must never inherit local runtime .env files.
with tempfile.TemporaryDirectory(prefix="sa-source-bundle-test-") as td:
    root = pathlib.Path(td)
    source = root / "source"
    destination = root / "release"
    (source / "server").mkdir(parents=True)
    (source / ".env").write_text("DUMMY_PRIVATE_TEST_ONLY=abc\n")
    (source / ".env.local").write_text("DUMMY_LOCAL_TEST_ONLY=abc\n")
    (source / ".env.example").write_text("EXAMPLE_CONFIG=placeholder\n")
    (source / "server/.env.production").write_text("DUMMY_APP_TEST_ONLY=abc\n")
    (source / "server/main.js").write_text("console.log('ok');\n")
    (source / "modules/server-infrastructure").mkdir(parents=True)
    (source / "modules/server-infrastructure/backup_integrity.py").write_text("# portable backup module\n")
    import subprocess
    subprocess.run(source_copy_command(source=source, release=destination), check=True)
    assert not (destination / ".env").exists()
    assert not (destination / ".env.local").exists()
    assert not (destination / "server/.env.production").exists()
    assert (destination / ".env.example").is_file()
    assert (destination / "server/main.js").is_file()
    assert (destination / "modules/server-infrastructure/backup_integrity.py").is_file()

# A portable Compose service name must determine the running container.
observed_commands = []


def container_lookup(cmd):
    observed_commands.append(cmd)
    if cmd == ["docker", "compose", "-f", "/tmp/compose.yml", "ps", "-q", "api"]:
        return "api-container-id"
    if cmd == ["docker", "inspect", "--format", "{{.Image}}", "api-container-id"]:
        return "sha256:old-runtime-image"
    raise AssertionError(f"Unexpected Docker query: {cmd}")


assert running_api_image(
    output=container_lookup, compose_file=pathlib.Path("/tmp/compose.yml"),
) == "sha256:old-runtime-image"
assert len(observed_commands) == 2

try:
    running_api_image(
        output=lambda cmd: "", compose_file=pathlib.Path("/tmp/compose.yml"),
    )
except RuntimeError:
    pass
else:
    raise AssertionError("Missing running API container was accepted")

# Image cutover is reversible without rebuilding while the old container remains.
state = {"tag_digest": "old-digest", "container_digest": "old-digest"}
images = {"old-digest": "old-digest", "new-digest": "new-digest"}


def fake_image_tag(command):
    assert command[:3] == ["docker", "image", "tag"]
    assert command[4] == "test/api:stable"
    state["tag_digest"] = images[command[3]]


def fake_compose_up(*args):
    assert args == ("up", "-d", "--no-deps", "--no-build", "--pull", "never", "--force-recreate", "api")
    state["container_digest"] = state["tag_digest"]


activate_prebuilt_api(
    run=fake_image_tag, compose=fake_compose_up,
    source_image="new-digest", target_image="test/api:stable",
)
assert state["container_digest"] == "new-digest"
activate_prebuilt_api(
    run=fake_image_tag, compose=fake_compose_up,
    source_image="old-digest", target_image="test/api:stable",
)
assert state["container_digest"] == "old-digest"

# Minimums come from operations policy; fake /proc/meminfo and disk availability.
enforce_capacity(
    meminfo="MemAvailable:     3145728 kB\nSwapFree:     0 kB\n",
    free_bytes=12 * 1024**3, min_available_mib=1536, min_disk_gib=8,
)
for meminfo, free in (
    ("MemAvailable:       819200 kB\nSwapFree: 0 kB\n", 12 * 1024**3),
    ("MemAvailable:      3145728 kB\nSwapFree: 0 kB\n", 6 * 1024**3),
):
    try:
        enforce_capacity(
            meminfo=meminfo, free_bytes=free,
            min_available_mib=1536, min_disk_gib=8,
        )
    except RuntimeError:
        pass
    else:
        raise AssertionError("unsafe build resources were not rejected")

# The public release runner must prebuild the candidate before it changes the
# production symlink. This is the critical ordering regression of Nov 11.
runner_source = pathlib.Path(__file__).with_name("deploy-release.py").read_text()
assert runner_source.index("build_candidate_image(") < runner_source.index("next_link.replace(CURRENT)")
assert 'compose("build", "api")' not in runner_source
print("PASS: prebuild isolated, admission guarded, published cutover ordering safe")
