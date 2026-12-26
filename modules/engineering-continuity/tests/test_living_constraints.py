"""Tests for ANECA Living Constraints & Bounded Self-Optimization auditor."""
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from aneca.living_constraints import audit_repository


class LivingConstraintsTests(unittest.TestCase):
    def test_healthy_repository_passes_freshness_layer_and_governance_checks(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "docs" / "decisions").mkdir(parents=True)
            (root / "AGENTS.md").write_text(
                "# AGENTS.md\n"
                "- **Layer**: L2\n"
                "- **Verified**: 2026-12-26\n"
                "- **Review-After-Days**: 90\n\n"
                "## L0 · Hard Invariants\n"
                "Protect data sovereignty and fail-closed auth.\n\n"
                "## Evolution Proposal Duty\n"
                "Follow Observe -> Propose -> Ratify -> Verify when upstream knowledge changes.\n",
                encoding="utf-8",
            )
            (root / "docs" / "decisions" / "ADR-1-example.md").write_text(
                "# ADR-1\n- **Verified**: 2026-12-20\n\n## Review Triggers\n- Major protocol shift.\n",
                encoding="utf-8",
            )
            report = audit_repository(root, today=date(2026, 12, 26))
            self.assertEqual(report["status"], "healthy")
            self.assertEqual(report["stale_files"], [])
            self.assertEqual(report["missing_review_triggers"], [])
            self.assertEqual(report["missing_layer_headers"], [])
            self.assertEqual(report["unindexed_docs"], [])
            self.assertEqual(report["documents"][0]["layer"], "L2")
            self.assertEqual(report["documents"][0]["tier"], 2)
            self.assertEqual(report["documents"][0]["latest_verified"], "2026-12-26")
            self.assertTrue(all(report["governance_checks"].values()))

    def test_backwards_compatible_with_legacy_tier_headers(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "AGENTS.md").write_text(
                "# AGENTS.md\n"
                "- **Tier**: 2\n"
                "- **Verified**: 2026-12-09\n"
                "- **Review-After-Days**: 90\n\n"
                "## Tier 0 — Hard Invariants\n"
                "## Evolution Proposal Duty\n"
                "Observe -> Propose -> Ratify -> Verify\n",
                encoding="utf-8",
            )
            report = audit_repository(root, today=date(2026, 12, 9))
            self.assertEqual(report["status"], "healthy")
            self.assertEqual(report["documents"][0]["layer"], "L2")
            self.assertEqual(report["documents"][0]["tier"], 2)

    def test_flags_stale_constraints_and_missing_review_triggers(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "docs" / "decisions").mkdir(parents=True)
            (root / "AGENTS.md").write_text(
                "# AGENTS.md\nVerified: 2026-01-01\nReview-After-Days: 60\n",
                encoding="utf-8",
            )
            (root / "docs" / "decisions" / "ADR-2-ossified.md").write_text(
                "# ADR-2\n- Verified: 2026-12-05\n\n## Decision\nNo review trigger section.\n",
                encoding="utf-8",
            )
            report = audit_repository(root, today=date(2026, 12, 9))
            self.assertEqual(report["status"], "review_recommended")
            self.assertIn("AGENTS.md", report["stale_files"])
            self.assertIn("AGENTS.md", report["missing_layer_headers"])
            self.assertIn("docs/decisions/ADR-2-ossified.md", report["missing_review_triggers"])
            self.assertFalse(report["governance_checks"]["l0_invariants_declared"])
            self.assertFalse(report["governance_checks"]["tier0_invariants_declared"])
            self.assertFalse(report["governance_checks"]["agent_evolution_duty_declared"])

    def test_audits_all_docs_and_catches_unindexed_orphan_docs(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "docs").mkdir(parents=True)
            (root / "AGENTS.md").write_text(
                "# AGENTS.md\n- **Layer**: L2\n- **Verified**: 2026-12-26\n- **Review-After-Days**: 90\n"
                "## L0 · Hard Invariants\n## Evolution Proposal\nObserve -> Propose -> Ratify -> Verify\n"
                "## Documentation Map\n- `docs/THEORETICAL-FOUNDATIONS.md`\n",
                encoding="utf-8",
            )
            (root / "docs" / "THEORETICAL-FOUNDATIONS.md").write_text(
                "# Charter\n- **Layer**: L1\n- **Verified**: 2026-12-26\n- **Review-After-Days**: 90\n"
                "## Review Triggers\n- Shift.\n",
                encoding="utf-8",
            )
            (root / "docs" / "ORPHAN-GUIDE.md").write_text(
                "# Orphan\n- **Layer**: L2\n- **Verified**: 2026-12-26\n- **Review-After-Days**: 90\n"
                "No triggers section here.\n",
                encoding="utf-8",
            )
            report = audit_repository(root, today=date(2026, 12, 26))
            audited = {d["file"] for d in report["documents"]}
            self.assertIn("docs/THEORETICAL-FOUNDATIONS.md", audited)
            self.assertIn("docs/ORPHAN-GUIDE.md", audited)
            self.assertEqual(report["status"], "review_recommended")
            self.assertIn("docs/ORPHAN-GUIDE.md", report["missing_review_triggers"])
            self.assertIn("docs/ORPHAN-GUIDE.md", report["unindexed_docs"])


if __name__ == "__main__":
    unittest.main()
