"""Portable native CLI uses explicit instance paths and preserves host authorization."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import subprocess
import sys
import unittest
from unittest.mock import patch

from aneca import cli


class CliBoundaryTests(unittest.TestCase):
    def test_native_cli_requires_explicit_instance_and_reads_rules(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "config").mkdir()
            (root / "config/project-registry.json").write_text('{"projects":[{"id":"demo"}]}')
            (root / "AGENTS.md").write_text("# Rules\n\nCurrent rules.\n\n## More\n")
            state = root / "state"
            state.mkdir()
            args = [sys.executable, "-m", "aneca.cli", "--root", str(root), "--state", str(state), "context", "demo"]
            completed = subprocess.run(args, capture_output=True, text=True, check=True)
            self.assertEqual(json.loads(completed.stdout)["guide"]["instructions"], "Current rules.")
            self.assertEqual(list(state.iterdir()), [])
            self.assertNotEqual(subprocess.run([sys.executable, "-m", "aneca.cli", "context"], capture_output=True).returncode, 0)

    def test_unprivileged_write_is_rejected_without_creating_state(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            with patch.multiple(cli, ROOT=root, STATE=root), patch.object(cli.os, "geteuid", return_value=1000):
                with self.assertRaises(PermissionError):
                    cli.main(["start", "demo", "test", "--note", "attempt"])
            self.assertEqual(list(root.iterdir()), [])

    def test_native_wrapper_does_not_accept_path_overrides_in_action_arguments(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            with self.assertRaises(SystemExit):
                cli.run(root=root, state=root, argv=["--state", str(root / "elsewhere"), "status"])
            self.assertEqual(list(root.iterdir()), [])

    def test_exclusive_lock_acquires_and_releases(self):
        with TemporaryDirectory() as directory:
            lock_path = Path(directory) / 'write.lock'
            with lock_path.open('a+') as fh, cli._exclusive_lock(fh):
                fh.write('ok')
            self.assertEqual(lock_path.read_text(), 'ok')

    def test_help_flag_works_without_instance_paths(self):
        top = subprocess.run([sys.executable, "-m", "aneca.cli", "--help"], capture_output=True, text=True)
        self.assertEqual(top.returncode, 0)
        self.assertIn("--root", top.stdout)
        self.assertIn("--state", top.stdout)
        sub = subprocess.run([sys.executable, "-m", "aneca.cli", "start", "--help"], capture_output=True, text=True)
        self.assertEqual(sub.returncode, 0)
        self.assertIn("--note", sub.stdout)
