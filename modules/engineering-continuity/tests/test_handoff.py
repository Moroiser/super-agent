from pathlib import Path
from tempfile import TemporaryDirectory
import sys
import unittest
from unittest.mock import patch

from aneca import cli as handoff


class HandoffTests(unittest.TestCase):
    def setUp(self):
        self.root = TemporaryDirectory()
        self.addCleanup(self.root.cleanup)
        for name, settings in (
            ("STATE", {"new": Path(self.root.name)}),
            ("projects", {"return_value": {"super-agent": {"id": "super-agent"}, "server-infra": {"id": "server-infra"}}}),
        ):
            override = patch.object(handoff, name, **settings)
            override.start()
            self.addCleanup(override.stop)
        effective_user = patch.object(handoff.os, "geteuid", return_value=0)
        effective_user.start()
        self.addCleanup(effective_user.stop)

    def run_cli(self, *args):
        with patch.object(sys, "argv", ["server-ops", *args]):
            return handoff.main()

    def register(self, scope, *extra):
        return self.run_cli("start", "super-agent", scope, "--note", "started", *extra)

    def test_disjoint_work_can_continue_and_cannot_reuse_a_scope(self):
        left = self.register("community")
        self.register("deploy")
        with self.assertRaisesRegex(ValueError, "already covers"):
            self.register("all")
        with self.assertRaisesRegex(ValueError, left["id"]):
            self.register("community")
        self.assertEqual(len(self.run_cli("status", "super-agent")["open"]), 2)

    def test_paused_work_keeps_scope_and_late_updates_are_rejected(self):
        first = self.register("community", "--via", "mcp")
        paused = self.run_cli("pause", first["id"], "1", "--note", "done with tests", "--next", "check rollout")
        self.assertEqual(paused["revision"], 2)
        with self.assertRaisesRegex(ValueError, "already covers"):
            self.register("community")
        resumed = self.run_cli("resume", first["id"], "2", "--note", "read the evidence", "--via", "codex")
        self.assertEqual((resumed["via"], resumed["next"]), ("codex", "check rollout"))
        with self.assertRaisesRegex(ValueError, "Read revision 3"):
            self.run_cli("update", first["id"], "2", "--note", "stale change")
        self.run_cli("finish", first["id"], "3", "--note", "verified")
        self.assertEqual(len(self.run_cli("show", first["id"])["history"]), 4)
        self.assertEqual(len(self.run_cli("status")["open"]), 0)
        self.register("community")

    def test_the_same_registered_worktree_is_reserved_across_scopes(self):
        with patch.object(handoff, "worktree", return_value={"path": "/example"}):
            self.register("community", "--worktree", "/example")
            with self.assertRaisesRegex(ValueError, "already covers"):
                self.register("other", "--worktree", "/example")


if __name__ == "__main__":
    unittest.main()
