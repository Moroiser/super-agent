"""Build, verify and atomically publish the reviewed Super Agent Git revision."""
import fcntl
import json
import os
import pathlib
import shutil
import subprocess
import time
import urllib.request

from operations_policy import load_operations_policy
from release_docker import activate_prebuilt_api, build_candidate_image, enforce_capacity, running_api_image
from instance_overlay import apply_instance_overlay
from release_files import source_copy_command
from instance_config import (
    BACKUP_ROOT,
    COMPOSE_FILE,
    INSTANCE_OVERLAY,
    CURRENT,
    MANAGE_NGINX,
    NGINX_BIN,
    NGINX_ENABLED,
    NGINX_SERVICE,
    NGINX_SITE,
    PUBLIC_HOST,
    PUBLIC_ORIGIN,
    PUBLIC_PORT,
    RELEASE_ROOT,
    RUNTIME_DRIVER,
    SERVICE_USER,
    SOURCE_REPO,
    WEB_BUILD_ENV,
)

SOURCE = SOURCE_REPO
RELEASES = RELEASE_ROOT

NGINX = NGINX_SITE
POLICY = load_operations_policy()
MAX_INSTALLED_RELEASES = POLICY["release"]["max_installed"]


def as_user(command, *, cwd=None, user=None, env=None):
    if not user:
        return command, cwd
    wrapped = [
        "systemd-run",
        "--quiet",
        "--wait",
        "--collect",
        "--pipe",
        f"--uid={user}",
    ]
    if cwd is not None:
        wrapped.append(f"--working-directory={cwd}")
    for key, value in (env or {}).items():
        wrapped.append(f"--setenv={key}={value}")
    return [*wrapped, *command], None


def run(command, *, cwd=None, user=None, env=None):
    command, cwd = as_user(command, cwd=cwd, user=user, env=env)
    child_env = None if user or env is None else {**os.environ, **env}
    subprocess.run(command, cwd=cwd, check=True, env=child_env)


def output(command, *, cwd=None, user=None):
    command, cwd = as_user(command, cwd=cwd, user=user)
    return subprocess.check_output(command, cwd=cwd, text=True).strip()


LEGACY_RUNTIME_UNITS = (
    "super-agent-site.service",
    "super-agent-daily-stock-analysis.service",
)


def compose(*args):
    if COMPOSE_FILE is None:
        raise RuntimeError("Compose file is not configured")
    run(["docker", "compose", "-f", str(COMPOSE_FILE), *args])


def health(url, attempts=20):
    for _ in range(attempts):
        try:
            with urllib.request.urlopen(url, timeout=4) as response:
                payload = json.load(response)
            if payload.get("success") and payload.get("database"):
                return
        except Exception:
            time.sleep(1)
    raise RuntimeError("Health check failed: " + url)


