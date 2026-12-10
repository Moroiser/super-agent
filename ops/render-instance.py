#!/usr/bin/env python3
"""Render portable Super Agent deployment templates for one Instance Profile."""
from __future__ import annotations

import os
import argparse
import pathlib
import re
from urllib.parse import urlparse

from instance_config import (
    BASE,
    CURRENT,
    NGINX_ACCESS_LOG,
    NGINX_ENABLED,
    NGINX_ERROR_LOG,
    NGINX_EXTENSION_DIR,
    NGINX_SITE,
    NGINX_WELL_KNOWN_INCLUDE,
    NODE_BIN,
    PRIVATE_NGINX_ROOT,
    PUBLIC_HOST,
    STATE_ROOT,
    PUBLIC_ORIGIN,
    REDIRECT_ENTRY_PATH,
    REDIRECT_HOST,
    REDIRECT_TLS_CERTIFICATE,
    REDIRECT_UPSTREAM,
    REDIRECT_TLS_CERTIFICATE_KEY,
    SERVICE_GROUP,
    SERVICE_USER,
    TLS_CERTIFICATE,
    TLS_CERTIFICATE_KEY,
    WEB_ROOT,
)

TOKEN = re.compile(r"@@[A-Z0-9_]+@@")


def _safe_hostname(value: str, label: str) -> str:
    if not value or not re.fullmatch(r"[A-Za-z0-9.-]+", value):
        raise RuntimeError(f"invalid {label}: {value!r}")
    return value


def _redirect_server() -> str:
    if os.getenv("SUPER_AGENT_HOST_MAIN_COMMUNITY") and (not REDIRECT_HOST or REDIRECT_HOST == PUBLIC_HOST):
        raise ValueError("Set a dedicated SUPER_AGENT_REDIRECT_HOST for the main community")
    if not REDIRECT_HOST or REDIRECT_HOST == PUBLIC_HOST:
        return ""
    host = _safe_hostname(REDIRECT_HOST, "SUPER_AGENT_REDIRECT_HOST")
    if os.getenv("SUPER_AGENT_HOST_MAIN_COMMUNITY"):
        if os.environ["SUPER_AGENT_HOST_MAIN_COMMUNITY"] != "https://" + host or REDIRECT_UPSTREAM:
            raise RuntimeError("Main community requires the dedicated TLS redirect host")
        template = pathlib.Path(__file__).with_name("dsh") / "main-community.nginx.in"
        return (template.read_text().replace("@@FORUM_HOST@@", host)
                .replace("@@PUBLIC_ORIGIN@@", PUBLIC_ORIGIN)
                .replace("@@FORUM_CERT@@", str(REDIRECT_TLS_CERTIFICATE))
                .replace("@@FORUM_KEY@@", str(REDIRECT_TLS_CERTIFICATE_KEY))
                .replace("@@WEB_ROOT@@", str(WEB_ROOT)))
    if REDIRECT_UPSTREAM:
        root_redirect = (
            f"    location = / {{ return 302 {REDIRECT_ENTRY_PATH}; }}\n"
            if REDIRECT_ENTRY_PATH != "/"
            else ""
        )
        return f'''server {{
    listen 443 ssl;
    server_name {host};
    ssl_certificate {REDIRECT_TLS_CERTIFICATE};
    ssl_certificate_key {REDIRECT_TLS_CERTIFICATE_KEY};
    ssl_protocols TLSv1.2 TLSv1.3;

    access_log {NGINX_ACCESS_LOG};
    error_log {NGINX_ERROR_LOG};
{root_redirect}
    location / {{
        proxy_pass {REDIRECT_UPSTREAM};
        proxy_http_version 1.1;
        proxy_ssl_verify off;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 1h;
        proxy_send_timeout 1h;
        proxy_buffering off;
    }}
}}
'''
    return f'''server {{
    listen 443 ssl;
    server_name {host};
    ssl_certificate {REDIRECT_TLS_CERTIFICATE};
    ssl_certificate_key {REDIRECT_TLS_CERTIFICATE_KEY};
    ssl_protocols TLSv1.2 TLSv1.3;

    access_log {NGINX_ACCESS_LOG};
    error_log {NGINX_ERROR_LOG};

    location / {{ return 301 {PUBLIC_ORIGIN}$request_uri; }}
}}
'''


