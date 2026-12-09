import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from aneca import begin, advance, reserve, write_record


class ContinuityContract(unittest.TestCase):
    def start(self, scope="build", workspace=None):
        return begin("demo", scope, workspace, "work-123456789abc", "2026-01-01T00:00:00+00:00")

    def test_cross_client_resume_preserves_identity_and_revision(self):
        first = self.start(workspace={"path": "shared"})
        paused = advance(first, 1, "pause")
        resumed = advance(paused, 2, "resume")
        self.assertEqual((resumed["id"], resumed["revision"], resumed["state"], resumed["worktree"]),
                         (first["id"], 3, "active", {"path": "shared"}))
        self.assertEqual(first["revision"], 1)
        with self.assertRaisesRegex(ValueError, "Read revision 3"):
            advance(resumed, 2, "update")

    def test_completed_task_cannot_be_reopened(self):
        final = advance(self.start(), 1, "finish")
        with self.assertRaises(ValueError):
            advance(final, 2, "resume")

    def test_paused_scope_and_shared_workspace_stay_reserved(self):
        first = advance(self.start(workspace={"path": "shared"}), 1, "pause")
        for scope, workspace in (("all", None), ("build", None), ("other", {"path": "shared"})):
            with self.assertRaisesRegex(ValueError, first["id"]):
                reserve([first], "demo", scope, workspace)
        reserve([first], "demo", "other", {"path": "separate"})

    def test_atomic_record_preserves_history_and_old_record_on_prepare_failure(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "task.json"
            row = self.start()
            write_record(path, row, [])
            before = path.read_bytes()
            def fail(_fd):
                raise RuntimeError("simulated precommit failure")
            with self.assertRaises(RuntimeError):
                write_record(path, advance(row, 1, "pause"), [row], prepare=fail)
            self.assertEqual(path.read_bytes(), before)
            self.assertEqual(list(path.parent.iterdir()), [path])
            paused = advance(row, 1, "pause")
            write_record(path, paused, [row])
            self.assertEqual(json.loads(path.read_text())["events"], [row, paused])


if __name__ == "__main__":
    unittest.main()
