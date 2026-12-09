"""Measure one storage target independently of other health checks."""
import pathlib
import subprocess


def directory_size(path: pathlib.Path, *, single_fs: bool = False) -> int | None:
    if not path.exists():
        return 0
    command = ["du", "-s", "-B1"]
    if single_fs:
        command.append("-x")
    try:
        completed = subprocess.run(
            [*command, "--", str(path)],
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            check=False,
            timeout=20,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if completed.returncode != 0:
        return None
    try:
        return int(completed.stdout.split()[0])
    except (ValueError, IndexError):
        return None
