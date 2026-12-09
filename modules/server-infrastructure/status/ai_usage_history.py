"""Time buckets from registered native usage ledgers. Never persist prompt, key or error text."""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
import json
import re
import sqlite3
import subprocess

from .ai_usage import safe_model

INTERVAL = 900
HISTORY_DAYS = 14
UTC = timezone.utc
TIMEOUT = 7
CONTAINER = re.compile(r"[a-z0-9][a-z0-9-]{3,63}\Z")
SAFE_ID = re.compile(r"[A-Za-z0-9_.:/+-]{1,96}\Z")

SOURCE_LABELS = {
    "sqlite-ai-runs": "主站 AI 任务账本",
    "dsa-llm-usage": "DSA 原生调用账本",
    "postgres-receipt-attempts": "HOT 原生尝试回执",
    "postgres-receipt-backup": "HOT 停机前回执备份",
    "mcskin-journal": "MCSkin 原生日志",
    "dsh-session-usage": "DSH 已保存模型响应",
    "unmetered": "暂无可汇总账本",
}

BLOCK = re.compile(r"deepseek_offpeak_only|deepseek_peak_window|deepseek fallback is gated", re.I)
LIMIT = re.compile(r"429|rate.limit|quota", re.I)
STATUS_SQL = """CASE WHEN status='received' THEN 'ok'
    WHEN status='failed' AND error ~* 'deepseek_offpeak_only|deepseek_peak_window|deepseek fallback is gated' THEN 'blocked'
    WHEN status='failed' AND error ~* '429|rate.limit|quota' THEN 'limited'
    WHEN status='failed' THEN 'failed' ELSE 'unknown' END"""
TOKEN_KEYS = ("prompt_tokens", "completion_tokens")


def safe_id(value):
    return value if isinstance(value, str) and SAFE_ID.fullmatch(value) else "unknown"


def timestamp(value):
    if isinstance(value, (int, float)):
        return int(value / 1000 if value > 10**11 else value)
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return int((parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)).timestamp())


def number(value):
    try:
        n = int(value)
        return n if 0 <= n < 10**15 else 0
    except (ValueError, TypeError, OverflowError):
        return 0


def vendor(service, model, state):
    service = safe_id(service).lower()
    model = (model or "").lower()
    if state == "blocked":
        return "router"
    if service == "llm" and state != "ok":
        return "unattributed"
    if "minimax" in service or model.startswith(("minimax", "openai/minimax")):
        return "minimax"
    if service == "deepseek-account":
        return service
    if "deepseek" in service or "deepseek" in model:
        return "deepseek"
    if service == "jina":
        return "jina"
    return service


class Buckets:
    def __init__(self, start, end, source):
        self.start, self.end, self.source = start, end, source
        self.rows = defaultdict(lambda: [0, 0, 0, 0, 0])
        self.first = None
        self.last = None

    def observe(self, value):
        when = timestamp(value)
        self.first = min(when, self.first) if self.first is not None else when
        self.last = max(when, self.last) if self.last is not None else when
        return when

    def add(self, when, service, model, api, state, count, inp, out, cached, measured):
        provider = vendor(service, model, state)
        key = (when // INTERVAL * INTERVAL, self.source, provider, safe_model(model) if model else "—",
               api or "unknown", state)
        for index, value in enumerate((count, inp, out, cached, measured)):
            self.rows[key][index] += number(value)

    def event(self, when, service, model, api, state, inp=None, out=None, cached=None):
        when = self.observe(when)
        if self.start <= when < self.end:
            self.add(when, service, model, api, state, 1, inp, out, cached,
                     inp is not None or out is not None)


def command(args, **kwargs):
    return subprocess.check_output(args, stderr=subprocess.DEVNULL, timeout=TIMEOUT,
                                   text=True, **kwargs)


def sanitized_token_sql(field):
    return f"CASE WHEN ({field}) ~ '^[0-9]{{1,12}}$' THEN ({field})::bigint END"


