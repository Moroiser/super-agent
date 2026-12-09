"""Native version tasks use exact revisions and one shared lock."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from version_jobs import exclusive, run_job, exact_revision, save, load_job

JOB = "server-version-0123456789ab"
REV = "a" * 40


def record(job=JOB):
    return {"job": job, "project": "example", "action": "deploy",
            "requested": REV, "actor": "operator", "started_at": "fixture", "status": "running"}


class VersionJobsTests(unittest.TestCase):
    def test_exact_revisions_do_not_accept_moving_refs(self):
        self.assertTrue(exact_revision(REV))
        self.assertFalse(exact_revision("main"))
        self.assertFalse(exact_revision("latest"))
        self.assertFalse(exact_revision("a" * 12))
        self.assertTrue(exact_revision("v1.2.3", kind="tag"))
        self.assertFalse(exact_revision("latest", kind="tag"))

    def test_success_records_the_same_job_and_latest_state(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            observed = []
            result = run_job(root, record(), lambda: REV, emit=observed.append)
            self.assertEqual(result["status"], "succeeded")
            self.assertEqual(result["result"], REV)
            self.assertEqual(observed[0]["status"], "running")
            self.assertEqual(load_job(root, JOB), result)
            self.assertEqual(json.loads((root / "example.json").read_text()), result)

    def test_failure_is_recorded_and_not_swallowed(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            def fail():
                raise RuntimeError("fixture failure")
            with self.assertRaisesRegex(RuntimeError, "fixture failure"):
                run_job(root, record(), fail)
            self.assertEqual(load_job(root, JOB)["status"], "failed")
            self.assertIn("finished_at", load_job(root, JOB))

    def test_concurrent_request_preserves_running_project_record(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            prior = record("server-version-abcdef012345")
            save(root, prior["job"], prior)
            def forbidden():
                self.fail("busy job must not dispatch")
            with exclusive(root / "write.lock"):
                with self.assertRaisesRegex(RuntimeError, "already running"):
                    run_job(root, record(), forbidden)
            self.assertEqual(json.loads((root / "example.json").read_text()), prior)
            self.assertEqual(load_job(root, JOB)["status"], "busy")

    def test_job_and_project_names_cannot_escape_state_root(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            for job, project in [("../outside", "example"), (JOB, "../outside"), (JOB, JOB), (JOB, None)]:
                with self.subTest(job=job, project=project), self.assertRaises(ValueError):
                    save(root, job, {**record(job), "project": project})
            self.assertEqual(list(root.iterdir()), [])
            self.assertEqual(load_job(root, JOB), {"job": JOB, "status": "not recorded"})
