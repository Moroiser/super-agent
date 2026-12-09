"""Portable checks for bounded workflow discovery and drift auditing."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from aneca import cli as handoff


class WorkflowIndexTests(unittest.TestCase):
    def test_index_refreshes_without_an_agent_or_client_change(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(handoff, "ROOT", Path(directory)):
            doc = Path(directory) / "docs/WORKFLOWS.md"
            doc.parent.mkdir()
            self.assertEqual(handoff.workflow_index()["status"], "unavailable")
            text = "# Workflows\n\n核查基线：2026-12-04\n\n## new-topic | Topic\n- 适用：first\n"
            doc.write_text(text, encoding="utf-8")
            first = handoff.workflow_index()
            self.assertEqual(first["items"][0]["scope"], "first")
            doc.write_text(text.replace("first", "changed"), encoding="utf-8")
            second = handoff.workflow_index()
            self.assertEqual(second["items"][0]["scope"], "changed")
            self.assertNotEqual(first["revision"], second["revision"])
            doc.write_text(text + "\n## new-topic | Duplicate\n- 适用：conflict\n", encoding="utf-8")
            self.assertEqual(handoff.workflow_index()["status"], "invalid")
            self.assertEqual(handoff.workflow_index()["items"], [])

    def test_workflow_audit_flags_stale_baseline_bloat_and_unqualified_offline_refs(self):
        from datetime import datetime, timezone
        with tempfile.TemporaryDirectory() as directory, patch.object(handoff, "ROOT", Path(directory)):
            doc = Path(directory) / "docs/WORKFLOWS.md"
            doc.parent.mkdir()
            (Path(directory) / "config").mkdir()
            (Path(directory) / "config/project-registry.json").write_text(
                '{"projects":[{"id":"examplefeed","status":"offline"},{"id":"anotherfeed","lifecycle":"active"}]}',
                encoding="utf-8",
            )
            doc.write_text(
                "# Workflows\n\n核查基线：2026-10-01\n\n"
                "## external-research | 外部研究\n"
                "- 适用：公开研究\n"
                "- 起点：先查 examplefeed 找最新线索。\n"
                + "".join(f"- 规则{i}：内容\n" for i in range(12)),
                encoding="utf-8",
            )
            with patch.object(handoff, "status", return_value={
                "open": [{"id": "work-stale", "project": "server-infra", "scope": "old",
                          "state": "active", "updated_at": "2026-11-01T00:00:00+00:00"}]
            }):
                report = handoff.workflow_audit(today=datetime(2026, 12, 4, tzinfo=timezone.utc))
            self.assertEqual(report["status"], "attention")
            self.assertTrue(report["stale_baseline"])
            self.assertEqual(report["oversized_topics"][0]["id"], "external-research")
            self.assertEqual(report["inactive_project_refs"][0]["project"], "examplefeed")
            self.assertEqual(report["stale_handoffs"][0]["id"], "work-stale")