def hot_live(spec, b):
    container = spec["container"]
    if not CONTAINER.fullmatch(container):
        raise ValueError("invalid HOT container")
    inp, out = (sanitized_token_sql("usage->>'" + field + "'") for field in TOKEN_KEYS)
    cached = sanitized_token_sql("coalesce(usage->>'prompt_cache_hit_tokens',usage#>>'{prompt_tokens_details,cached_tokens}')")
    query = f"""BEGIN READ ONLY; SET LOCAL statement_timeout='4500ms';
        SELECT min(started_at),max(started_at) FROM receipt_attempts WHERE origin='live';
        WITH attempts AS (
            SELECT floor(extract(epoch FROM started_at)/{INTERVAL})::bigint*{INTERVAL} AS t,
                   service, coalesce(model,'') AS model, {STATUS_SQL} AS state,
                   {inp} AS inp, {out} AS out, {cached} AS cached
            FROM receipt_attempts
            WHERE origin='live' AND started_at>=to_timestamp({b.start}) AND started_at<to_timestamp({b.end})
        )
        SELECT t,service,model,state,count(*),coalesce(sum(inp),0),coalesce(sum(out),0),
               coalesce(sum(cached),0),count(*) FILTER (WHERE inp IS NOT NULL OR out IS NOT NULL)
        FROM attempts GROUP BY 1,2,3,4; ROLLBACK;"""
    raw = command(["docker", "exec", container, "sh", "-c",
                   'psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F "|" -c "$1"',
                   "ai-usage-history", query])
    for line in raw.splitlines():
        parts = line.split("|")
        if len(parts) == 2 and parts[0]:
            b.observe(parts[0])
            b.observe(parts[1])
        elif len(parts) == 9:
            sec, service, model, state, *counts = parts
            b.add(int(sec), service, model, "reader" if service == "jina" else "chat-completions", state, *counts)


# Exact per-project/stage quantiles cannot be reconstructed from 15-minute sums.
# Query the same native ledger; do not persist individual requests or prompt text.
WORKLOAD_FIELDS = ("attempts", "logical", "ok", "measured", "input", "output", "cached",
                   "input_p50", "input_p95", "input_p99", "output_p95", "context_max",
                   "context_gt16k", "context_gt32k")


def hot_workload(spec, start, end):
    container = spec["container"]
    if not CONTAINER.fullmatch(container):
        raise ValueError("invalid HOT container")
    inp, out = (sanitized_token_sql("a.usage->>'" + field + "'") for field in TOKEN_KEYS)
    cached = sanitized_token_sql("coalesce(a.usage->>'prompt_cache_hit_tokens',a.usage#>>'{prompt_tokens_details,cached_tokens}')")
    query = f"""BEGIN READ ONLY; SET LOCAL statement_timeout='4500ms';
        WITH calls AS (
            SELECT a.receipt_id, r.purpose, a.status, {inp} AS i, {out} AS o, {cached} AS c
            FROM receipt_attempts a JOIN receipts r ON r.id=a.receipt_id
            WHERE a.origin='live' AND a.model IS NOT NULL AND a.service <> 'jina'
            AND a.started_at>=to_timestamp({int(start)}) AND a.started_at<to_timestamp({int(end)})
        ), samples AS (
            SELECT *, CASE WHEN status='received' AND i IS NOT NULL AND o IS NOT NULL THEN i END AS si,
                      CASE WHEN status='received' AND i IS NOT NULL AND o IS NOT NULL THEN o END AS so
            FROM calls
        )
        SELECT CASE WHEN grouping(purpose)=1 THEN '__all__' ELSE purpose END,
               count(*),count(DISTINCT receipt_id),count(*) FILTER(WHERE status='received'),count(si),
               coalesce(sum(i),0),coalesce(sum(o),0),coalesce(sum(CASE WHEN i IS NOT NULL THEN least(i,coalesce(c,0)) END),0),
               percentile_disc(.5) WITHIN GROUP(ORDER BY si),percentile_disc(.95) WITHIN GROUP(ORDER BY si),
               percentile_disc(.99) WITHIN GROUP(ORDER BY si),percentile_disc(.95) WITHIN GROUP(ORDER BY so),
               max(si+so),count(*) FILTER(WHERE si+so>16384),count(*) FILTER(WHERE si+so>32768)
        FROM samples GROUP BY GROUPING SETS ((purpose),()) ORDER BY grouping(purpose) DESC,count(*) DESC;
        SELECT '__ingest__',count(*),sum(found_count),sum(new_count),
               (SELECT count(*) FROM articles WHERE discovered_at>=to_timestamp({int(start)}) AND discovered_at<to_timestamp({int(end)})),
               (SELECT count(*) FROM article_revisions WHERE created_at>=to_timestamp({int(start)}) AND created_at<to_timestamp({int(end)}))
        FROM fetch_runs WHERE started_at>=to_timestamp({int(start)}) AND started_at<to_timestamp({int(end)});
        ROLLBACK;"""
    raw = command(["docker", "exec", container, "sh", "-c",
                   'psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F "|" -c "$1"',
                   "ai-workload", query])
    rows, ingest = [], None
    for line in raw.splitlines():
        parts = line.split("|")
        if parts[0] == "__ingest__" and len(parts) == 6:
            ingest = {k: (int(v) if v else None) for k,v in zip(("fetch_runs","found","new","discovered","revisions"),parts[1:])}
            continue
        if len(parts) != len(WORKLOAD_FIELDS)+1:
            raise ValueError("invalid workload row")
        rows.append(dict(purpose=safe_id(parts[0]), **{key: (int(value) if value else None)
                          for key,value in zip(WORKLOAD_FIELDS,parts[1:])}))
    if not rows or rows[0]["purpose"] != "__all__":
        raise ValueError("missing workload rollup")
    return dict(rows=rows,ingest=ingest)


