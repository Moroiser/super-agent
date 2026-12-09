import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from aneca import cli as handoff


class SharedContextTests(unittest.TestCase):
    def test_reads_latest_rules_and_scoped_handoffs_without_project_repositories(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "config").mkdir()
            registry = root / "config/project-registry.json"
            registry.write_text(json.dumps({"projects": [
                {"id": "demo", "repo": str(root / "absent")},
                {"id": "other"},
            ]}))
            guide = root / "AGENTS.md"
            guide.write_text("# Server\n\nRead first.\n\n## Details\n\nRead on demand.\n")
            with patch.multiple(handoff, ROOT=root, STATE=root):
                for n in range(13):
                    id = f"work-{n:012x}"
                    (root / f"{id}.json").write_text(json.dumps({"events": [{
                        "id": id, "project": "demo", "worktree": {"path": "private"},
                        "state": "active", "updated_at": f"2026-01-01T00:{n:02d}:00Z",
                    }]}))
                summary = handoff.context("demo")
                self.assertEqual(summary["guide"]["instructions"], "Read first.")
                self.assertEqual([row["id"] for row in summary["projects"]], ["demo"])
                self.assertEqual(summary["handoff"]["open_count"], 13)
                self.assertEqual(len(summary["handoff"]["open"]), 12)
                self.assertNotIn("worktree", summary["handoff"]["open"][0])
                self.assertEqual(handoff.context("other")["handoff"]["open"], [])
                self.assertIn("worktree", handoff.context("demo", resolved=True)["handoff"]["open"][0])
                guide.write_text("# Server\n\nUpdated.\n\n## Details\n")
                self.assertEqual(handoff.context("demo")["guide"]["instructions"], "Updated.")
                with self.assertRaisesRegex(ValueError, "Unknown project"):
                    handoff.context("unknown")

    def test_missing_state_is_not_reported_as_an_empty_handoff(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "config").mkdir()
            (root / "config/project-registry.json").write_text('{"projects":[]}')
            with patch.multiple(handoff, ROOT=root, STATE=root / "missing"):
                with self.assertRaises(FileNotFoundError):
                    handoff.context()


class LiveWorktreeSafetyTests(unittest.TestCase):
    def test_uncommitted_and_unmerged_worktrees_are_visible_without_new_checkpoints(self):
        import subprocess

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            repo = root / "project"
            linked = root / "agent-01" / "project"
            repo.mkdir()
            linked.parent.mkdir()
            (root / "config").mkdir()
            (root / "config" / "project-registry.json").write_text(json.dumps({"projects": [
                {"id": "demo", "repo": str(repo), "git": {"workspace_mode": "shared-worktree"}},
            ]}))
            (root / "AGENTS.md").write_text("# Rules\n\nRead.\n\n## More\n")
            state = root / "handoffs"
            state.mkdir()

            def git(where, *args):
                subprocess.run(["git", "-C", str(where), "-c", "user.name=Test",
                                "-c", "user.email=test@example.invalid", *args],
                               check=True, capture_output=True, text=True)

            git(repo, "init", "-b", "main")
            (repo / "example.txt").write_text("original\n")
            git(repo, "add", "example.txt")
            git(repo, "commit", "-m", "initial")
            git(repo, "worktree", "add", "-b", "agent/01", str(linked))
            (linked / "example.txt").write_text("changed\n")
            (linked / "new.txt").write_text("pending\n")

            with patch.multiple(handoff, ROOT=root, STATE=state):
                result = handoff.status("demo")
                self.assertEqual(result["open"], [])
                self.assertEqual(len(result["worktree_alerts"]), 1)
                self.assertEqual(result["worktree_alerts"][0]["changed_files"], 2)
                self.assertEqual(result["worktree_alerts"][0]["branch"], "agent/01")
                summary = handoff.context("demo")
                self.assertNotIn("path", summary["worktree_alerts"][0])
                detailed = handoff.context("demo", resolved=True)
                self.assertEqual(detailed["worktree_alerts"][0]["path"], str(linked))

                git(linked, "add", "example.txt", "new.txt")
                git(linked, "commit", "-m", "unmerged work")
                after = handoff.status("demo")
                self.assertEqual(after["worktree_alerts"][0]["changed_files"], 0)
                self.assertEqual(after["worktree_alerts"][0]["unmerged_commits"], 1)
