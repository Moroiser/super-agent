import pathlib
import subprocess
import sys
import unittest
from unittest.mock import patch

from status.site_diagnostics import clock_check, publication_snapshot


def result(output):
    return subprocess.CompletedProcess([], 0, stdout=output)


class SiteDiagnosticsTest(unittest.TestCase):
    @patch("status.site_diagnostics.subprocess.run")
    def test_clock_selection_and_invalid_responses(self, run):
        for output, ok in [
            ("leap=00, stratum=3, offset=-0.75", True),
            ("leap=11, stratum=16, offset=0", False),
            ("leap=00, stratum=3, offset=nan", False),
            ("", False),
        ]:
            with self.subTest(output=output):
                run.return_value = result(output)
                self.assertEqual(clock_check()["ok"], ok)

    @patch("status.site_diagnostics.subprocess.run")
    def test_failed_site_does_not_mask_zero_or_stop_next_site(self, run):
        run.side_effect = [subprocess.TimeoutExpired("psql", 5), result("78|0|\n")]
        sites = [
            {"id": name, "label": name, "container": "pg-" + name,
             "monitor_publications": name != "disabled"}
            for name in ["disabled", "offline", "quiet"]
        ]
        missing, quiet = publication_snapshot(sites)
        self.assertFalse(missing["available"])
        self.assertNotIn("selected", missing)
        self.assertTrue(quiet["available"])
        self.assertEqual((quiet["discovered"], quiet["selected"], quiet["latest"]), (78, 0, None))
        self.assertEqual(run.call_count, 2)
