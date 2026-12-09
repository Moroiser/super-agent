import subprocess
import unittest

import runtime_registration


class RuntimeRegistrationTest(unittest.TestCase):
    def test_compose_project_is_covered_when_any_container_is_registered(self):
        config = {
            "services": [
                {"driver": "docker", "container": "known-web"},
                {"driver": "systemd", "unit": "docker.service"},
            ]
        }
        rows = [
            ("known-web", "known-project"),
            ("known-worker", "known-project"),
            ("mystery-web", "mystery-project"),
            ("standalone", ""),
        ]
        self.assertEqual(
            runtime_registration.unregistered_compose_projects(config, rows),
            {"mystery-project": ["mystery-web"]},
        )

    def test_compose_registration_ignores_non_compose_containers(self):
        config = {"services": [{"driver": "docker", "container": "known"}]}
        self.assertEqual(
            runtime_registration.unregistered_compose_projects(config, [("standalone", ""), ("known", "")]),
            {},
        )

    def test_disabled_docker_provider_does_not_execute_a_command(self):
        def unavailable(*args, **kwargs):
            self.fail("Docker must not be queried for a disabled provider")
        result = runtime_registration.registration_snapshot({}, runner=unavailable)
        self.assertEqual(result, {"ok": True, "enabled": False, "unregistered_projects": {}, "detail": "not enabled"})

    def test_docker_failure_is_not_reported_as_healthy(self):
        def failed(command, **kwargs):
            return subprocess.CompletedProcess(command, 1, stdout="", stderr="Docker unavailable")
        result = runtime_registration.registration_snapshot(
            {"control_plane": {"container_runtime": "docker"}}, runner=failed)
        self.assertFalse(result["ok"])
        self.assertTrue(result["enabled"])
        self.assertEqual(result["detail"], "Docker unavailable")

    def test_snapshot_reports_only_unowned_compose_projects(self):
        config = {
            "control_plane": {"container_runtime": "docker"},
            "services": [{"driver": "docker", "container": "known-web"}],
        }
        def runner(command, *, timeout=8):
            self.assertEqual(timeout, 8)
            return subprocess.CompletedProcess(
                command, 0,
                stdout="known-web\tknown-project\nknown-db\tknown-project\nmystery\tnew-stack\n",
                stderr="",
            )
        snapshot = runtime_registration.registration_snapshot(config, runner=runner)
        self.assertFalse(snapshot["ok"])
        self.assertEqual(snapshot["unregistered_projects"], {"new-stack": ["mystery"]})



class RuntimeProjectLabelTests(unittest.TestCase):
    def test_hot_service_and_probe_labels_follow_project_rename(self):
        import json
        from tempfile import TemporaryDirectory
        from pathlib import Path
        with TemporaryDirectory() as d:
            config = Path(d)
            (config / "runtime.json").write_text(json.dumps({
                "schema_version":1,
                "services":[{"id":"examplefield-web","label":"${examplefield} Web"}],
                "probes":[{"id":"examplefield-public","label":"${examplefield} 公网"}],
                "timers":[{"id":"x","label":"Native vendor timer"}],
                "ai_usage_sources":[{"id":"examplefield"}],
            }))
            (config / "project-registry.json").write_text(json.dumps(
                {"projects":[{"id":"examplefield","label":"Example Field"}]}))
            value = runtime_registration.load_runtime_catalog(config)
            self.assertEqual(value["services"][0]["label"],"Example Field Web")
            self.assertEqual(value["probes"][0]["label"],"Example Field 公网")
            self.assertEqual(value["timers"][0]["label"],"Native vendor timer")
            self.assertEqual(value["ai_usage_sources"][0]["label"],"Example Field")


if __name__ == "__main__":
    unittest.main()
