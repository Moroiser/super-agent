import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from instance_overlay import apply_instance_overlay


class InstanceOverlayTests(unittest.TestCase):
    def test_copies_regular_files_and_skips_git_and_rejects_symlinks(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            overlay = root / "overlay"
            release = root / "release"
            (overlay / "shared/fields/custom").mkdir(parents=True)
            (overlay / ".git").mkdir()
            (overlay / ".git/HEAD").write_text("ref: refs/heads/main\n")
            (overlay / "shared/fields/custom/vertical.js").write_text("export const X = 1;\n")
            (release / "shared/fields").mkdir(parents=True)
            applied = apply_instance_overlay(overlay, release)
            self.assertEqual(applied, ["shared/fields/custom/vertical.js"])
            self.assertTrue((release / "shared/fields/custom/vertical.js").is_file())
            self.assertFalse((release / ".git/HEAD").exists())

            (overlay / "bad-link").symlink_to("/etc/passwd")
            with self.assertRaises(RuntimeError):
                apply_instance_overlay(overlay, release)


if __name__ == "__main__":
    unittest.main()
