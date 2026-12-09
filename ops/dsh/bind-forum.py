"""Bind an ordinary forum login to one local DSH conversation."""
import argparse
import fcntl
import getpass
import json
import os
import tempfile
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

parser = argparse.ArgumentParser()
parser.add_argument("project_json", type=Path)
parser.add_argument("session_id")
parser.add_argument("--community", choices=["main", "self"])
parser.add_argument("--remove", action="store_true")
args = parser.parse_args()
project = json.loads(args.project_json.read_text())
if project["id"] == "community":
    if not args.community:
        parser.error("Choose --community main or --community self")
    target_id = args.community + "-community"
    project = next((target for target in project["communities"] if target["id"] == target_id), {})
if project.get("id") not in {"main-community", "self-community", "dsa"}:
    parser.error("Select a community or DSA project.json")
url = urlsplit(project["url"])
if url.scheme != "https" or not url.hostname or url.username or url.password:
    parser.error("Expected a trusted HTTPS community")
origin = "https://" + url.netloc
directory = Path.home() / ".config/super-agent/forum-sessions"
directory.mkdir(parents=True, mode=0o700, exist_ok=True)
path = directory / (project["id"] + ".json")
binding = None
if not args.remove:
    print("Community", origin)
    body = json.dumps({"username": input("Username: "), "password": getpass.getpass()}).encode()
    req = Request(origin + "/api/v2/login", data=body, headers={"Content-Type": "application/json", "User-Agent": "DSH community plugin"})
    with build_opener(NoRedirect).open(req, timeout=15) as response:
        binding = {"origin": origin, "token": json.load(response)["token"]}
with (directory / ".lock").open("a") as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    data = json.loads(path.read_text()) if path.exists() else {}
    if binding:
        data[args.session_id] = binding
    else:
        data.pop(args.session_id, None)
    with tempfile.NamedTemporaryFile(mode="w", dir=directory, delete=False) as out:
        json.dump(data, out)
    os.replace(out.name, path)