def _include_directory(path: pathlib.Path | None) -> str:
    return f"include {path}/*.conf;" if path else ""


def _include_file(path: pathlib.Path | None) -> str:
    return f"include {path};" if path else ""


def mapping() -> dict[str, str]:
    public_host = _safe_hostname(PUBLIC_HOST, "SUPER_AGENT_PUBLIC_ORIGIN host")
    names = [public_host]
    if REDIRECT_HOST and REDIRECT_HOST != public_host:
        names.insert(0, _safe_hostname(REDIRECT_HOST, "SUPER_AGENT_REDIRECT_HOST"))
    return {
        "@@MAIN_HTTP_REDIRECT@@": (
            f"if ($host = {_safe_hostname(REDIRECT_HOST, 'community host')}) "
            f"{{ return 301 https://{REDIRECT_HOST}$request_uri; }}"
            if os.getenv("SUPER_AGENT_HOST_MAIN_COMMUNITY") else ""
        ),
        "@@BASE@@": str(BASE),
        "@@CURRENT@@": str(CURRENT),
        "@@STATE_ROOT@@": str(STATE_ROOT),
        "@@SERVICE_USER@@": SERVICE_USER,
        "@@SERVICE_GROUP@@": SERVICE_GROUP,
        "@@NODE_BIN@@": str(NODE_BIN),
        "@@PUBLIC_ORIGIN@@": PUBLIC_ORIGIN,
        "@@PUBLIC_HOST@@": public_host,
        "@@HTTP_SERVER_NAMES@@": " ".join(names),
        "@@WEB_ROOT@@": str(WEB_ROOT),
        "@@PRIVATE_NGINX_ROOT@@": str(PRIVATE_NGINX_ROOT),
        "@@NGINX_EXTENSION_INCLUDE@@": _include_directory(NGINX_EXTENSION_DIR),
        "@@NGINX_WELL_KNOWN_INCLUDE@@": _include_file(NGINX_WELL_KNOWN_INCLUDE),
        "@@NGINX_ACCESS_LOG@@": str(NGINX_ACCESS_LOG),
        "@@NGINX_ERROR_LOG@@": str(NGINX_ERROR_LOG),
        "@@TLS_CERTIFICATE@@": str(TLS_CERTIFICATE),
        "@@TLS_CERTIFICATE_KEY@@": str(TLS_CERTIFICATE_KEY),
        "@@REDIRECT_SERVER_BLOCK@@": _redirect_server().rstrip(),
    }


def render(source: pathlib.Path, destination: pathlib.Path, values: dict[str, str]) -> None:
    text = source.read_text()
    for token, value in values.items():
        text = text.replace(token, value)
    unresolved = sorted(set(TOKEN.findall(text)))
    if unresolved:
        raise RuntimeError(f"unresolved placeholders in {source}: {', '.join(unresolved)}")
    destination.write_text(text)
    destination.chmod(0o644)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=pathlib.Path, default=pathlib.Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    root = args.root.resolve()
    ops = root / "ops"
    values = mapping()
    rendered: list[str] = []
    for source in sorted(ops.glob("*.service.in")):
        destination = source.with_suffix("")
        render(source, destination, values)
        rendered.append(str(destination.relative_to(root)))
    for source in sorted(ops.glob("*.in")):
        if source.name.startswith("super-agent-") and source.name.endswith(".service.in"):
            continue
        destination = source.with_suffix("")
        render(source, destination, values)
        rendered.append(str(destination.relative_to(root)))
    print("Rendered instance files: " + ", ".join(rendered))


if __name__ == "__main__":
    main()
