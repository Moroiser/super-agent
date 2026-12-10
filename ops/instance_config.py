"""Instance-level deployment facts shared by Super Agent operations scripts.

Only portable installation facts belong here. Product/business configuration
lives elsewhere; secrets remain in protected runtime env files.
"""
from __future__ import annotations

import os
import pathlib
import re
from urllib.parse import urlparse


def _load_env_file(path: pathlib.Path) -> None:
    if not path.is_file():
        return
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        if not key or key in os.environ:
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        os.environ[key] = value


REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
_load_env_file(pathlib.Path(os.environ.get("SUPER_AGENT_INSTANCE_ENV", "/etc/super-agent/instance.env")))
_load_env_file(REPO_ROOT / ".env")


def _origin(name: str, fallback: str) -> str:
    value = os.environ.get(name, fallback).strip().rstrip("/")
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise RuntimeError(f"{name} must be an absolute http(s) origin")
    port = parsed.port
    default_port = 443 if parsed.scheme == "https" else 80
    authority = parsed.hostname if not port or port == default_port else f"{parsed.hostname}:{port}"
    return f"{parsed.scheme}://{authority}"


def _optional_origin(name: str) -> str | None:
    value = os.environ.get(name, "").strip()
    return _origin(name, value) if value else None


def _absolute_path(name: str, fallback: str) -> pathlib.Path:
    path = pathlib.Path(os.environ.get(name, fallback)).expanduser()
    if not path.is_absolute():
        raise RuntimeError(f"{name} must be an absolute path")
    return pathlib.Path(os.path.abspath(os.fspath(path)))


def _optional_absolute_path(name: str) -> pathlib.Path | None:
    value = os.environ.get(name, "").strip()
    return _absolute_path(name, value) if value else None