def hot_model_config(spec):
    # Existing AIHOT native modelSources resolves default/env/admin settings.
    # The registered database container belongs to the same native Compose project.
    container = spec["id"] + "-api-1"
    if not CONTAINER.fullmatch(container) or spec["container"] != spec["id"] + "-db-1":
        raise ValueError("unregistered HOT API container")
    script = """import { modelSources, capabilities } from '/app/packages/backend/src/editorial/models.ts';
import { MODELS } from '/app/packages/backend/src/providers/llm.ts';
import { sql } from '/app/packages/backend/src/db.ts';
try { const current=await modelSources(); console.log(JSON.stringify(Object.entries(capabilities()).map(([key,c])=>{
const selected=current[key],m=MODELS[selected?.model]; return {capability:key,purposes:c.purposes,preset:selected?.model,model:m?.model,source:selected?.source,effort:m?.extra?.reasoning_effort,budget:m?.reasoningTokens};
}))); } finally {await sql.end()}"""
    raw = json.loads(command(["docker","exec",container,"node","--input-type=module","-e",script]))
    if not isinstance(raw,list) or len(raw)>96:
        raise ValueError("invalid HOT model config")
    return [dict(capability=safe_id(r["capability"]),purposes=[safe_id(x) for x in r["purposes"]],
                 preset=safe_id(r.get("preset")),model=safe_model(r.get("model")),source=safe_id(r.get("source")),
                 effort=safe_id(r["effort"]) if r.get("effort") else None,
                 budget=number(r["budget"]) if r.get("budget") is not None else None) for r in raw]


def hot_backup(spec, b, backup_root):
    path = Path(spec["backup"]).resolve(strict=True)
    if backup_root is None or not path.is_relative_to(Path(backup_root).resolve()) or not path.is_file():
        raise ValueError("unregistered backup path")
    cutoff = int(path.stat().st_mtime)
    if cutoff <= b.start:
        return cutoff
    reader = spec["restore_container"]
    if not CONTAINER.fullmatch(reader) or path.stat().st_size > 250 * 1024**2:
        raise ValueError("unsupported backup")
    with path.open("rb") as handle:
        # pg_restore runs against stdin and stdout only. Its native DB is never contacted.
        raw = command(["docker", "exec", "-i", reader, "pg_restore", "--data-only",
                       "--table=receipt_attempts", "-f", "-"], stdin=handle)
    columns = None
    found = False
    for line in raw.splitlines():
        if line.startswith("COPY public.receipt_attempts "):
            columns = line.split("(", 1)[1].split(")", 1)[0].split(", ")
            found = True
            continue
        if line == r"\.":
            columns = None
            continue
        if not columns:
            continue
        row = dict(zip(columns, line.split("\t")))
        if row.get("origin") != "live":
            continue
        status = row["status"]
        error = row["error"]
        if status == "received":
            state = "ok"
        elif status == "failed":
            state = "blocked" if BLOCK.search(error) else "limited" if LIMIT.search(error) else "failed"
        else:
            state = "unknown"
        usage = json.loads(row["usage"]) if row["usage"] != r"\N" else {}
        service = row["service"]
        b.event(row["started_at"], service, row["model"] if row["model"] != r"\N" else None,
                "reader" if service == "jina" else "chat-completions", state,
                usage.get(TOKEN_KEYS[0]), usage.get(TOKEN_KEYS[1]),
                usage.get("prompt_cache_hit_tokens") or (usage.get("prompt_tokens_details") or {}).get("cached_tokens"))
    if not found:
        raise ValueError("backup has no receipt table")
    return cutoff


