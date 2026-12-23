"""Tests for ANECA Living Constraints & Bounded Self-Optimization auditor."""
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from aneca.living_constraints import audit_repository


class LivingConstraintsTests(unittest.TestCase):
    def test_healthy_repository_passes_freshness_and_governance_checks(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "docs" / "decisions").mkdir(parents=True)
            (root / "AGENTS.md").write_text(
                "# AGENTS.md\n"
                "- **Tier**: 2\n"
                "- **Verified**: 2026-12-09\n"
                "- **Review-After-Days**: 90\n\n"
                "## Tier 0 — Hard Invariants\n"
                "Protect data sovereignty and fail-closed auth.\n\n"
                "## Evolution Proposal Duty\n"
                "Follow Observe -> Propose -> Ratify -> Verify when upstream knowledge changes.\n",
                encoding="utf-8",
            )
            (root / "docs" / "decisions" / "ADR-0001-example.md").write_text(
                "# ADR-0001\n- **Verified**: 2026-12-01\n\n## Review Triggers\n- Major protocol shift.\n",
                encoding="utf-8",
            )
            report = audit_repository(root, today=date(2026, 12, 9))
            self.assertEqual(report["status"], "healthy")
            self.assertEqual(report["stale_files"], [])
            self.assertEqual(report["missing_review_triggers"], [])
            self.assertEqual(report["documents"][0]["tier"], 2)
            self.assertEqual(report["documents"][0]["latest_verified"], "2026-12-09")
            self.assertTrue(all(report["governance_checks"].values()))

    def test_flags_stale_constraints_and_missing_review_triggers(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "docs" / "decisions").mkdir(parents=True)
            (root / "AGENTS.md").write_text(
                "# AGENTS.md\nVerified: 2026-01-01\nReview-After-Days: 60\n",
                encoding="utf-8",
            )
            (root / "docs" / "decisions" / "ADR-0002-ossified.md").write_text(
                "# ADR-0002\n- Verified: 2026-12-05\n\n## Decision\nNo review trigger section.\n",
                encoding="utf-8",
            )
            report = audit_repository(root, today=date(2026, 12, 9))
            self.assertEqual(report["status"], "review_recommended")
            self.assertIn("AGENTS.md", report["stale_files"])
            self.assertIn("docs/decisions/ADR-0002-ossified.md", report["missing_review_triggers"])
            self.assertFalse(report["governance_checks"]["tier0_invariants_declared"])
            self.assertFalse(report["governance_checks"]["agent_evolution_duty_declared"])


    def test_audits_de_numbered_charter_and_boundary_documents(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "docs").mkdir(parents=True)
            (root / "AGENTS.md").write_text(
                "# AGENTS.md\n- **Tier**: 2\n- **Verified**: 2026-12-24\n- **Review-After-Days**: 90\n"
                "## Tier 0 — Hard Invariants\n## Evolution Proposal\nObserve -> Propose -> Ratify -> Verify\n",
                encoding="utf-8",
            )
            (root / "docs" / "THEORETICAL-FOUNDATIONS.md").write_text(
                "# Charter\n- **Tier**: 1\n- **Verified**: 2026-12-24\n- **Review-After-Days**: 90\n"
                "## Review Triggers\n- Shift.\n",
                encoding="utf-8",
            )
            (root / "docs" / "ARCHITECTURE-BOUNDARY.md").write_text(
                "# Boundary\n- **Tier**: 1\n- **Verified**: 2026-12-24\n- **Review-After-Days**: 90\n"
                "No triggers section here.\n",
                encoding="utf-8",
            )
            report = audit_repository(root, today=date(2026, 12, 24))
            audited = {d["file"] for d in report["documents"]}
            self.assertIn("docs/THEORETICAL-FOUNDATIONS.md", audited)
            self.assertIn("docs/ARCHITECTURE-BOUNDARY.md", audited)
            self.assertEqual(report["status"], "review_recommended")
            self.assertIn("docs/ARCHITECTURE-BOUNDARY.md", report["missing_review_triggers"])

if __name__ == "__main__":
    unittest.main()