def _boolean(name: str, fallback: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return fallback
    value = raw.strip().lower()
    if value in {"1", "true", "yes", "on"}:
        return True
    if value in {"0", "false", "no", "off"}:
        return False
    raise RuntimeError(f"{name} must be a boolean")


BASE = _absolute_path("SUPER_AGENT_BASE", "/srv/super-agent")
SOURCE_REPO = _absolute_path("SUPER_AGENT_SOURCE_REPO", str(BASE / "repo"))
RELEASE_ROOT = _absolute_path("SUPER_AGENT_RELEASE_ROOT", str(BASE / "releases"))
CURRENT = _absolute_path("SUPER_AGENT_CURRENT", str(BASE / "current"))
STATE_ROOT = _absolute_path("SUPER_AGENT_STATE_ROOT", "/var/lib/super-agent")
BACKUP_ROOT = _absolute_path("SUPER_AGENT_BACKUP_ROOT", "/srv/backups/super-agent")
UPSTREAM_ROOT = _absolute_path("SUPER_AGENT_UPSTREAM_ROOT", str(BASE / "upstreams"))
STAGING_ROOT = _absolute_path("SUPER_AGENT_STAGING_ROOT", "/var/tmp/super-agent")
INSTANCE_OVERLAY = _optional_absolute_path("SUPER_AGENT_INSTANCE_OVERLAY")
SERVICE_USER = os.environ.get("SUPER_AGENT_SERVICE_USER", "super-agent").strip() or "super-agent"
SERVICE_GROUP = os.environ.get("SUPER_AGENT_SERVICE_GROUP", "").strip() or SERVICE_USER
NODE_BIN = _absolute_path("SUPER_AGENT_NODE_BIN", "/usr/bin/node")
RUNTIME_DRIVER = os.environ.get("SUPER_AGENT_RUNTIME_DRIVER", "systemd").strip() or "systemd"
if RUNTIME_DRIVER not in {"systemd", "docker-compose"}:
    raise RuntimeError("SUPER_AGENT_RUNTIME_DRIVER must be systemd or docker-compose")
COMPOSE_FILE = _optional_absolute_path("SUPER_AGENT_COMPOSE_FILE")
if RUNTIME_DRIVER == "docker-compose" and COMPOSE_FILE is None:
    raise RuntimeError("SUPER_AGENT_COMPOSE_FILE is required for docker-compose runtime")

PUBLIC_ORIGIN = _origin("SUPER_AGENT_PUBLIC_ORIGIN", "https://www.example.org")
WEB_BUILD_ENV = {
    "SUPER_AGENT_BRAND": os.environ.get("SUPER_AGENT_BRAND", "Super Agent").strip() or "Super Agent",
    "SUPER_AGENT_FIELDS": os.environ.get("SUPER_AGENT_FIELDS", "nuclear").strip(),
    "SUPER_AGENT_PUBLIC_ORIGIN": PUBLIC_ORIGIN,
}
for key in ("SUPER_AGENT_MCSM_URL", "SUPER_AGENT_MCSKIN_URL", "SUPER_AGENT_HOST_MAIN_COMMUNITY", "SUPER_AGENT_CATALOG_PROJECTS", "SUPER_AGENT_ICP_FILING", "SUPER_AGENT_PUBLIC_SECURITY_FILING", "SUPER_AGENT_COOKIE_DOMAIN", "SUPER_AGENT_UI_LOCALE", "SUPER_AGENT_LEGACY_SESSION_KEYS"):
    if key in os.environ:
        WEB_BUILD_ENV[key] = os.environ[key].strip()
# Only the explicitly public HOT origins are passed to the frontend build.
for key, value in os.environ.items():
    if re.fullmatch(r"SUPER_AGENT_HOT_[A-Z0-9_]+_PUBLIC_ORIGIN", key):
        WEB_BUILD_ENV[key] = value.strip()
main_community_origin = _optional_origin("SUPER_AGENT_MAIN_COMMUNITY_ORIGIN")
if main_community_origin:
    if not main_community_origin.startswith("https://") or main_community_origin == PUBLIC_ORIGIN:
        raise RuntimeError("SUPER_AGENT_MAIN_COMMUNITY_ORIGIN must be a distinct HTTPS origin")
    WEB_BUILD_ENV["SUPER_AGENT_MAIN_COMMUNITY_ORIGIN"] = main_community_origin
_public = urlparse(PUBLIC_ORIGIN)
PUBLIC_HOST = _public.hostname
PUBLIC_PORT = _public.port or (443 if _public.scheme == "https" else 80)

REDIRECT_HOST = os.environ.get("SUPER_AGENT_REDIRECT_HOST", "").strip()
REDIRECT_UPSTREAM = _optional_origin("SUPER_AGENT_REDIRECT_UPSTREAM")
REDIRECT_ENTRY_PATH = os.environ.get("SUPER_AGENT_REDIRECT_ENTRY_PATH", "/").strip() or "/"
if (
    not REDIRECT_ENTRY_PATH.startswith("/")
    or any(ch.isspace() for ch in REDIRECT_ENTRY_PATH)
    or any(ch in REDIRECT_ENTRY_PATH for ch in "{};'\"")
):
    raise RuntimeError("SUPER_AGENT_REDIRECT_ENTRY_PATH must be a safe absolute path")

WEB_ROOT = _absolute_path("SUPER_AGENT_WEB_ROOT", "/var/www/super-agent")
MANAGE_NGINX = _boolean("SUPER_AGENT_MANAGE_NGINX", True)
NGINX_BIN = _absolute_path("SUPER_AGENT_NGINX_BIN", "/usr/sbin/nginx")
NGINX_SERVICE = os.environ.get("SUPER_AGENT_NGINX_SERVICE", "nginx.service").strip() or "nginx.service"
NGINX_SITE = _absolute_path("SUPER_AGENT_NGINX_SITE", "/etc/nginx/sites-available/super-agent")
NGINX_ENABLED = _absolute_path(
    "SUPER_AGENT_NGINX_ENABLED",
    f"/etc/nginx/sites-enabled/{NGINX_SITE.name}",
)
PRIVATE_NGINX_ROOT = _absolute_path("SUPER_AGENT_PRIVATE_NGINX_ROOT", "/etc/nginx/super-agent/private")
NGINX_EXTENSION_DIR = _optional_absolute_path("SUPER_AGENT_NGINX_EXTENSION_DIR")
NGINX_WELL_KNOWN_INCLUDE = _optional_absolute_path("SUPER_AGENT_NGINX_WELL_KNOWN_INCLUDE")
NGINX_ACCESS_LOG = _absolute_path("SUPER_AGENT_NGINX_ACCESS_LOG", "/var/log/nginx/super-agent-access.log")
NGINX_ERROR_LOG = _absolute_path("SUPER_AGENT_NGINX_ERROR_LOG", "/var/log/nginx/super-agent-error.log")
TLS_CERTIFICATE = _absolute_path(
    "SUPER_AGENT_TLS_CERTIFICATE",
    f"/etc/letsencrypt/live/{PUBLIC_HOST}/fullchain.pem",
)
TLS_CERTIFICATE_KEY = _absolute_path(
    "SUPER_AGENT_TLS_CERTIFICATE_KEY",
    f"/etc/letsencrypt/live/{PUBLIC_HOST}/privkey.pem",
)
REDIRECT_TLS_CERTIFICATE = _absolute_path(
    "SUPER_AGENT_REDIRECT_TLS_CERTIFICATE",
    str(TLS_CERTIFICATE),
)
REDIRECT_TLS_CERTIFICATE_KEY = _absolute_path(
    "SUPER_AGENT_REDIRECT_TLS_CERTIFICATE_KEY",
    str(TLS_CERTIFICATE_KEY),
)