def sqlite_usage(spec, b):
    dsa = spec["adapter"] == "dsa-llm-usage"
    table, stamp_field = ("llm_usage", "called_at") if dsa else ("ai_runs", "created_at")
    select = ("called_at,provider,model,'recorded',coalesce(normalized_prompt_tokens,prompt_tokens),"
              "coalesce(normalized_completion_tokens,completion_tokens),normalized_cache_read_tokens,call_type") if dsa else (
              "coalesce(started_at,created_at),provider,model,status,input_tokens,output_tokens,NULL,task_type")
    start = datetime.fromtimestamp(b.start, UTC).strftime("%Y-%m-%d %H:%M:%S" if dsa else "%Y-%m-%dT%H:%M:%S")
    end = datetime.fromtimestamp(b.end, UTC).strftime("%Y-%m-%d %H:%M:%S" if dsa else "%Y-%m-%dT%H:%M:%S")
    with sqlite3.connect(Path(spec["db"]).as_uri() + "?mode=ro", uri=True, timeout=1) as db:
        first,last = db.execute(f"SELECT min({stamp_field}), max({stamp_field}) FROM {table}").fetchone()
        for ts in (first,last):
            if ts is not None:
                b.observe(ts)
        rows = db.execute(f"SELECT {select} FROM {table} WHERE {stamp_field}>=? AND {stamp_field}<?", (start,end))
        for when, provider, model, status, inp, out, cached, api in rows:
            state = {"completed":"ok", "failed":"failed", "error":"failed", "recorded":"recorded"}.get(status,"unknown")
            b.event(when,provider,model,safe_id(api),state,inp,out,cached)


def mcskin(spec, b):
    if spec["unit"] != "mcskin.service":
        raise ValueError("invalid usage journal")
    raw = command(["journalctl","-u",spec["unit"],f"--since=@{b.start}",f"--until=@{b.end}",
                   "--no-pager","-n","12000","-o","cat"])
    prefix = "[mcskin-ai-usage] "
    for line in raw.splitlines():
        if not line.startswith(prefix):
            continue
        try:
            row = json.loads(line[len(prefix):])
            b.event(row["ts"],"minimax",row.get("model"),"image" if row.get("kind") == "image" else "text",
                    "ok" if row.get("ok") else "failed",row.get("input_tokens"),row.get("output_tokens"))
        except (ValueError, TypeError, KeyError):
            continue


def scalar_field(value, name, depth=0):
    if not isinstance(value, dict) or depth > 3:
        return None
    if isinstance(value.get(name), str):
        return value[name]
    for child in value.values():
        found = scalar_field(child, name, depth+1)
        if found:
            return found
    return None


