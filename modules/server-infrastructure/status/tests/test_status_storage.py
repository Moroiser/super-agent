import pathlib
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from status.storage_usage import directory_size


class DirectorySizeTest(unittest.TestCase):
    def test_one_slow_target_does_not_prevent_other_samples(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory)
            (path / "sample").write_bytes(b"sample")
            with patch("status.storage_usage.subprocess.run", side_effect=subprocess.TimeoutExpired("du", 20)) as run:
                self.assertIsNone(directory_size(path, single_fs=True))
                self.assertIn("-x", run.call_args.args[0])
            self.assertGreater(directory_size(path), 0)
            self.assertEqual(directory_size(path / "missing"), 0)


if __name__ == "__main__":
    unittest.main()
