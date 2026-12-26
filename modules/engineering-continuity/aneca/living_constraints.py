#!/usr/bin/env python3
"""Living Constraints & Bounded Self-Optimization Auditor (ANECA).

Audits all layered governance & documentation artifacts (`AGENTS.md`, `DESIGN.md`,
`docs/*.md`, and any `docs/decisions/ADR-*.md`) so engineering constraints neither
ossify into stale dogma, drift silently without human ratification, nor leave
unindexed orphan documents outside `AGENTS.md`.

Zero external dependencies (Python 3.11+ stdlib only). Read-only by design:
flags stale baselines, missing `Layer: L0–L3 / Non-Normative` headers, missing
review triggers, and unindexed docs so AI agents surface evidence-backed
Evolution Proposals for human co-decision.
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
LAYER_RE = re.compile(
    r"(?im)^\s*(?:-\s*)?\**(?:Layer|Tier)\**\s*[:：]\s*\**(?:(Non-Normative)|L?(0|1|2|3))\b"
)
TRIGGERS_HEADING_RE = re.compile(r"(?im)^##+\s*(?:\d+\.\s*)?(?:Review\s+triggers|复审触发|Evolution\s+triggers)")
L0_MARKER_RE = re.compile(r"(?i)\bL0\b|Tier\s*0|Hard\s+Invariants|不可自动放宽")
EVOLUTION_DUTY_RE = re.compile(r"(?i)Evolution\s+Proposal|Observe\s*(?:→|->)\s*Propose|人机共决|co-decide")


def _parse_iso_date(raw: str) -> date | None:
    try:
        return date.fromisoformat(raw)
    except ValueError:
        return None


def _parse_layer(text: str) -> tuple[str | None, int | None]:
    m = LAYER_RE.search(text)
    if not m:
        return None, None
    if m.group(1):
        return "Non-Normative", None
    num = int(m.group(2))
    return f"L{num}", num


def audit_document(path: Path, rel: str, *, today: date, default_max_age_days: int = 90) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8", errors="replace")
    verified_matches = VERIFIED_RE.findall(text)
    parsed_dates = [d for d in (_parse_iso_date(m) for m in verified_matches) if d is not None]
    latest_verified = max(parsed_dates) if parsed_dates else None

    days_match = REVIEW_DAYS_RE.search(text)
    max_age_days = int(days_match.group(1)) if days_match else default_max_age_days

    layer, tier = _parse_layer(text)

    age_days = (today - latest_verified).days if latest_verified else None
    stale = bool(age_days is not None and age_days > max_age_days)

    is_adr_file = "/decisions/ADR-" in f"/{rel}" or rel.startswith("docs/decisions/ADR-")
    requires_review_triggers = bool(
        is_adr_file
        or (rel != "AGENTS.md" and layer in {"L1", "L2", "Non-Normative"})
    )
    has_review_triggers = bool(TRIGGERS_HEADING_RE.search(text))

    recommendations: list[str] = []
    if layer is None and not is_adr_file:
        recommendations.append("Add an explicit `- **Layer**: L1|L2|L3|Non-Normative` metadata header.")
    if latest_verified is None:
        recommendations.append("Add an explicit `Verified: YYYY-MM-DD` stamp so freshness can be audited.")
    elif stale:
        recommendations.append(
            f"Last verified {age_days}d ago (threshold {max_age_days}d). "
            "Surface an evidence-backed Evolution Proposal for human review rather than obeying or mutating silently."
        )
    if requires_review_triggers and not has_review_triggers:
        recommendations.append("Add a `## Review Triggers` section defining concrete conditions for revisiting this document.")

    return {
        "file": rel,
        "layer": layer,
        "tier": tier,
        "latest_verified": latest_verified.isoformat() if latest_verified else None,
        "age_days": age_days,
        "review_after_days": max_age_days,
        "stale": stale,
        "is_adr": requires_review_triggers,
        "has_review_triggers": has_review_triggers if requires_review_triggers else None,
        "recommendations": recommendations,
    }


def _discover_targets(root: Path) -> list[Path]:
    seen: set[Path] = set()
    targets: list[Path] = []

    def add(p: Path) -> None:
        rp = p.resolve()
        if p.is_file() and rp not in seen:
            seen.add(rp)
            targets.append(p)

    add(root / "AGENTS.md")
    add(root / "DESIGN.md")

    docs_dir = root / "docs"
    if docs_dir.is_dir():
        for doc in sorted(docs_dir.glob("*.md")):
            add(doc)
        decisions_dir = docs_dir / "decisions"
        if decisions_dir.is_dir():
            for adr in sorted(decisions_dir.glob("ADR-*.md")):
                add(adr)
    return targets


def _find_unindexed_docs(root: Path, targets: list[Path], agents_text: str) -> list[str]:
    if not agents_text:
        return []
    # Only enforce documentation-map coverage when AGENTS.md declares a Documentation Map
    # (or references at least one docs/ path), preserving compatibility with minimal fixture repos.
    has_doc_map = bool(re.search(r"(?i)Documentation\s+Map|文档地图|docs/", agents_text))
    if not has_doc_map:
        return []
    unindexed: list[str] = []
    for p in targets:
        rel = p.relative_to(root).as_posix()
        if rel == "AGENTS.md" or rel.startswith("docs/decisions/"):
            continue
        if rel not in agents_text and p.name not in agents_text:
            unindexed.append(rel)
    return unindexed


def audit_repository(
    repo_root: Path,
    *,
    today: date | None = None,
    default_max_age_days: int = 90,
) -> dict[str, Any]:
    ref_today = today or date.today()
    root = repo_root.resolve()
    targets = _discover_targets(root)

    agents_md = root / "AGENTS.md"
    agents_text = agents_md.read_text(encoding="utf-8", errors="replace") if agents_md.is_file() else ""
    l0_ok = bool(L0_MARKER_RE.search(agents_text))
    governance_checks = {
        "agents_md_present": agents_md.is_file(),
        "l0_invariants_declared": l0_ok,
        "tier0_invariants_declared": l0_ok,
        "agent_evolution_duty_declared": bool(EVOLUTION_DUTY_RE.search(agents_text)),
    }

    docs = [
        audit_document(p, p.relative_to(root).as_posix(), today=ref_today, default_max_age_days=default_max_age_days)
        for p in targets
    ]
    stale_files = [d["file"] for d in docs if d["stale"]]
    missing_triggers = [d["file"] for d in docs if d["is_adr"] and not d["has_review_triggers"]]
    missing_verified = [d["file"] for d in docs if d["latest_verified"] is None]
    missing_layer = [
        d["file"] for d in docs
        if d["layer"] is None and not d["file"].startswith("docs/decisions/")
    ]
    unindexed_docs = _find_unindexed_docs(root, targets, agents_text)

    healthy = (
        all(governance_checks.values())
        and not stale_files
        and not missing_triggers
        and not missing_verified
        and not missing_layer
        and not unindexed_docs
    )

    return {
        "schema_version": 2,
        "audited_on": ref_today.isoformat(),
        "repo_root": str(root),
        "status": "healthy" if healthy else "review_recommended",
        "governance_checks": governance_checks,
        "summary": {
            "documents_audited": len(docs),
            "stale_count": len(stale_files),
            "missing_review_triggers_count": len(missing_triggers),
            "missing_verified_date_count": len(missing_verified),
            "missing_layer_count": len(missing_layer),
            "unindexed_docs_count": len(unindexed_docs),
        },
        "stale_files": stale_files,
        "missing_review_triggers": missing_triggers,
        "missing_verified_dates": missing_verified,
        "missing_layer_headers": missing_layer,
        "unindexed_docs": unindexed_docs,
        "documents": docs,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Audit Living Constraints freshness, L0-L3 layer headers, doc-map coverage, and review triggers.")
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
