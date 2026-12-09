import json
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

class StatusTests(unittest.TestCase):
    def test_independent_empty_instance(self):
        from status.collect import collect
        with TemporaryDirectory() as directory:
            root=Path(directory)
            config=root/"config"; config.mkdir()
            (config/"runtime.json").write_text(json.dumps({"schema_version":1,"control_plane":{},"services":[],"timers":[],"storage_targets":[]}))
            (config/"project-registry.json").write_text('{"projects":[]}')
            state=root/"state"
            payload=collect(config,state,backup_root=root/"backups",day_offset_hours=0)
            self.assertEqual(payload["schema_version"],2)
            self.assertEqual(payload["services"],[])
            self.assertEqual(payload["timers"],[])
            self.assertEqual(payload["hot_publications"],[])
            self.assertEqual(payload["git_workspaces"]["projects"],[])
            self.assertEqual(payload["ai_usage"]["sources"],[])
            self.assertEqual(payload["runtime_registration"]["enabled"],False)
            self.assertNotIn("bt-panel-login",[r["id"] for r in payload["checks"]])
            self.assertEqual(json.loads((state/"status/system-status.json").read_text()),payload)
            self.assertTrue((state/"status/ai-usage-history.json").is_file())

    def test_cli_requires_explicit_instance(self):
        p=subprocess.run([sys.executable,"-m","status.collect"],capture_output=True,text=True)
        self.assertNotEqual(p.returncode,0)
        self.assertIn("--config-dir",p.stderr)