def dsh(spec, b):
    home = Path(spec["sessions"]).resolve(strict=True)
    paths = sorted((p for p in home.rglob("*.v4.jsonl.zstd")
                    if not p.is_symlink() and p.stat().st_mtime >= b.start),
                   key=lambda p: p.stat().st_mtime, reverse=True)
    complete = len(paths) <= 120
    for path in paths[:120]:
        # Bound decompression per file. Keep only structured assistant usage fields.
        if path.stat().st_size > 3 * 1024**2:
            complete = False
            continue
        seen = set()
        with subprocess.Popen(["zstdcat", "--", str(path)], stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL) as worker:
            consumed = 0
            while line := worker.stdout.readline(512 * 1024):
                consumed += len(line)
                if consumed > 18 * 1024**2 or not line.endswith(b"\n"):
                    complete = False
                    worker.kill()
                    break
                try:
                    row = json.loads(line)
                    if row.get("type") != "assistant/message":
                        continue
                    data = row["data"]
                    message = data["message"]
                    src = message.get("source")
                    key = message.get("id") or row["seq"]
                    model, provider = scalar_field(src,"model"), scalar_field(src,"provider")
                    if key in seen or not model or not provider:
                        continue
                    seen.add(key)
                    usage = data.get("usage") or {}
                    b.event(row["time"],provider,model,safe_id(scalar_field(src,"api")),"recorded",
                            usage.get("inputTokens"),usage.get("outputTokens"),usage.get("cacheReadTokens"))
                except (ValueError, TypeError, KeyError, AttributeError):
                    continue
            if worker.wait(timeout=TIMEOUT) != 0:
                complete = False
    return complete


def snapshot(specs, now=None, previous=None, *, backup_root=None, day_offset_hours=8):
    end = int((now or datetime.now(UTC)).timestamp())
    midnight = datetime.fromtimestamp(end,timezone(timedelta(hours=day_offset_hours))).replace(hour=0, minute=0, second=0, microsecond=0)
    start = int((midnight-timedelta(days=HISTORY_DAYS)).timestamp())
    sources, all_rows = [], []
    workload_end = int(midnight.timestamp())
    workload_start = workload_end - 7*86400
    workloads = []
    old_sources = {item["id"]:item for item in (previous or {}).get("sources",[]) if item.get("id")}
    old_rows = defaultdict(list)
    for row in (previous or {}).get("rows",[]):
        if len(row) == 11 and start <= row[0] < end:
            old_rows[row[1]].append(row)
    for spec in specs:
        sid, adapter = spec["id"], spec["adapter"]
        if adapter not in SOURCE_LABELS:
            continue
        source = dict(id=sid,label=spec["label"],source=SOURCE_LABELS[adapter],
                      coverage_start=None,coverage_end=None,last=None,state="unavailable")
        b = Buckets(start,end,sid)
        try:
            cutoff, state = end, "available"
            if adapter == "unmetered":
                sources.append(source)
                continue
            if adapter == "postgres-receipt-attempts":
                hot_live(spec,b)
            elif adapter == "postgres-receipt-backup":
                cutoff, state = hot_backup(spec,b,backup_root), "backup"
            elif adapter in ("dsa-llm-usage","sqlite-ai-runs"):
                sqlite_usage(spec,b)
            elif adapter == "mcskin-journal":
                mcskin(spec,b)
            elif adapter == "dsh-session-usage" and not dsh(spec,b):
                state = "partial"
            # Successful query with zero data stays distinguishable from a failure.
            begin = max(start,b.first) if b.first is not None and b.first < cutoff else start
            source.update(coverage_start=begin,coverage_end=cutoff,last=b.last,state=state)
            all_rows.extend([*key,*counts] for key,counts in b.rows.items())
        except (OSError,sqlite3.Error,subprocess.SubprocessError,ValueError,TypeError,KeyError,AttributeError):
            old = old_sources.get(sid)
            if old and old.get("coverage_end"):
                source.update(coverage_start=old["coverage_start"],coverage_end=old["coverage_end"],
                              last=old.get("last"),state="stale")
                all_rows.extend(old_rows[sid])
        sources.append(source)
        if adapter == "postgres-receipt-attempts":
            workload = dict(id=sid,label=spec["label"],state="unavailable",rows=[])
            try:
                workload.update(state="available",**hot_workload(spec,workload_start,workload_end))
            except (OSError,subprocess.SubprocessError,ValueError,TypeError,KeyError):
                pass
            try:
                workload["configuration"] = hot_model_config(spec)
            except (OSError,subprocess.SubprocessError,ValueError,TypeError,KeyError,AttributeError):
                workload["configuration"] = None
            workloads.append(workload)
    return dict(schema_version=1,generated_at=end,start=start,end=end,interval=INTERVAL,
                sources=sources,rows=sorted(all_rows),
                workload=dict(start=workload_start,end=workload_end,projects=workloads))
