#!/usr/bin/env python3
"""Read-only projection of existing AI call ledgers. Never inspect/emit credentials."""
from __future__ import annotations
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.request import urlopen
import json
import re
import sqlite3
import subprocess

MODEL_RE = re.compile(r"^[\w./:+-]{1,96}$", re.UNICODE)
WINDOW_HOURS = 24
SQL_HOT = """
SELECT a.service, coalesce(a.model, '<unknown>') AS model,
       count(*)::bigint AS calls,
       count(*) FILTER (WHERE a.status='received')::bigint AS succeeded,
       count(*) FILTER (WHERE a.status='failed')::bigint AS failed,
       count(*) FILTER (WHERE a.status NOT IN ('received','failed'))::bigint AS pending,
       coalesce(sum(nullif(a.usage->>'prompt_tokens','')::bigint),0)::bigint AS tokens_in,
       coalesce(sum(nullif(a.usage->>'completion_tokens','')::bigint),0)::bigint AS tokens_out,
       coalesce(sum(coalesce((a.usage->'prompt_tokens_details'->>'cached_tokens')::bigint,
                             (a.usage->>'prompt_cache_hit_tokens')::bigint,0)),0)::bigint AS tokens_cached,
       max(a.started_at)::text AS latest_at
FROM receipt_attempts a
WHERE a.origin='live' AND a.started_at >= now() - interval '24 hours'
GROUP BY a.service, a.model ORDER BY calls DESC, a.service, model
"""
# Docker executes psql with the existing container's DB config: no external DB password is read/copied.
def hot_usage(container: str) -> list[dict]:
    if not re.fullmatch(r"[a-z0-9-]{4,64}", container): raise ValueError("invalid container")
    result = subprocess.run(
        ["docker", "exec", container, "sh", "-c",
         'psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F "|" -c "$1"', "mcskin-usage", SQL_HOT],
        capture_output=True, text=True, timeout=8, check=False,
    )
    if result.returncode: raise RuntimeError("existing receipt ledger inaccessible")
    rows = []
    for line in result.stdout.splitlines():
        values = line.split("|", 9)
        if len(values) != 10: raise ValueError("invalid receipt aggregate")
        service,model,calls,success,failed,pending,inp,out,cached,latest = values
        rows.append(dict(service=safe_model(service),model=safe_model(model),calls=int(calls),succeeded=int(success),
                         failed=int(failed), pending=int(pending),input_tokens=int(inp),
                         output_tokens=int(out), tokens_cached=int(cached), latest_at=latest or None))
    return rows

def dsa_usage(db_path: str) -> list[dict]:
    """Use DSA's native llm_usage, one entry per recorded request (no estimated failures)."""
    since = (datetime.now(timezone.utc) - timedelta(hours=WINDOW_HOURS)).strftime("%Y-%m-%d %H:%M:%S")
    with sqlite3.connect("file:" + db_path + "?mode=ro", uri=True, timeout=1) as conn:
        rows = conn.execute("""
            SELECT model, count(*) AS calls,
                   coalesce(sum(coalesce(normalized_prompt_tokens, prompt_tokens)),0),
                   coalesce(sum(coalesce(normalized_completion_tokens, completion_tokens)),0),
                   coalesce(sum(coalesce(normalized_cache_read_tokens,0)),0),
                   max(called_at)
            FROM llm_usage
            WHERE called_at >= ?
            GROUP BY model ORDER BY calls DESC LIMIT 12
        """,(since,)).fetchall()
    return [dict(model=safe_model(model), calls=int(count), succeeded=None,
                 failed=None, pending=None, input_tokens=int(inp), output_tokens=int(out),
                 tokens_cached=int(cached), latest_at=last + "Z" if last else None)
            for model,count,inp,out,cached,last in rows]


def openclaw_usage(db_path: str) -> list[dict]:
    """Aggregate only usage fields from OpenClaw's existing assistant transcript events.
    Never expose message content, sessions, prompts, or private channel identities.
    OpenClaw counts are *response records*, including tool turns, not HTTP retries.
    """
    since = int((datetime.now(timezone.utc) - timedelta(hours=WINDOW_HOURS)).timestamp()*1000)
    grouped: dict[str,dict] = {}
    with sqlite3.connect("file:" + db_path + "?mode=ro", uri=True, timeout=1) as conn:
        for content, created_at in conn.execute(
            "SELECT event_json,created_at FROM transcript_events WHERE created_at >= ?",
            (since,)
        ):
            try:
                message = json.loads(content).get("message") or {}
                usage = message.get("usage")
                if message.get("role") != "assistant" or not isinstance(usage,dict):
                    continue
                model = safe_model(str(message.get("provider") or "unknown") + "/" +
                                   str(message.get("model") or "unknown"))
                row = grouped.setdefault(model, dict(
                    model=model, calls=0, succeeded=0, failed=0, pending=None,
                    input_tokens=0, output_tokens=0, tokens_cached=0, latest_at=None,
                ))
                row["calls"] += 1
                if message.get("stopReason") == "error": row["failed"] += 1
                else: row["succeeded"] += 1
                row["input_tokens"] += int(usage.get("input") or 0)
                row["output_tokens"] += int(usage.get("output") or 0)
                row["tokens_cached"] += int(usage.get("cacheRead") or 0)
                time_at = datetime.fromtimestamp(int(created_at)/1000, timezone.utc).isoformat()
                if not row["latest_at"] or time_at > row["latest_at"]: row["latest_at"] = time_at
            except (ValueError,TypeError,KeyError,json.JSONDecodeError):
                continue
    return sorted(grouped.values(),key=lambda x:x["calls"],reverse=True)[:12]


