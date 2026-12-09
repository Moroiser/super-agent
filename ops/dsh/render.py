"""Render a dedicated HTTPS owner host and native DSH systemd units."""

import argparse
from pathlib import Path
import pwd
import re
from shutil import copyfile

from owner_login import LOGIN_PATH, SOCKET_PATH


def matches(pattern):
    def validate(value):
        if not re.fullmatch(pattern, value):
            raise argparse.ArgumentTypeError("Invalid configuration value")
        return value
    return validate


def render(host, user, group, uid, dsh_bin, profile, cert, key, auth):
    command = (f"{dsh_bin} --profile {profile} --host 127.0.0.1 --port 3080 "
               f"--no-open --public-url https://{host}/ --trusted-host {host}")
    return {
        "dsh.service": f"""[Unit]
Description=Native DeepSeek Harness Web

[Service]
Type=simple
WorkingDirectory=%h/.dsh/workspace
ExecStart={command}
Restart=on-failure

[Install]
WantedBy=default.target
""",
        "dsh.conf": f"""[Service]
ExecStart=
ExecStart={command}
""",
        "super-agent-dsh-owner.socket": f"""[Unit]
Description=Private DSH owner session socket

[Socket]
ListenStream={SOCKET_PATH}
SocketUser=root
SocketGroup={group}
SocketMode=0660

[Install]
WantedBy=sockets.target
""",
        "super-agent-dsh-owner.service": f"""[Unit]
Description=Native DSH owner session exchange

[Service]
User={user}
Environment=XDG_RUNTIME_DIR=/run/user/{uid}
Environment=DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/{uid}/bus
ExecStart=/usr/bin/python3 /usr/local/libexec/super-agent/dsh-owner-login.py {host}
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=read-only
PrivateTmp=true
""",
        "dsh-owner.nginx.conf": f"""server {{
    listen 443 ssl;
    server_name {host};
    ssl_certificate {cert};
    ssl_certificate_key {key};

    auth_basic "Agent Owner";
    auth_basic_user_file {auth};
    access_log off;
    add_header Referrer-Policy no-referrer always;

    location = {LOGIN_PATH} {{
        proxy_pass http://unix:{SOCKET_PATH}:{LOGIN_PATH};
        proxy_set_header Authorization "";
    }}

    location / {{
        proxy_pass http://127.0.0.1:3080;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header Authorization "";
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_cookie_flags ~^ secure httponly samesite=strict;
        proxy_read_timeout 3600s;
        proxy_buffering off;
    }}
}}
""",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    name = matches(r"[A-Za-z_][A-Za-z0-9_-]*")
    path = matches(r"/[A-Za-z0-9._/-]+")
    host = matches(r"[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+")
    parser.add_argument("--host", required=True, type=host)
    parser.add_argument("--user", required=True, type=name)
    parser.add_argument("--nginx-group", required=True, type=name)
    parser.add_argument("--dsh-bin", required=True, type=path)
    parser.add_argument("--profile", default="web", type=name)
    parser.add_argument("--cert", required=True, type=path)
    parser.add_argument("--key", required=True, type=path)
    parser.add_argument("--auth-file", required=True, type=path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    try:
        uid = pwd.getpwnam(args.user).pw_uid
    except KeyError:
        parser.error("DSH user does not exist")
    if uid == 0:
        parser.error("Run the DSH service as a non-root user")
    args.output.mkdir(mode=0o700)
    files = render(args.host.lower(), args.user, args.nginx_group, uid, args.dsh_bin,
                   args.profile, args.cert, args.key, args.auth_file)
    for filename, content in files.items():
        (args.output / filename).write_text(content, encoding="utf-8")
    copyfile(Path(__file__).with_name("owner_login.py"), args.output / "dsh-owner-login.py")
    print(f"https://{args.host.lower()}{LOGIN_PATH}")


if __name__ == "__main__":
    main()