def public_health(attempts=12):
    # The API container is replaced atomically, but Nginx can still have one
    # in-flight upstream connection to the previous container. Treat a brief
    # 502/reset during that hand-off as a retryable readiness condition.
    command = [
        "curl", "--fail", "--silent", "--show-error", "--max-time", "8",
        "--resolve", f"{PUBLIC_HOST}:{PUBLIC_PORT}:127.0.0.1",
        f"{PUBLIC_ORIGIN}/api/v2/health",
    ]
    for _ in range(attempts):
        result = subprocess.run(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if result.returncode == 0:
            return
        time.sleep(1)
    raise RuntimeError("Public health check failed: " + PUBLIC_ORIGIN)


if os.geteuid() != 0:
    raise RuntimeError("Run this release command with sudo")
if not (SOURCE / ".git").is_dir():
    raise RuntimeError("Canonical Git repository is missing")
release_lock = pathlib.Path("/run/super-agent-deploy.lock").open("a")
try:
    fcntl.flock(release_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
except BlockingIOError as error:
    raise RuntimeError("Another release is already running") from error
if output(["git", "status", "--porcelain"], cwd=SOURCE, user=SERVICE_USER):
    raise RuntimeError("Canonical Git repository has uncommitted changes")
commit = output(["git", "rev-parse", "HEAD"], cwd=SOURCE, user=SERVICE_USER)
release = RELEASES / commit[:12]
if release.exists():
    raise RuntimeError("This revision is already installed: " + commit[:12])
if not CURRENT.is_symlink():
    raise RuntimeError("Current release pointer is not an atomic symlink")

# Refuse resource-intensive Docker builds before any source cleanup, release
# staging, backup or production pointer changes.
if RUNTIME_DRIVER == "docker-compose":
    enforce_capacity(
        meminfo=pathlib.Path("/proc/meminfo").read_text(),
        free_bytes=shutil.disk_usage(RELEASES.parent).free,
        min_available_mib=POLICY["release"]["min_build_mem_available_mib"],
        min_disk_gib=POLICY["release"]["min_build_disk_free_gib"],
    )

# dist/ is generated and ignored by Git. Remove it as root before the build so
# a prior manual/root build cannot leave ownership that blocks the configured service-user build.
web_dist = SOURCE / "web/dist"
if web_dist.is_symlink():
    raise RuntimeError("Refusing to remove symlinked web/dist")
if web_dist.exists():
    shutil.rmtree(web_dist)

pre_commands = [
    (SOURCE / "server", ["npm", "ci"]),
    (SOURCE / "web", ["npm", "ci"]),
]
if INSTANCE_OVERLAY is None:
    pre_commands.extend([
        (SOURCE / "server", ["npm", "run", "instance:check"]),
        (SOURCE / "server", ["npm", "test"]),
        # The organization graph adds a large G6 chunk. Keep the release build
        # deterministic instead of depending on Node's small host-derived heap.
        (SOURCE / "web", ["npm", "run", "build"]),
    ])
for directory, command in pre_commands:
    run(
        command,
        cwd=directory,
        user=SERVICE_USER,
        env={**WEB_BUILD_ENV, "NODE_OPTIONS": "--max-old-space-size=768"}
        if directory == SOURCE / "web" and command[-1] == "build"
        else None,
    )

RELEASES.mkdir(parents=True, exist_ok=True)
release.mkdir()
candidate_image_tag = None
try:
    run(source_copy_command(source=SOURCE, release=release))
    if INSTANCE_OVERLAY is not None:
        apply_instance_overlay(INSTANCE_OVERLAY, release)
        run(["chown", "-R", SERVICE_USER, str(release)])
        web_nm = release / "web/node_modules"
        if not web_nm.exists():
            web_nm.symlink_to(SOURCE / "web/node_modules", target_is_directory=True)
        try:
            for directory, command in [
                (release / "server", ["npm", "run", "instance:check"]),
                (release / "web", ["npm", "run", "build"]),
            ]:
                run(
                    command,
                    cwd=directory,
                    user=SERVICE_USER,
                    env={**WEB_BUILD_ENV, "NODE_OPTIONS": "--max-old-space-size=768"}
                    if directory == release / "web" and command[-1] == "build"
                    else None,
                )
        finally:
            if web_nm.is_symlink():
                web_nm.unlink()
    # Render systemd/Nginx/runtime config from the Instance Profile into the
    # immutable release. The Git tree itself never carries owner-instance paths.
    run(["python3", str(release / "ops/render-instance.py"), "--root", str(release)])
    (release / "release.json").write_text(json.dumps({"commit": commit}) + "\n")
    run(["chown", "-R", "root:root", str(release)])
    # npm/native builds can create private build directories (for example 0700).
    # Releases stay root-owned and immutable, but the configured service account must still be
    # able to traverse directories and read runtime artifacts such as .node files.
    run(["chmod", "-R", "a+rX,a-w", str(release)])

    # Build from the immutable candidate release BEFORE changing /current.
    # The canonical host Compose file normally builds from /current; the
    # temporary override selects only the candidate image and build context.
    # Even an interrupted Docker build now leaves the active release untouched.
    previous_api_image = None
    api_image_name = None
    if RUNTIME_DRIVER == "docker-compose":
        active_compose_config = json.loads(output([
            "docker", "compose", "-f", str(COMPOSE_FILE), "config", "--format", "json",
        ]))
        api_image_name = active_compose_config["services"]["api"]["image"]
        previous_api_image = running_api_image(output=output, compose_file=COMPOSE_FILE)
        candidate_image_tag = build_candidate_image(
            run=run, compose_file=COMPOSE_FILE, release=release,
            base_image=api_image_name, revision=commit,
        )
        run(["docker", "image", "inspect", "--format", "{{.Id}}", candidate_image_tag])

    # A verified release-class data snapshot is the deployment gate.
    run(["python3", str(release / "ops/backup.py"), "--kind", "release"])
    run(["python3", str(release / "ops/verify-backup.py"), "--kind", "release"])

    previous = CURRENT.resolve(strict=True)
    previous_nginx = pathlib.Path("/run/super-agent-nginx-before-release.conf")
    nginx_existed = False
    nginx_enabled_existed = False
    nginx_single_file = NGINX_ENABLED == NGINX
    if MANAGE_NGINX:
        nginx_existed = NGINX.is_file()
        if nginx_existed:
            shutil.copy2(NGINX, previous_nginx)
        else:
            previous_nginx.unlink(missing_ok=True)
        nginx_enabled_existed = NGINX_ENABLED.exists() or NGINX_ENABLED.is_symlink()
        if nginx_enabled_existed and not nginx_single_file:
            if not NGINX_ENABLED.is_symlink() or NGINX_ENABLED.resolve(strict=False) != NGINX.resolve(strict=False):
                raise RuntimeError(f"Refusing to replace unrelated Nginx site: {NGINX_ENABLED}")
    else:
        previous_nginx.unlink(missing_ok=True)
    if previous_api_image:
        run(["docker", "image", "tag", previous_api_image, api_image_name + "-rollback"])
    next_link = CURRENT.parent / ".current.next"
    next_link.unlink(missing_ok=True)
    next_link.symlink_to(release, target_is_directory=True)
except Exception:
    # This invocation created the inactive candidate under the release lock.
    shutil.rmtree(release)
    if candidate_image_tag:
        subprocess.run(["docker", "image", "rm", candidate_image_tag], check=False)
    raise

try:
    if RUNTIME_DRIVER == "systemd":
        run(["systemctl", "stop", "super-agent-site.service"])
    next_link.replace(CURRENT)
    for unit in release.glob("ops/super-agent-*.service"):
        if RUNTIME_DRIVER == "docker-compose" and unit.name in LEGACY_RUNTIME_UNITS:
            continue
        shutil.copy2(unit, pathlib.Path("/etc/systemd/system") / unit.name)
    for timer in release.glob("ops/super-agent-*.timer"):
        shutil.copy2(timer, pathlib.Path("/etc/systemd/system") / timer.name)
    # Retire the legacy daily-backup unit names after the new release units
    # have been installed. The release-class backup runs directly above.
    subprocess.run(
        ["systemctl", "disable", "--now", "super-agent-site-backup.timer"],
        check=False,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    for legacy_unit in ("super-agent-site-backup.service", "super-agent-site-backup.timer"):
        (pathlib.Path("/etc/systemd/system") / legacy_unit).unlink(missing_ok=True)
    if RUNTIME_DRIVER == "docker-compose":
        subprocess.run(
            ["systemctl", "disable", "--now", *LEGACY_RUNTIME_UNITS],
            check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    run(["systemctl", "daemon-reload"])
    # Only manage the timers provided by this release. Do not retire current
    # names after enabling them. An optional DSA overlay owns the DSA pair.
    managed_timers = ["super-agent-backup-daily.timer", "super-agent-backup-verify.timer"]
    dsa_pair = [(release / "ops" / ("super-agent-dsa-update." + suffix)).is_file()
                for suffix in ("timer", "service")]
    if any(dsa_pair) and not all(dsa_pair):
        raise RuntimeError("Incomplete DSA scheduling overlay")
    if all(dsa_pair):
        managed_timers.append("super-agent-dsa-update.timer")
    run(["systemctl", "enable", "--now", *managed_timers])
    for timer in managed_timers:
        run(["systemctl", "is-enabled", "--quiet", timer])
        run(["systemctl", "is-active", "--quiet", timer])
    if RUNTIME_DRIVER == "docker-compose":
        # Candidate build completed while the old release was still active.
        # Retag only during cutover and recreate only the API, without a build.
        activate_prebuilt_api(
            run=run, compose=compose,
            source_image=candidate_image_tag, target_image=api_image_name,
        )
    else:
        run(["systemctl", "start", "super-agent-site.service"])
    health("http://127.0.0.1:3010/api/v2/health")
    if (CURRENT / "ops/stage-static.py").is_file():
        run(["python3", str(CURRENT / "ops/stage-static.py")])
    if MANAGE_NGINX:
        NGINX.parent.mkdir(parents=True, exist_ok=True)
        NGINX_ENABLED.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(CURRENT / "ops/nginx.conf", NGINX)
        if not nginx_enabled_existed and not nginx_single_file:
            NGINX_ENABLED.symlink_to(NGINX)
        run([str(NGINX_BIN), "-t"])
        run(["systemctl", "reload", NGINX_SERVICE])
    # Verify the public vhost locally. Hairpinning through the public address can
    # be slow or unavailable behind cloud NAT/firewall even when external users
    # can reach the site normally. --resolve still exercises TLS/SNI + Nginx.
    public_health()
except Exception:
    rollback = CURRENT.parent / ".current.rollback"
    rollback.unlink(missing_ok=True)
    rollback.symlink_to(previous, target_is_directory=True)
    rollback.replace(CURRENT)
    if MANAGE_NGINX:
        if nginx_existed:
            shutil.copy2(previous_nginx, NGINX)
        else:
            NGINX.unlink(missing_ok=True)
        if not nginx_enabled_existed and not nginx_single_file:
            NGINX_ENABLED.unlink(missing_ok=True)
    run(["systemctl", "daemon-reload"])
    if RUNTIME_DRIVER == "docker-compose":
        # Restore the exact image digest from the previously running container.
        # A rebuild during rollback could re-trigger the original outage.
        activate_prebuilt_api(
            run=run, compose=compose,
            source_image=previous_api_image, target_image=api_image_name,
        )
    else:
        run(["systemctl", "restart", "super-agent-site.service"])
    health("http://127.0.0.1:3010/api/v2/health")
    if (CURRENT / "ops/stage-static.py").is_file():
        run(["python3", str(CURRENT / "ops/stage-static.py")])
    if MANAGE_NGINX:
        run([str(NGINX_BIN), "-t"])
        run(["systemctl", "reload", NGINX_SERVICE])
    raise
finally:
    previous_nginx.unlink(missing_ok=True)
    if candidate_image_tag:
        subprocess.run(["docker", "image", "rm", candidate_image_tag], check=False)

installed = sorted(
    (path for path in RELEASES.iterdir() if path.is_dir()),
    key=lambda path: path.stat().st_mtime,
    reverse=True,
)
for stale in installed[MAX_INSTALLED_RELEASES:]:
    if stale.resolve().parent != RELEASES.resolve():
        raise RuntimeError("Unsafe release cleanup path")
    shutil.rmtree(stale)

print(json.dumps({"release": commit, "previous": previous.name, "status": "healthy"}))
