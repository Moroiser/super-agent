"""Read-only clock and native HOT publication signals for the private console."""
import math
import re
import subprocess


def clock_check():
    row = {"id": "host-clock", "label": "主机校时", "ok": False}
    try:
        reply = subprocess.run(
            ["ntpq", "-n", "-c", "rv 0 leap,stratum,offset"],
            capture_output=True, text=True, timeout=3, check=True,
        )
        fields = dict(re.findall(r"\b(leap|stratum|offset)=([^,\s]+)", reply.stdout))
        leap = fields["leap"]
        stratum = int(fields["stratum"])
        offset = float(fields["offset"])
        if not math.isfinite(offset) or leap not in {"00", "01", "10", "11"}:
            raise ValueError("invalid NTP response")
        if leap == "11" or not 1 <= stratum <= 15:
            return {**row, "detail": "未同步 · 未选中可用的时间源"}
        return {**row, "ok": True, "detail": f"已选源 · 层级 {stratum} · 偏差 {offset:+.1f} ms"}
    except (KeyError, ValueError, OSError, subprocess.SubprocessError):
        return {**row, "detail": "校时状态未采集"}


# Discovery and publication use different clocks. Exclude future timestamps.
PUBLICATIONS = """
BEGIN READ ONLY;
SET LOCAL statement_timeout = '2s';
SELECT count(*) FILTER (WHERE discovered_at BETWEEN now()-interval '7 days' AND now()),
       count(*) FILTER (WHERE published_at BETWEEN now()-interval '7 days' AND now()
                         AND selected AND visibility='public' AND backfill IS FALSE),
       (SELECT to_char(max(published_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          FROM publications
         WHERE selected AND visibility='public' AND backfill IS FALSE AND published_at <= now())
  FROM publications
 WHERE discovered_at BETWEEN now()-interval '7 days' AND now()
    OR published_at BETWEEN now()-interval '7 days' AND now();
COMMIT;
"""


def publication_snapshot(sources):
    rows = []
    for source in sources:
        if not source.get("monitor_publications"):
            continue
        row = {"id": source["id"], "label": source["label"], "available": False}
        rows.append(row)
        container = source.get("container", "")
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", container):
            continue
        try:
            reply = subprocess.run(
                ["docker", "exec", container, "sh", "-c",
                 'exec psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"',
                 "publication-status", PUBLICATIONS],
                capture_output=True, text=True, timeout=5, check=True,
            )
            discovered, selected, latest = reply.stdout.strip().split("|")
            row.update(available=True, discovered=int(discovered), selected=int(selected),
                       latest=latest or None)
        except (ValueError, OSError, subprocess.SubprocessError):
            continue
    return rows