def mcskin_journal_usage(unit: str = "mcskin.service") -> list[dict]:
    """Read native systemd journal records for aggregate model calls only."""
    if unit != "mcskin.service": raise ValueError("unexpected systemd unit")
    result = subprocess.run(
        ["journalctl", "-u", unit, "--since", "24 hours ago", "-n", "3000", "--no-pager", "-o", "cat"],
        check=False, timeout=6, text=True, capture_output=True,
    )
    if result.returncode: raise RuntimeError("MCSkin native journal inaccessible")
    aggregated = {}
    for line in result.stdout.splitlines():
        prefix = "[mcskin-ai-usage] "
        if not line.startswith(prefix): continue
        try:
            event = json.loads(line[len(prefix):])
            model = safe_model(event.get("model"))
            stamp = event.get("ts")
            if not stamp or not model: continue
            stamp_time = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
            if stamp_time < datetime.now(timezone.utc)-timedelta(hours=WINDOW_HOURS): continue
            row = aggregated.setdefault(model, dict(
                model=model,calls=0,succeeded=0,failed=0,pending=0,
                input_tokens=0,output_tokens=0,tokens_cached=0,latest_at=None,
            ))
            row["calls"] += 1
            row["succeeded" if event.get("ok") is True else "failed"] += 1
            if event.get("input_tokens") is not None:row["input_tokens"] += int(event["input_tokens"])
            if event.get("output_tokens") is not None:row["output_tokens"] += int(event["output_tokens"])
            if not row["latest_at"] or stamp > row["latest_at"]:row["latest_at"]=stamp
        except (TypeError,ValueError,KeyError,json.JSONDecodeError):
            continue
    for row in aggregated.values():
        if row["model"] == "image-01":
            row["input_tokens"]=None
            row["output_tokens"]=None
    return sorted(aggregated.values(),key=lambda r:r["calls"],reverse=True)[:12]


def safe_model(value):
    candidate = str(value or "")
    return candidate if MODEL_RE.fullmatch(candidate) else "未识别型号"

def configured_json_model(filename: str, key: str) -> str | None:
    """Read only a narrow predeclared public model identifier, not credentials."""
    if key != "agents.defaults.model.primary": return None
    try:
        with open(filename,encoding="utf-8") as source:
            doc = json.load(source)
        value = doc["agents"]["defaults"]["model"]["primary"]
        return safe_model(value) if isinstance(value,str) else None
    except (OSError,ValueError,KeyError,TypeError):
        return None


def configured_model(filename: str, key: str) -> str | None:
    try:
        with open(filename,encoding="utf-8") as handle:
            for line in handle:
                if line.startswith(key+"="):
                    model=line.split("=",1)[1].strip().strip('"\'')
                    return safe_model(model) if model else None
    except OSError: pass
    return None

def sqlite_ai_runs_usage(db_path: str) -> list[dict]:
    with sqlite3.connect("file:" + db_path + "?mode=ro", uri=True, timeout=1) as conn:
        conn.row_factory=sqlite3.Row
        # Stored ISO 8601 UTC dates sort lexicographically; compare against same format.
        since=(datetime.now(timezone.utc)-timedelta(hours=WINDOW_HOURS)).strftime("%Y-%m-%dT%H:%M:%S")
        rows=conn.execute("""
        SELECT model, count(*) calls,
               sum(CASE WHEN status='completed' THEN 1 ELSE 0 END) succeeded,
               sum(CASE WHEN status IN ('failed','error') THEN 1 ELSE 0 END) failed,
               sum(CASE WHEN status IN ('queued','pending','running','processing') THEN 1 ELSE 0 END) pending,
               coalesce(sum(input_tokens),0) input_tokens, coalesce(sum(output_tokens),0) output_tokens,
               max(created_at) latest_at
        FROM ai_runs WHERE created_at >= ?
        GROUP BY model ORDER BY calls DESC LIMIT 12
        """,(since,)).fetchall()
    return [{**dict(row), "model":safe_model(row["model"])} for row in rows]

