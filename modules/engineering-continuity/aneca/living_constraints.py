#!/usr/bin/env python3
"""Living Constraints & Bounded Self-Optimization Auditor (ANECA).

Audits Tiered Constraints (`AGENTS.md`, `docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md`,
and `docs/decisions/ADR-*.md`) so engineering constraints neither ossify into
stale dogma nor drift silently without human ratification.

Zero external dependencies (Python 3.11+ stdlib only). Read-only by design:
flags stale baselines and missing review triggers so AI agents surface
evidence-backed Evolution Proposals for human co-decision.
"""
from __future__ import annotations

import argparse
from datetime import date
import json
from pathlib import Path
import re
import sys
from typing import Any

VERIFIED_RE = re.compile(r"(?i)\b(?:Verified|Reviewed|Revised|Updated)[*`_\s]*[:：][*`_\s]*(\d{4}-\d{2}-\d{2})")
REVIEW_DAYS_RE = re.compile(r"(?i)\bReview-After-Days[*`_\s]*[:：][*`_\s]*(\d{1,4})")
TIER_RE = re.compile(r"(?i)\b(?:Tier|Layer)[*`_\s]*[:：][*`_\s]*(?:L)?(0|1|2|3)\b")
TRIGGERS_HEADING_RE = re.compile(r"(?im)^##+\s*(?:\d+\.\s*)?(?:Review\s+triggers|复审触发|Evolution\s+triggers)")
TIER0_MARKER_RE = re.compile(r"(?i)L0\b|Tier\s*0|Hard\s+Invariants|不可自动放宽")
EVOLUTION_DUTY_RE = re.compile(r"(?i)Evolution\s+Proposal|Observe\s*(?:→|->)\s*Propose|人机共决|co-decide")


def _parse_iso_date(raw: str) -> date | None:
    try:
        return date.fromisoformat(raw)
    except ValueError:
        return None


def audit_document(path: Path, rel: str, *, today: date, default_max_age_days: int = 90) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8", errors="replace")
    verified_matches = VERIFIED_RE.findall(text)
    parsed_dates = [d for d in (_parse_iso_date(m) for m in verified_matches) if d is not None]
    latest_verified = max(parsed_dates) if parsed_dates else None

    days_match = REVIEW_DAYS_RE.search(text)
    max_age_days = int(days_match.group(1)) if days_match else default_max_age_days

    tier_match = TIER_RE.search(text)
    tier = int(tier_match.group(1)) if tier_match else None

    age_days = (today - latest_verified).days if latest_verified else None
    stale = bool(age_days is not None and age_days > max_age_days)
    charter_docs = {
        "docs/ARCHITECTURE-BOUNDARY.md",
        "docs/THEORETICAL-FOUNDATIONS.md",
        "docs/THEORETICAL-FOUNDATIONS.zh-CN.md",
        "docs/RELEASE-POLICY.md",
        "docs/GLOSSARY.md",
        "docs/PERSPECTIVES.md",
        "docs/PERSPECTIVES.zh-CN.md",
    }
    is_adr = "/decisions/ADR-" in f"/{rel}" or rel.startswith("docs/decisions/ADR-") or rel in charter_docs
    has_review_triggers = bool(TRIGGERS_HEADING_RE.search(text))

    recommendations: list[str] = []
    if latest_verified is None:
        recommendations.append("Add an explicit `Verified: YYYY-MM-DD` stamp so freshness can be audited.")
    elif stale:
        recommendations.append(
            f"Last verified {age_days}d ago (threshold {max_age_days}d). "
            "Surface an evidence-backed Evolution Proposal for human review rather than obeying or mutating silently."
        )
    if is_adr and not has_review_triggers:
        recommendations.append("Add a `## Review Triggers` section defining concrete conditions for revisiting this decision.")

    return {
        "file": rel,
        "tier": tier,
        "latest_verified": latest_verified.isoformat() if latest_verified else None,
        "age_days": age_days,
        "review_after_days": max_age_days,
        "stale": stale,
        "is_adr": is_adr,
        "has_review_triggers": has_review_triggers if is_adr else None,
        "recommendations": recommendations,
    }


def audit_repository(
    repo_root: Path,
    *,
    today: date | None = None,
    default_max_age_days: int = 90,
) -> dict[str, Any]:
    ref_today = today or date.today()
    root = repo_root.resolve()
    targets: list[Path] = []

    agents_md = root / "AGENTS.md"
    if agents_md.is_file():
        targets.append(agents_md)
    for rel_doc in (
        "docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md",
        "docs/THEORETICAL-FOUNDATIONS.md",
        "docs/THEORETICAL-FOUNDATIONS.zh-CN.md",
        "docs/PERSPECTIVES.md",
        "docs/PERSPECTIVES.zh-CN.md",
        "docs/GLOSSARY.md",
        "docs/ARCHITECTURE-BOUNDARY.md",
        "docs/RELEASE-POLICY.md",
    ):
        doc_path = root / rel_doc
        if doc_path.is_file():
            targets.append(doc_path)
    decisions_dir = root / "docs" / "decisions"
    if decisions_dir.is_dir():
        targets.extend(sorted(decisions_dir.glob("ADR-*.md")))

    records = [
        audit_document(p, p.relative_to(root).as_posix(), today=ref_today, default_max_age_days=default_max_age_days)
        for p in targets
    ]

    agents_text = agents_md.read_text(encoding="utf-8", errors="replace") if agents_md.is_file() else ""
    governance_checks = {
        "agents_md_present": agents_md.is_file(),
        "tier0_invariants_declared": bool(TIER0_MARKER_RE.search(agents_text)),
        "agent_evolution_duty_declared": bool(EVOLUTION_DUTY_RE.search(agents_text)),
    }

    stale_files = [r["file"] for r in records if r["stale"]]
    missing_triggers = [r["file"] for r in records if r["is_adr"] and not r["has_review_triggers"]]
    missing_dates = [r["file"] for r in records if r["latest_verified"] is None]
    missing_governance = [k for k, ok in governance_checks.items() if not ok]

    needs_review = bool(stale_files or missing_triggers or missing_dates or missing_governance)
    return {
        "schema_version": 1,
        "audited_on": ref_today.isoformat(),
        "repo_root": str(root),
        "status": "review_recommended" if needs_review else "healthy",
        "governance_checks": governance_checks,
        "summary": {
            "documents_audited": len(records),
            "stale_count": len(stale_files),
            "missing_review_triggers_count": len(missing_triggers),
            "missing_verified_date_count": len(missing_dates),
        },
        "stale_files": stale_files,
        "missing_review_triggers": missing_triggers,
        "missing_verified_dates": missing_dates,
        "documents": records,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Audit living constraints, verification freshness, and ADR review triggers."
    )
    parser.add_argument("--root", type=Path, default=Path.cwd(), help="Repository root to audit")
    parser.add_argument("--max-age-days", type=int, default=90, help="Default freshness window in days")
    parser.add_argument("--strict", action="store_true", help="Exit 1 when review_recommended")
    args = parser.parse_args(argv)

    report = audit_repository(args.root, default_max_age_days=args.max_age_days)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if args.strict and report["status"] != "healthy":
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
