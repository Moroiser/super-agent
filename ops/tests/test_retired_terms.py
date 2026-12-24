"""Unit tests for retired-term enforcement in ops/audit-public-boundary.py."""
from __future__ import annotations

import importlib.util
import pathlib
import tempfile
import unittest

AUDIT_PATH = pathlib.Path(__file__).resolve().parents[1] / "audit-public-boundary.py"
SPEC = importlib.util.spec_from_file_location("audit_public_boundary", AUDIT_PATH)
assert SPEC and SPEC.loader
audit_mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(audit_mod)


class RetiredTermsAuditTests(unittest.TestCase):
    def _seed_glossary(self, root: pathlib.Path) -> None:
        (root / "docs").mkdir(parents=True, exist_ok=True)
        (root / "docs/GLOSSARY.md").write_text(
            "# Glossary\n\n"
            "## Retired terms\n\n"
            "| Retired term | Use instead |\n"
            "|---|---|\n"
            "| `Mother Chassis` | core |\n"
            "| `Server Infra` | instance repository |\n"
            "| `ADR-00` | subject-named document |\n",
            encoding="utf-8",
            newline="\n",
        )

    def test_detects_retired_terms_and_ignores_glossary_and_server_infrastructure(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            self._seed_glossary(root)
            (root / "README.md").write_text(
                "# Demo\n\nServer Infrastructure works cleanly.\n",
                encoding="utf-8",
                newline="\n",
            )
            ok_report = audit_mod.audit_repository(root, check_living_constraints=False)
            self.assertTrue(ok_report["passed"], ok_report["blocking_findings"])
            self.assertEqual(ok_report["retired_terms_checked"], 3)

            (root / "docs/BAD.md").write_text(
                "# Bad\n\nUses Mother Chassis, Server Infra, and ADR-0015.\n",
                encoding="utf-8",
                newline="\n",
            )
            bad_report = audit_mod.audit_repository(root, check_living_constraints=False)
            self.assertFalse(bad_report["passed"])
            cats = [f["category"] for f in bad_report["blocking_findings"]]
            self.assertEqual(cats.count("retired_term"), 3, bad_report["blocking_findings"])


    def test_external_glossary_path_enforces_retired_terms_in_companion_repo(self):
        with tempfile.TemporaryDirectory() as tmp_core, tempfile.TemporaryDirectory() as tmp_comp:
            core_root = pathlib.Path(tmp_core)
            comp_root = pathlib.Path(tmp_comp)
            self._seed_glossary(core_root)
            (comp_root / "README.md").write_text(
                "# Companion\n\nBuilt on Mother Chassis.\n",
                encoding="utf-8",
                newline="\n",
            )
            rep = audit_mod.audit_repository(
                comp_root,
                check_living_constraints=False,
                glossary_path=core_root / "docs/GLOSSARY.md",
            )
            self.assertFalse(rep["passed"])
            self.assertEqual(rep["retired_terms_checked"], 3)
            self.assertEqual([f["category"] for f in rep["blocking_findings"]], ["retired_term"])


if __name__ == "__main__":
    unittest.main()
