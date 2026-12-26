import json
import tempfile
import unittest
from pathlib import Path
from status.git_repos import git_workspace_snapshot

class InventoryTest(unittest.TestCase):
    def test_incomplete_item_does_not_hide_following_projects(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "registry.json"
            item = dict(id="sample", label="Sample", repo=tmp + "/absent", git={"enabled": True})
            valid = dict(item, id="next", git=dict(enabled=True, workspace_mode="single-checkout",
                                                  integration="direct-main", remote_sync="none-by-default"))
            path.write_text(json.dumps({"projects": [item, valid, {"git": {"enabled": False}}]}))
            bad, other = git_workspace_snapshot(path)["projects"]
            self.assertEqual(bad["state"], "invalid-config")
            self.assertEqual(bad["missing"], ["workspace_mode", "integration", "remote_sync"])
            self.assertEqual((other["id"], other["state"]), ("next", "unavailable"))

    def test_snapshot_does_not_refresh_another_users_index(self):
        import os
        import subprocess
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            repo = root / "repo"
            def command(*args):
                subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True)
            repo.mkdir()
            command("init", "-q")
            document = repo / "document"
            document.write_text("tracked\n")
            command("add", "document")
            command("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                    "commit", "--no-gpg-sign", "-qm", "fixture")
            # Stat cache is stale, contents are identical. Normal git status may
            # replace the index with one owned by the monitoring account.
            os.utime(document, (1000000000, 1000000000))
            index = repo / ".git/index"
            before = index.stat().st_ino, index.read_bytes()
            path = root / "registry.json"
            path.write_text(json.dumps({"projects": [dict(
                id="demo", label="Demo", repo=str(repo), git=dict(enabled=True, workspace_mode="single-checkout",
                integration="direct-main", remote_sync="none-by-default"))]}))
            with patch.dict(os.environ, {"GIT_OPTIONAL_LOCKS": "1"}):
                self.assertEqual(git_workspace_snapshot(path)["projects"][0]["state"], "clean")
            self.assertEqual(before[0], index.stat().st_ino)
            self.assertEqual(before[1], index.read_bytes())
