import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

from status import ai_usage_history as history
from status.ai_usage import usage_sources, hot_usage, source
import json
import tempfile


class UsageHistoryTests(unittest.TestCase):
    def test_registered_hot_labels_are_resolved_for_usage_and_publications(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "runtime.json").write_text(json.dumps({"ai_usage_sources":[{"id":"examplehot","adapter":"postgres-receipt-attempts"}]}))
            (root / "project-registry.json").write_text(json.dumps({"projects":[{"id":"examplehot","label":"更名测试"}]}))
            self.assertEqual(usage_sources(root)[0]["label"], "更名测试")

    def test_hot_summary_preserves_reported_cache_and_all_model_rows(self):
        # HOT native usage is a subset of prompt tokens, never additional input.
        from subprocess import CompletedProcess
        raw = "\n".join(
            f"minimax|model-{i}|3|2|1|0|100|20|40|2026-12-07 04:00:00+00"
            for i in range(13)
        )
        with patch("status.ai_usage.subprocess.run", return_value=CompletedProcess([], 0, raw, "")) as run:
            item = source("HOT", "hot", lambda: hot_usage("hot-db-1"))
        self.assertEqual(item["status"], "available")
        self.assertEqual(item["calls"], 39)
        self.assertEqual(item["tokens_in"], 1300)
        self.assertEqual(item["tokens_out"], 260)
        self.assertEqual(item["tokens_cached"], 520)
        self.assertEqual(item["models"][0]["tokens_cached"], 40)
        query = run.call_args.args[0][-1]
        self.assertIn("prompt_tokens_details", query)
        self.assertIn("prompt_cache_hit_tokens", query)
        self.assertNotIn("LIMIT 12", query)

    def test_hot_summary_distinguishes_same_model_at_two_native_services(self):
        from subprocess import CompletedProcess
        raw = ("llm|MiniMax-M4|5|0|5|0|0|0|0|2026-12-07 04:00:00+00\n"
               "minimax|MiniMax-M4|45|17|28|0|120|30|40|2026-12-07 04:01:00+00")
        with patch("status.ai_usage.subprocess.run", return_value=CompletedProcess([], 0, raw, "")) as run:
            item = source("HOT", "hot", lambda: hot_usage("hot-db-1"))
        self.assertEqual(item["status"], "available")
        self.assertEqual(item["calls"], 50)
        self.assertEqual([(r["service"], r["model"], r["failed"]) for r in item["models"]],
                         [("llm", "MiniMax-M4", 5), ("minimax", "MiniMax-M4", 28)])
        self.assertIn("GROUP BY a.service, a.model", run.call_args.args[0][-1])

    def test_bucket_separates_upstream_unknown_gate_and_tokens(self):
        b = history.Buckets(0, 3600, "hot")
        b.add(31, "llm", "MiniMax-M4", "chat-completions", "blocked", 2, 0, 0, 0, 0)
        b.add(42, "llm", "MiniMax-M4", "chat-completions", "limited", 1, 0, 0, 0, 0)
        b.add(53, "deepseek", "deepseek-flash", "chat-completions", "ok", 1, 19, 7, 2, 1)
        self.assertEqual(list(b.rows.values()), [[2,0,0,0,0],[1,0,0,0,0],[1,19,7,2,1]])
        self.assertEqual([r[2] for r in b.rows], ["router","unattributed","deepseek"])

    def test_workload_reads_only_complete_beijing_days_and_stage_rollups(self):
        start, end = 1795881600, 1796486400
        raw = "__all__|12|9|8|8|12000|2400|3000|1500|5000|9000|800|11000|1|0\nprefilter_article|7|5|5|5|6000|500|1000|1000|2000|3000|200|3200|0|0\n__ingest__|42|9000|90|91|120\n"
        with patch.object(history, "command", return_value=raw) as command:
            workload = history.hot_workload({"container":"examplehot-db-1"}, start, end)
        rows = workload["rows"]
        self.assertEqual(workload["ingest"],{"fetch_runs":42,"found":9000,"new":90,"discovered":91,"revisions":120})
        self.assertEqual(rows[0]["purpose"], "__all__")
        self.assertEqual(rows[0]["attempts"],12)
        self.assertEqual(rows[0]["logical"],9)
        self.assertEqual(rows[0]["input_p95"],5000)
        self.assertEqual(rows[1]["output"],500)
        self.assertIn("BEGIN READ ONLY", command.call_args.args[0][-1])
        self.assertIn("GROUPING SETS", command.call_args.args[0][-1])
        self.assertIn(str(start), command.call_args.args[0][-1])

    def test_native_configuration_keeps_current_route_distinct_from_samples(self):
        raw='[{"capability":"prefilter","purposes":["prefilter_article"],"preset":"minimax-m4-low","model":"MiniMax-M4","source":"default","effort":"low","budget":1024}]'
        with patch.object(history,"command",return_value=raw) as cmd:
            result=history.hot_model_config({"container":"examplehot-db-1","id":"examplehot"})
        self.assertEqual(result[0]["model"],"MiniMax-M4")
        self.assertEqual(result[0]["effort"],"low")
        self.assertEqual(result[0]["budget"],1024)
        self.assertIn("examplehot-api-1",cmd.call_args.args[0])

    def test_workload_failure_does_not_erase_history(self):
        now=datetime(2026,12,6,2,tzinfo=timezone.utc)
        spec={"id":"examplehot","label":"核 HOT","adapter":"postgres-receipt-attempts","container":"examplehot-db-1"}
        with patch.object(history,"hot_live"), patch.object(history,"hot_workload",side_effect=OSError), patch.object(history,"hot_model_config",side_effect=OSError):
            result=history.snapshot([spec],now=now)
        self.assertEqual(result["sources"][0]["state"],"available")
        self.assertEqual(result["workload"]["projects"][0]["state"],"unavailable")
        self.assertEqual(result["workload"]["end"]-result["workload"]["start"],7*86400)

    def test_unavailable_source_can_keep_only_prior_coverage(self):
        specs = [
            {"id":"x","label":"HOT","adapter":"postgres-receipt-attempts"},
            {"id":"gym","label":"Gym","adapter":"unmetered"},
        ]
        now = datetime(2026,12,4,tzinfo=timezone.utc)
        end = int(now.timestamp())
        previous = {"sources":[{"id":"x","coverage_start":end-3600,"coverage_end":end-900,"last":end-900}],
                    "rows":[[end-1800,"x","minimax","MiniMax-M4","chat-completions","ok",1,8,2,0,1]]}
        with patch.object(history,"hot_live",side_effect=OSError):
            result = history.snapshot(specs,now=now,previous=previous)
        self.assertEqual(result["rows"],previous["rows"])
        self.assertEqual(result["sources"][0]["state"],"stale")
        self.assertEqual(result["sources"][0]["coverage_end"],end-900)
        self.assertIsNone(result["sources"][1]["coverage_end"])


if __name__ == "__main__":
    unittest.main()
