import test from "node:test";
import assert from "node:assert/strict";
import {historyView, summarizeSlot,historyCsv, workloadView, scenarioCost} from "../static/ai-usage-history.js";

const start=1796054400;
const report={
  start,end:start+3600,interval:900,
  sources:[{id:"game",label:"游戏",coverage_start:start,coverage_end:start+1800}],
  rows:[
    [start,"game","deepseek","=safe","chat-completions","ok",2,20,6,2,2],
    [start+900,"game","deepseek","=safe","chat-completions","ok",1,15,7,2,1],
    [start+900,"game","router","MiniMax-M4","chat-completions","blocked",3,0,0,0,0],
  ],
};
const filters={range:"all",interval:3600,project:"game",provider:"all",metric:"activity"};

test("native bucket sums, exclusion of blocked calls, and terminal boundary",()=>{
  const view=historyView(report,filters);
  assert.equal(view.count,1);
  assert.deepEqual(view.series,[["deepseek",[3]]]);
  assert.deepEqual(historyView(report,{...filters,metric:"blocked"}).series,[["router",[3]]]);
  assert.deepEqual(historyView(report,{...filters,interval:900}).seen,[true,true,false,false]);
  assert.equal(summarizeSlot(view.slots[0]).find(r=>r.provider==="deepseek").input,35);
});

test("CSV matches the selected filter and escapes formula cells",()=>{
  const view=historyView(report,{...filters,provider:"deepseek"});
  const csv=historyCsv(report,view,{offsetMinutes:480, timeLabel:"北京时间"});
  assert.equal(csv.split("\r\n").length,2);
  assert.match(csv,/\+08:00/);
  assert.match(csv,/"'=safe"/);
  assert.match(csv,/"3","35","13","4","3"/);
  assert.doesNotMatch(csv,/路由未放行/);
});


test("workload totals use only project rollups and do not treat missing projects as zero",()=>{
 const row={purpose:"__all__",attempts:70,logical:65,ok:60,measured:60,input:7000000,output:1400000,cached:3500000,context_max:12000,context_gt32k:0};
 const report={start:0,end:7*86400,projects:[{id:"a",label:"A",state:"available",ingest:{fetch_runs:50,found:7000,new:70,discovered:71,revisions:100},rows:[row,{...row,purpose:"prefilter_article"}]},{id:"b",label:"B",state:"unavailable",rows:[]}]};
 const all=workloadView(report,"all");assert.equal(all.total.attempts,70);assert.equal(all.total.input,7000000);assert.equal(all.days,7);assert.equal(all.missing.length,1);assert.equal(all.rows.length,1);assert.equal(all.ingest.found,7000);assert.equal(all.ingest.covered,1);
 assert.equal(workloadView(report,"a").rows.length,2);
 assert.equal(workloadView(report,"b").total,null);
 assert.equal(scenarioCost(all.total,7,{input:0.2,output:0.8,cached:0.04,hit:0}),10.8);
 assert.equal(scenarioCost(all.total,7,{input:0.2,output:0.8,cached:0.04,hit:50}),8.4);
 assert.equal(scenarioCost({...all.total,context_max:40000},7,{input:0.2,output:0.8,cached:0.04,hit:0}),null);
});

test("portable export and bucket alignment use the supplied fixed ledger offset and provider labels",()=>{
  const view=historyView(report,{...filters, interval:86400, offsetMinutes:330});
  assert.equal((view.start+330*60)%86400,0);
  const csv=historyCsv(report,view,{offsetMinutes:330,timeLabel:"ledger time",providerLabels:{router:"Example router"}});
  assert.match(csv,/\+05:30/);
  assert.match(csv,/ledger time/);
  assert.match(csv,/Example router/);
  assert.doesNotMatch(csv,/PrivateHost/);
  const utc=historyCsv(report,historyView(report,filters));
  assert.match(utc,/\+00:00/);
  assert.throws(()=>historyView(report,{...filters,offsetMinutes:1440}),/offset/);
});
