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
