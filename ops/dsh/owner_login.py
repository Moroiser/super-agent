"""Exchange a local DSH launch credential after Nginx authenticates the owner."""

from http.client import HTTPConnection, HTTPException
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, HTTPServer
import os
import re
import socket
import subprocess
import sys
from urllib.parse import parse_qs, urlsplit

LOGIN_PATH = "/_super_agent_dsh/login"
SOCKET_PATH = "/run/super-agent-dsh-owner.sock"


def command(*args):
    return subprocess.check_output(
        args, text=True, timeout=4, stderr=subprocess.DEVNULL
    )


def launch_token():
    unit = "dsh.service"
    invocation = command("systemctl", "--user", "show", unit, "-p", "InvocationID", "--value").strip()
    if not re.fullmatch(r"[0-9a-f]{32}", invocation):
        raise ValueError("No running DSH invocation")
    journal = command(
        "journalctl", "--user", "-u", unit, "--no-pager", "-o", "cat",
        "-n", "2", "-g", "^dsh web: ", "_SYSTEMD_INVOCATION_ID=" + invocation,
    )
    prefix = "dsh web: "
    for line in reversed(journal.splitlines()):
        if not line.startswith(prefix):
            continue
        query = parse_qs(urlsplit(line[len(prefix):].strip()).query)
        tokens = query.get("token", [])
        if len(tokens) == 1 and re.fullmatch(r"[A-Za-z0-9_-]+", tokens[0]):
            return tokens[0]
    raise ValueError("DSH launch URL is unavailable")


def exchange(host):
    token = launch_token()
    conn = HTTPConnection("127.0.0.1", 3080, timeout=5)
    try:
        conn.request("GET", "/?token=" + token, headers={"Host": host})
        reply = conn.getresponse()
        raw_cookie = reply.getheader("Set-Cookie", "")
        if reply.status != 303 or re.search(r"[\r\n]", raw_cookie):
            raise ValueError("Invalid DSH session response")
        cookies = SimpleCookie(raw_cookie)
        (cookie,) = cookies.values()
        if (not cookie.key.startswith("dsh-auth-") or cookie["domain"]
                or cookie["path"] != "/" or not cookie.value):
            raise ValueError("Expected a host-only DSH session")
        cookie["secure"] = True
        cookie["httponly"] = True
        cookie["samesite"] = "Strict"
        return cookie.OutputString()
    finally:
        conn.close()


class OwnerLogin(BaseHTTPRequestHandler):
    def do_GET(self):
        cross_site = self.headers.get("Sec-Fetch-Site") == "cross-site"
        navigation = (self.headers.get("Sec-Fetch-Mode") == "navigate"
                      and self.headers.get("Sec-Fetch-Dest") == "document")
        if self.path != LOGIN_PATH or (cross_site and not navigation):
            self.send_error(403)
            return
        try:
            cookie = exchange(self.server.public_host)
        except (OSError, ValueError, HTTPException, CookieError, subprocess.SubprocessError):
            self.send_error(503, "DSH login is unavailable. Retry when the service is ready.")
            return
        self.send_response(303)
        self.send_header("Location", "/")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Set-Cookie", cookie)
        self.end_headers()

    def log_message(self, *_):
        pass


class UnixHTTPServer(HTTPServer):
    address_family = socket.AF_UNIX

    def get_request(self):
        connection, _ = super().get_request()
        connection.settimeout(12)
        return connection, ("nginx", 0)


def main(host):
    if os.environ.get("LISTEN_FDS") != "1" or os.environ.get("LISTEN_PID") != str(os.getpid()):
        raise SystemExit("This bridge requires its systemd Unix socket")
    with UnixHTTPServer(SOCKET_PATH, OwnerLogin, bind_and_activate=False) as server:
        server.socket.close()
        server.socket = socket.socket(fileno=3)
        server.public_host = host
        server.serve_forever()


if __name__ == "__main__":
    main(sys.argv[1])
