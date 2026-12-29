#!/usr/bin/env python3
"""Public Framework Boundary, Secret, Link & Living Constraints Auditor.

Zero-dependency hygiene gate shipped with the public Super Agent repository.
Verifies:
  1. Zero embedded secret patterns (private keys, API keys, PATs);
  2. Zero hardcoded local workstation paths (e.g. Windows user profile paths);
  3. Zero broken relative Markdown links across all docs;
  4. Zero unreviewed binary assets outside approved `docs/assets/preview-*.png`;
  5. Healthy `aneca.living_constraints` governance (`L0` invariants, Agent
     Evolution Proposal duty, `Verified` freshness, and ADR `## Review Triggers`).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import pathlib
import re
import sys
from typing import Any

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]

SECRET_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("pem_private_key", re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----")),
    ("aws_access_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("github_pat", re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b")),
    ("github_fine_pat", re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b")),
    ("anthropic_key", re.compile(r"\bsk-ant-[A-Za-z0-9\-_]{20,}\b")),
    ("openai_key", re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9\-_]{24,}\b")),
    ("google_api_key", re.compile(r"\bAIza[0-9A-Za-z\-_]{35}\b")),
    ("slack_token", re.compile(r"\bxox[baprs]-[0-9A-Za-z\-]{10,}\b")),
]

LOCAL_PATH_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("windows_user_path", re.compile(r"[A-Za-z]:\\Users\\")),
]

MD_LINK_PATTERN = re.compile(r"\[[^\]]*\]\(([^)]+)\)")
FENCED_CODE_PATTERN = re.compile(r"```[\s\S]*?```")
ALLOWLIST = frozenset({"ops/audit-public-boundary.py"})
DEFAULT_HOST_DENYLIST = pathlib.Path("/etc/super-agent/public-audit-denylist.txt")


def load_denylist_terms(denylist_path: pathlib.Path | None = None) -> tuple[str | None, list[str]]:
    cand = denylist_path
    if cand is None:
        env_p = os.environ.get("SUPER_AGENT_AUDIT_DENYLIST_FILE", "").strip()
        if env_p:
            cand = pathlib.Path(env_p)
        elif DEFAULT_HOST_DENYLIST.is_file():
            cand = DEFAULT_HOST_DENYLIST
    if cand is None or not cand.is_file():
        return None, []
    try:
        raw_lines = cand.read_text(encoding="utf-8").splitlines()
    except OSError:
        return None, []
    terms: list[str] = []
    for line in raw_lines:
        item = line.strip()
        if not item or item.startswith("#"):
            continue
        terms.append(item)
    return str(cand), terms


def load_retired_terms(
    root: pathlib.Path,
    glossary_path: pathlib.Path | None = None,
) -> list[tuple[str, re.Pattern[str]]]:
    glossary = glossary_path if glossary_path is not None else (root / "docs" / "GLOSSARY.md")
    if not glossary.is_file():
        return []
    text = glossary.read_text(encoding="utf-8", errors="replace")
    m = re.search(r"^##\s+Retired terms\b([\s\S]*?)(?=^##\s+|\Z)", text, re.MULTILINE)
    if not m:
        return []
    section = m.group(1)
    patterns: list[tuple[str, re.Pattern[str]]] = []
    for line in section.splitlines():
        row = re.match(r"^\|\s*`([^`]+)`\s*\|", line.strip())
        if not row:
            continue
        term = row.group(1).strip()
        if not term:
            continue
        if term == "Server Infra":
            pat = re.compile(r"Server Infra(?!structure)")
        elif term == "ADR-00":
            pat = re.compile(r"ADR-00")
        elif re.fullmatch(r"[A-Za-z0-9 _-]+", term):
            pat = re.compile(re.escape(term), re.IGNORECASE)
        else:
            pat = re.compile(re.escape(term))
        patterns.append((term, pat))
    return patterns


def _is_binary(raw: bytes) -> bool:
    return bool(raw) and b"\x00" in raw[:8192]



def _extract_markdown_anchors(text: str) -> set[str]:
    anchors: set[str] = set()
    cleaned = FENCED_CODE_PATTERN.sub("", text)
    for m in re.finditer(r"^#{1,6}\s+(.+)$", cleaned, flags=re.M):
        raw = m.group(1).strip()
        for em in re.finditer(r"\{#([^}]+)\}", raw):
            anchors.add(em.group(1).strip().lower())
        heading = re.sub(r"\{#[^}]+\}", "", raw).strip()
        heading = re.sub(r"[`*_~]", "", heading)
        slug = re.sub(r"[^\w\u4e00-\u9fff\s-]", "", heading.lower()).strip()
        slug = re.sub(r"\s+", "-", slug)
        if slug:
            anchors.add(slug)
    for hid in re.findall(r'id=["\']([^"\']+)["\']', cleaned):
        anchors.add(hid.strip().lower())
    return anchors


def audit_repository(
    root: pathlib.Path,
    *,
    check_living_constraints: bool = True,
    denylist_path: pathlib.Path | None = None,
    glossary_path: pathlib.Path | None = None,
) -> dict[str, Any]:
    root = root.resolve()
    denylist_source, denylist_terms = load_denylist_terms(denylist_path)
    denylist_folded = [(term, term.casefold()) for term in denylist_terms]
    retired_terms = load_retired_terms(root, glossary_path=glossary_path)
    findings: list[dict[str, Any]] = []
    binaries: list[dict[str, Any]] = []
    text_files_scanned = 0

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in {".git", "node_modules", "__pycache__", "dist"})
        filenames.sort()
        for fname in filenames:
            fpath = pathlib.Path(dirpath) / fname
            rel = fpath.relative_to(root).as_posix()
            if " " in rel:
                findings.append({"category": "space_in_path", "file": rel, "line": 0, "detail": "Paths must not contain spaces"})
            if rel.endswith((".pyc", ".pyo")):
                continue
            raw = fpath.read_bytes()

            if _is_binary(raw):
                binaries.append({
                    "file": rel,
                    "size_bytes": len(raw),
                    "sha256": hashlib.sha256(raw).hexdigest()[:16],
                })
                if not re.fullmatch(r"(?:docs/assets/preview-[a-z0-9-]+\.png|portal/type/[a-z0-9-]+\.woff2)", rel):
                    findings.append({
                        "category": "unreviewed_binary_asset",
                        "file": rel,
                        "line": 0,
                        "detail": f"Unreviewed binary file ({len(raw)} bytes)",
                    })
                continue

            text_files_scanned += 1
            if raw.startswith(b"\xef\xbb\xbf"):
                findings.append({"category": "format:utf8_bom", "file": rel, "line": 0, "detail": "UTF-8 BOM not allowed"})
            if b"\r\n" in raw:
                findings.append({"category": "format:crlf", "file": rel, "line": 0, "detail": "CRLF line endings not allowed (use LF)"})
            if raw and not raw.endswith(b"\n"):
                findings.append({"category": "format:no_trailing_newline", "file": rel, "line": 0, "detail": "File must end with trailing LF"})
            if rel.endswith(".json"):
                try:
                    json.loads(raw.decode("utf-8"))
                except Exception as exc:
                    findings.append({"category": "format:invalid_json", "file": rel, "line": 0, "detail": f"Invalid JSON: {exc}"})
            if rel in ALLOWLIST:
                continue
            text = raw.decode("utf-8", errors="replace")

            for lineno, line in enumerate(text.splitlines(), start=1):
                for name, pat in SECRET_PATTERNS:
                    if pat.search(line):
                        findings.append({"category": f"secret:{name}", "file": rel, "line": lineno, "detail": f"Matched {name}"})
                for name, pat in LOCAL_PATH_PATTERNS:
                    if pat.search(line):
                        findings.append({"category": f"local_path:{name}", "file": rel, "line": lineno, "detail": f"Matched {name}"})
                if denylist_folded:
                    folded = line.casefold()
                    for idx, (_orig, needle) in enumerate(denylist_folded, start=1):
                        if needle in folded:
                            findings.append({
                                "category": "private_boundary_denylist",
                                "file": rel,
                                "line": lineno,
                                "detail": f"Matched host-local private denylist entry #{idx}",
                            })
                if retired_terms and rel != "docs/GLOSSARY.md" and not rel.startswith("ops/tests/"):
                    for term, rpat in retired_terms:
                        if rpat.search(line):
                            findings.append({
                                "category": "retired_term",
                                "file": rel,
                                "line": lineno,
                                "detail": f"Matched retired term `{term}` (see docs/GLOSSARY.md)",
                            })

            if rel.endswith(".md"):
                cleaned = FENCED_CODE_PATTERN.sub("", text)
                for lineno, line in enumerate(cleaned.splitlines(), start=1):
                    for match in MD_LINK_PATTERN.finditer(line):
                        target = match.group(1).strip().split()[0]
                        if not target or target.startswith(("#", "http://", "https://", "mailto:")):
                            continue
                        parts = target.split("#", 1)
                        target_rel = parts[0].split("?", 1)[0]
                        anchor_frag = parts[1].strip().lower() if len(parts) == 2 else ""
                        if not target_rel:
                            continue
                        resolved_target = (fpath.parent / target_rel).resolve()
                        if not resolved_target.exists():
                            findings.append({
                                "category": "broken_markdown_link",
                                "file": rel,
                                "line": lineno,
                                "detail": f"Broken relative link: {target}",
                            })
                        elif anchor_frag and resolved_target.is_file() and resolved_target.suffix == ".md":
                            t_anchors = _extract_markdown_anchors(resolved_target.read_text(encoding="utf-8", errors="ignore"))
                            if anchor_frag not in t_anchors:
                                findings.append({
                                    "category": "broken_markdown_anchor",
                                    "file": rel,
                                    "line": lineno,
                                    "detail": f"Broken markdown anchor: {target}",
                                })

    living_report: dict[str, Any] | None = None
    if check_living_constraints:
        aneca_dir = root / "modules" / "engineering-continuity"
        if aneca_dir.is_dir():
            prev_dont_write = sys.dont_write_bytecode
            sys.dont_write_bytecode = True
            sys.path.insert(0, str(aneca_dir))
            try:
                from aneca.living_constraints import audit_repository as audit_living  # type: ignore

                living_report = audit_living(root)
                if living_report.get("status") != "healthy":
                    findings.append({
                        "category": "living_constraints_review_needed",
                        "file": "AGENTS.md",
                        "line": 0,
                        "detail": f"Living constraints status={living_report.get('status')}",
                    })
            finally:
                if sys.path and sys.path[0] == str(aneca_dir):
                    sys.path.pop(0)
                sys.dont_write_bytecode = prev_dont_write

    return {
        "target": str(root),
        "text_files_scanned": text_files_scanned,
        "binary_files": binaries,
        "denylist_active": bool(denylist_terms),
        "denylist_entries_checked": len(denylist_terms),
        "retired_terms_checked": len(retired_terms),
        "living_constraints_status": living_report.get("status") if living_report else "skipped",
        "blocking_findings_count": len(findings),
        "blocking_findings": findings,
        "passed": len(findings) == 0,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Audit public repository boundaries, links, secrets, and living constraints.")
    parser.add_argument("--root", type=pathlib.Path, default=REPO_ROOT, help="Repository root to audit")
    parser.add_argument("--skip-living-constraints", action="store_true", help="Skip ANECA living constraints freshness check")
    parser.add_argument("--denylist", type=pathlib.Path, default=None, help="Optional local private denylist file (never committed to Git)")
    parser.add_argument("--glossary", type=pathlib.Path, default=None, help="Optional external GLOSSARY.md path for cross-repository retired-term checks")
    args = parser.parse_args(argv)

    report = audit_repository(
        args.root,
        check_living_constraints=not args.skip_living_constraints,
        denylist_path=args.denylist,
        glossary_path=args.glossary,
    )
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