def api_status(url) -> dict:
    with urlopen(url,timeout=2) as f:
        if f.status!=200: raise RuntimeError("status not 200")
        payload=json.load(f)
    return {"ai_enabled":payload.get("aiEnabled") is True,"backend":safe_model(payload.get("backend") or "")}

def source(label, kind, get_rows, config=None, url=None, app_status=False, status_url=None):
    item={"id":kind,"label":label,"window_hours":WINDOW_HOURS,"source":"原生调用记录" if get_rows is not None else "服务状态接口",
          "configured_model":config,"link":url}
    try:
        if get_rows is not None:
            item["models"]=get_rows()
            item["status"]="available"
            item["calls"]=sum(row["calls"] for row in item["models"])
            item["tokens_in"]=sum(row["input_tokens"] or 0 for row in item["models"])
            item["tokens_out"]=sum(row["output_tokens"] or 0 for row in item["models"])
            item["tokens_cached"]=sum(row.get("tokens_cached",0) for row in item["models"])
            item["inflight"]=sum(row["pending"] for row in item["models"]) if all(row["pending"] is not None for row in item["models"]) else None
        elif app_status:
            state=api_status(status_url)
            item.update(status="available",models=[],calls=None,tokens_in=None,tokens_out=None,
                        inflight=None,ai_enabled=state["ai_enabled"],backend=state["backend"])
    except (OSError,RuntimeError,ValueError,sqlite3.Error,subprocess.TimeoutExpired,KeyError) as exc:
        # Avoid logging detailed driver errors / connection strings into the owner-facing dashboard.
        item.update(status="unavailable",models=[],calls=None,tokens_in=None,tokens_out=None,inflight=None,
                    reason=type(exc).__name__)
    return item

def usage_sources(config_dir: Path) -> list[dict]:
    """Resolve missing display labels from the existing project registry."""
    from runtime_registration import load_runtime_catalog
    return load_runtime_catalog(config_dir).get("ai_usage_sources", [])


def ai_usage_snapshot(specs) -> dict:
    """Discover source adapters from the existing runtime manifest, never from frozen UI arrays."""
    sources = []
    for spec in specs:
        adapter=spec["adapter"]
        config=spec.get("config") or {}
        selected=(configured_json_model(config.get("path", ""), config.get("key", "")) if config.get("type")=="json" else configured_model(config.get("path", ""), config.get("key", ""))) if config else None
        args={"label":spec["label"], "kind":spec["id"], "config":selected, "url":spec.get("link")}
        if adapter == "sqlite-ai-runs":
            data=source(**args, get_rows=lambda p=spec["db"]:sqlite_ai_runs_usage(p))
        elif adapter == "postgres-receipt-attempts":
            data=source(**args, get_rows=lambda c=spec["container"]:hot_usage(c))
        elif adapter == "dsa-llm-usage":
            data=source(**args, get_rows=lambda p=spec["db"]:dsa_usage(p))
        elif adapter == "openclaw-transcripts":
            data=source(**args, get_rows=lambda p=spec["db"]:openclaw_usage(p))
        elif adapter == "mcskin-journal":
            data=source(**args, get_rows=lambda:mcskin_journal_usage(spec.get("unit","mcskin.service")))
            try:
                live=api_status(spec["status_url"])
                data["ai_enabled"]=live["ai_enabled"]
                data["backend"]=live["backend"]
            except (OSError,RuntimeError,ValueError):
                data["ai_enabled"]=None
        elif adapter == "example-coach-config":
            # Optional external AI Coach is opt-in and stores encrypted credentials in
            # its own secure config. Never read or expose those credentials.
            path=Path(config.get("path", "")).parent / "coach.json"
            state=json.loads(path.read_text()) if path.exists() else {}
            enabled=bool(state.get("enabled"))
            p=state.get("provider") or "fixture"
            model=(state.get("models") or {}).get(p)
            data=source(**{**args, "config":safe_model(str(model)) if model else None},get_rows=None)
            data.update(status="available",source="原生 AI Coach 配置",ai_enabled=enabled,
                        backend=safe_model(str(p)),models=[],calls=None,tokens_in=None,
                        tokens_out=None,inflight=None)
        elif adapter == "service-capability":
            endpoint=spec["status_url"]
            if not endpoint.startswith("http://127.0.0.1:"): continue
            data=source(**args, get_rows=None, app_status=True, status_url=endpoint)
        else:
            continue
        sources.append(data)
    return dict(generated_at=datetime.now(timezone.utc).isoformat(),window_hours=WINDOW_HOURS,
                sources=sources, note="已有 24 小时调用账本，非供应商全账户用量、费用或并发限额。")

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("config_dir", type=Path)
    print(json.dumps(ai_usage_snapshot(usage_sources(parser.parse_args().config_dir)),ensure_ascii=False))
