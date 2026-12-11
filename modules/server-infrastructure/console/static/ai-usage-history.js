const shortTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "UTC", month: "2-digit", day: "2-digit", hour: "2-digit",
  minute: "2-digit", hourCycle: "h23",
});
const fmt = new Intl.NumberFormat("zh-CN");
function offsetSeconds(minutes = 0) {
  if (!Number.isInteger(minutes) || minutes < -840 || minutes > 840) throw new RangeError("invalid ledger offset");
  return minutes * 60;
}
const displayTime = (seconds, offsetMinutes) => shortTime.format(new Date((seconds + offsetSeconds(offsetMinutes)) * 1000));
const n = value => fmt.format(value);
const PROVIDERS = {
  minimax: ["MiniMax", "--history-accent", ""],
  deepseek: ["DeepSeek API", "--history-alt", "6 3"],
  "deepseek-account": ["DeepSeek 账号", "--history-alt", "5 3"],
  jina: ["Jina Reader", "--history-warn", "2 3"],
  router: ["路由", "--history-danger", ""],
  unattributed: ["上游未归因", "--history-ink", "6 4"],
  unknown: ["未归因", "--history-ink", "2 4"],
};
const providerLabel = (id, labels = {}) => labels[id] ?? PROVIDERS[id]?.[0] ?? id;
const APIS = { "chat-completions": "Chat Completions", reader: "网页渲染", text: "文本", image: "图像生成", unknown: "未标注接口" };
const STATES = {ok:"收到结果", recorded:"响应记录", limited:"限流／配额", failed:"失败", unknown:"状态未知", blocked:"路由未放行"};
const COVERAGE = {available:"可读取", backup:"备份历史", partial:"部分记录", stale:"最近可用快照", unavailable:"缺少账本"};
const METRICS = {
  tokens: {unit:"Token／段", value:r=>r[7]+r[8]},
  activity: {unit:"条／段", value:r=>r[5]==="blocked"?0:r[6]},
  errors: {unit:"条／段", value:r=>["limited","failed"].includes(r[5])?r[6]:0},
  blocked: {unit:"条／段", value:r=>r[5]==="blocked"?r[6]:0},
};

function bucket(time, interval, offsetMinutes) {
  // Ledger intervals use the same fixed UTC offset as their native collector.
  const offset = offsetSeconds(offsetMinutes);
  return Math.floor((time + offset) / interval) * interval - offset;
}

export function historyView(report, {range, interval, project, provider, metric, offsetMinutes = 0}) {
  const nominal = range === "all" ? report.start : Math.max(report.start, report.end - Number(range) * 3600);
  const start = bucket(nominal, interval, offsetMinutes);
  const count = Math.max(1,Math.ceil((report.end - start) / interval));
  const slots = Array.from({length:count}, () => []);
  const selectedSources = report.sources.filter(s => project === "all" || s.id === project);
  const filter = row => (project === "all" || row[1] === project) && (provider === "all" || row[2] === provider);
  const byVendor = new Map();
  for (const row of report.rows) {
    const at = Math.floor((row[0]-start)/interval);
    if (at < 0 || at >= count || !filter(row)) continue;
    slots[at].push(row);
    const value = METRICS[metric].value(row);
    if (!value) continue;
    if (!byVendor.has(row[2])) byVendor.set(row[2],new Array(count).fill(0));
    byVendor.get(row[2])[at] += value;
  }
  const seen = slots.map((rows,index) => {
    const tick = start + index * interval;
    const overlapping = selectedSources.some(s => s.coverage_end != null &&
      s.coverage_start < tick+interval && s.coverage_end > tick);
    if (!overlapping) return false;
    if (metric !== "tokens") return true;
    return rows.length === 0 || rows.some(r => r[10] > 0);
  });
  const series = [...byVendor.entries()].sort(([x],[y]) => x.localeCompare(y));
  return {start,count,interval,slots,series,seen};
}

export function summarizeSlot(rows) {
  const grouped = new Map();
  for (const row of rows) {
    const [,project,provider,model,api,state,calls,input,output,cached,measured] = row;
    const key = JSON.stringify([project,provider,model,api]);
    if (!grouped.has(key)) grouped.set(key,{project,provider,model,api,calls:0,success:0,blocked:0,failed:0,limited:0,unknown:0,input:0,output:0,cached:0,measured:0});
    const item = grouped.get(key);
    item.calls += calls;
    item.input += input;
    item.output += output;
    item.cached += cached;
    item.measured += measured;
    if (state === "ok" || state === "recorded") item.success += calls;
    if (["blocked","failed","limited","unknown"].includes(state)) item[state] += calls;
  }
  return [...grouped.values()].sort((a,b) => b.calls-a.calls);
}

const cell = value => {
  const text = String(value ?? "");
  return '"' + (/^[=+@\-\t\r]/.test(text) ? "'" : "") + text.replaceAll('"','""') + '"';
};
function ledgerIso(seconds, minutes) {
  const offset = offsetSeconds(minutes);
  const absolute = Math.abs(minutes);
  const suffix = (minutes < 0 ? "-" : "+") + String(Math.floor(absolute / 60)).padStart(2,"0") + ":" + String(absolute % 60).padStart(2,"0");
  return new Date((seconds + offset) * 1000).toISOString().replace(/\.\d+Z$/,suffix);
}
export function historyCsv(report, view, {offsetMinutes = 0, timeLabel = "UTC", providerLabels = {}} = {}) {
  const sources = new Map(report.sources.map(s => [s.id,s]));
  const heading = ["段开始（"+timeLabel+"）","段结束（"+timeLabel+"）","项目","供应商","模型","接口","状态","记录数","输入 Token","输出 Token","缓存命中 Token","提供 Token 的记录数","账本"];
  const data = view.slots.flatMap((rows,index) => {
    const start = view.start+index*view.interval;
    return rows.map(([,project,provider,model,api,state,count,input,output,cached,measured]) => [
      ledgerIso(start,offsetMinutes),ledgerIso(Math.min(report.end,start+view.interval),offsetMinutes),sources.get(project)?.label||project,
      providerLabel(provider,providerLabels),model,APIS[api]||api,STATES[state]||state,count,
      measured?input:"",measured?output:"",measured?cached:"",measured,sources.get(project)?.source||"",
    ]);
  });
  // Exported time bins keep the selected grain. Combine activity deterministically within that bin.
  const aggregated = new Map();
  for (const row of data) {
    const key = JSON.stringify(row.slice(0,7));
    if (!aggregated.has(key)) aggregated.set(key,row);
    else {
      const old = aggregated.get(key);
      for (const i of [7,8,9,10,11]) {
        if (old[i] !== "" || row[i] !== "") old[i] = Number(old[i]) + Number(row[i]);
      }
    }
  }
  return "\uFEFF" + [heading,...aggregated.values()].map(row => row.map(cell).join(",")).join("\r\n");
}

// Project totals must not double count their stage rollups. Percentiles are
// displayed only at the grain at which the native database computed them.
export function workloadView(report, project) {
  const projects=(report?.projects || []).filter(p=>project==="all" || p.id===project);
  const available=projects.filter(p=>p.state==="available" && p.rows.some(r=>r.purpose==="__all__"));
  const rollups=available.map(p=>p.rows.find(r=>r.purpose==="__all__"));
  const total=rollups.length ? Object.fromEntries(["attempts","logical","ok","measured","input","output","cached","context_gt16k","context_gt32k"].map(k=>[k,rollups.reduce((sum,r)=>sum+(r[k]||0),0)])) : null;
  if(total)total.context_max=rollups.some(r=>r.context_max!=null)?Math.max(...rollups.map(r=>r.context_max||0)):null;
  const rows=available.flatMap(p=>(project==="all"?p.rows.filter(r=>r.purpose==="__all__"):p.rows).map(r=>({...r,label:p.label,configured:p.configuration?.find(c=>c.purposes.includes(r.purpose))}))).sort((a,b)=>b.attempts-a.attempts);
  const observed=available.filter(p=>p.ingest?.found!=null && p.ingest?.new!=null);
  const ingest=observed.length?{covered:observed.length,...Object.fromEntries(["fetch_runs","found","new","discovered","revisions"].map(k=>[k,observed.reduce((sum,p)=>sum+(p.ingest[k]||0),0)]))}:null;
  return {ingest,days:report?(report.end-report.start)/86400:0,total,rows,missing:projects.filter(p=>!available.includes(p)).map(p=>p.label)};
}

export function scenarioCost(total, days, price) {
  if (!total?.measured || !(days>0) || total.context_max==null || total.context_max>32768 || ![price.input,price.output,price.cached,price.hit].every(v=>Number.isFinite(v)&&v>=0) || price.hit>100)return null;
  const ratio=price.hit/100;
  return Math.round(30/days*(total.input*((1-ratio)*price.input+ratio*price.cached)+total.output*price.output)/1e6*100)/100;
}

function attachWorkload(root, {t, stages, workloadLabel, currencySymbol}) {
  const panel=root.querySelector("[data-workload]");
  if(!panel)return ()=>{};
  const find=s=>panel.querySelector(s), project=find("[data-workload-project]"), body=find("tbody");
  const inputs=["input","output","cached","hit"].map(k=>[k,find("[data-price-"+k+"]")]);
  let report;
  const num=v=>v==null?"—":n(v);
  function draw(){
    const view=workloadView(report,project.value||"all");
    const {total,days,missing,rows,ingest}=view;
    find("[data-workload-ingest]").textContent=ingest&&days>0?"采集日均：发现 "+n(Math.round(ingest.found/days))+" 条次（含重复） · 新增 "+n(Math.round(ingest.new/days))+" · 文章版本 "+n(Math.round(ingest.revisions/days))+" · 覆盖项目 "+ingest.covered:"采集统计未提供";
    find("[data-workload-summary]").textContent=total&&days>0 ? "日均尝试 "+n(Math.round(total.attempts/days))+" · 日均成功 "+n(Math.round(total.ok/days))+" · 逻辑回执 "+n(total.logical)+" · 成功率 "+(total.attempts? (100*total.ok/total.attempts).toFixed(1)+"%":"—")+" · 完整样本 "+n(total.measured) : "暂无可用的完整日调用统计";
    find("[data-workload-coverage]").textContent=(report?t(report.start)+" 至 "+t(report.end)+"（截止时间不含）":"尚未采集")+(missing.length?" · 缺失："+missing.join("、"):"");
    find("[data-workload-tokens]").textContent=total?"已报告输入 "+num(total.input)+" · 输出 "+num(total.output)+" · 缓存命中 "+num(total.cached)+" · 最大输入＋输出 "+num(total.context_max):"—";
    body.replaceChildren();
    for(const r of rows){
      const row=body.insertRow();const advice=stages[r.purpose];
      const label=r.purpose==="__all__"?r.label:advice?.[0]||r.purpose;
      const vals=[label,n(r.attempts),n(r.logical),n(r.ok),n(r.attempts-r.ok),num(r.input_p50)+" / "+num(r.input_p95)+" / "+num(r.input_p99),num(r.output_p95),num(r.context_max),r.measured?num(r.context_gt16k)+" / "+num(r.context_gt32k):"—",r.configured?[r.configured.model,r.configured.effort,r.configured.source].filter(Boolean).join(" · "):"—",advice?advice[1]+" · "+advice[2]:"—"];
      for(const v of vals)row.insertCell().textContent=v;
    }
    if(!rows.length){const td=body.insertRow().insertCell();td.colSpan=11;td.textContent="无可用工作负载记录。";}
    const price=Object.fromEntries(inputs.map(([k,el])=>[k,el.value===""?NaN:Number(el.value)]));
    const cost=scenarioCost(total,days,price);
    find("[data-cost-result]").textContent=cost==null?"无法估算：缺少样本、价格无效或超过短上下文档。":"30 天同量情景："+currencySymbol+cost.toFixed(2);
  }
  project.addEventListener("change",draw);
  for(const [,el] of inputs)el.addEventListener("input",draw);
  return value=>{report=value;optionList(project,[["all",workloadLabel],...(report?.projects||[]).map(p=>[p.id,p.label])]);draw();};
}

function optionList(select, options) {
  const previous = select.value;
  select.replaceChildren(...options.map(([value,label]) => new Option(label,value)));
  if (options.some(([value]) => value === previous)) select.value = previous;
}

export function attachAiUsageHistory(root, load, {
  offsetMinutes = 0, timeLabel = "UTC", providerLabels = {}, csvFilename = "ai-usage.csv",
  stages = {}, workloadLabel = "全部在线项目", currencySymbol = "¥",
} = {}) {
  if (!root) return () => {};
  const find = s => root.querySelector(s);
  const t = seconds => displayTime(seconds, offsetMinutes);
  const label = id => providerLabel(id, providerLabels);
  const renderWorkload = attachWorkload(root, {t, stages, workloadLabel, currencySymbol});
  const timerange = find("[data-range]");
  const interval = find("[data-interval]");
  const project = find("[data-project]");
  const provider = find("[data-provider]");
  const metric = find("[data-metric]");
  const slider = find("[data-period]");
  const chart = find("svg");
  const readout = find("[data-readout]");
  const stamp = find("[data-stamp]");
  const legend = find("[data-legend]");
  const exportButton = find("[data-export]");
  let report, view, selected, inFlight = false, plot;
  let loadedKey = null;
  const filters = () => ({range:timerange.value,interval:Number(interval.value),project:project.value,provider:provider.value,metric:metric.value,offsetMinutes});
  const labelFor = id => report.sources.find(s => s.id === id)?.label || id;
  const svgNode = (name, attributes, text) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
    if (text !== undefined) node.textContent = text;
    chart.append(node);
  };
  function draw() {
    if (!view || !chart.clientWidth) return;
    const width = chart.clientWidth, height = chart.clientHeight;
    const {start,count,interval:grain,seen,series} = view;
    const low = width < 480;
    const left = low ? 56 : 67, right = width-14, top = 21, bottom = height-41;
    const high = series.reduce((highest,[,values]) => Math.max(highest,...values),0);
    const mag = 10**Math.floor(Math.log10(Math.max(1,high)/4));
    const tick = Math.max(1,Math.ceil(high/4/mag)*mag);
    const x = i => left+(right-left)*i/count;
    const y = v => bottom-(bottom-top)*v/(4*tick);
    plot = {left,right};
    chart.replaceChildren();
    chart.setAttribute("viewBox","0 0 "+width+" "+height);
    svgNode("title",{},metric.selectedOptions[0].textContent+"，按供应商分段");
    svgNode("text",{x:left,y:12},METRICS[metric.value].unit);
    for (let i=0;i<=4;i++) {
      const yr=y(i*tick);
      svgNode("line",{x1:left,x2:right,y1:yr,y2:yr,class:"usage-chart-grid"});
      svgNode("text",{x:left-7,y:yr+4,"text-anchor":"end"},compact(i*tick));
    }
    const labels = low ? 3 : 5;
    for (let i=0;i<labels;i++) {
      const at=Math.floor(i*(count-1)/(labels-1));
      const isEnd=i===labels-1;
      svgNode("text",{x:isEnd?right:x(at),y:height-16,"text-anchor":i===0?"start":isEnd?"end":"middle"},t(isEnd?report.end:start+at*grain));
    }
    svgNode("rect",{x:x(selected),y:top,width:Math.max(1,x(1)-x(0)),height:bottom-top,class:"usage-chart-selected"});
    for (const [id,values] of series) {
      const [,color,dash]=PROVIDERS[id]||PROVIDERS.unknown;
      let path="",connected=false;
      values.forEach((v,i)=>{
        if(!seen[i]){connected=false;return;}
        path+=(connected?"V":"M"+x(i)+" ")+y(v)+"H"+x(i+1);
        connected=true;
      });
      if(path) svgNode("path",{d:path,fill:"none",stroke:"var("+color+")","stroke-dasharray":dash,"stroke-width":2});
      if(seen[selected] && values[selected]) svgNode("circle",{cx:(x(selected)+x(selected+1))/2,cy:y(values[selected]),r:3.5,fill:"var("+color+")"});
    }
    if (!series.length) svgNode("text",{x:(left+right)/2,y:105,"text-anchor":"middle"},"所选范围暂无此指标");
  }
  function renderSlot() {
    const tick = view.start + selected * view.interval;
    const text = t(tick) + "–" + t(Math.min(tick+view.interval,report.end));
    const list = summarizeSlot(view.slots[selected]);
    const records = list.reduce((sum,r) => sum+r.calls,0);
    readout.textContent = text + " · " + (list.length || view.seen[selected] ? n(records)+" 条项目记录" : "账本未覆盖此段");
    slider.setAttribute("aria-valuetext",text);
    const body = find("tbody");
    body.replaceChildren();
    for (const item of list) {
      const row = body.insertRow();
      const title = row.insertCell();
      const name = document.createElement("strong");name.textContent=labelFor(item.project);
      const model = document.createElement("small");model.textContent=[label(item.provider),item.model,APIS[item.api]||item.api].join(" · ");
      title.append(name,model);
      const notes = ["limited","failed","unknown"].filter(k=>item[k]).map(k=>STATES[k]+" "+n(item[k]));
      if(notes.length){const small=document.createElement("small");small.textContent=notes.join(" · ");title.append(small);}
      for(const value of [n(item.calls),n(item.success),n(item.blocked),item.measured?n(item.input)+" / "+n(item.output):"—",item.measured?n(item.cached):"—"])row.insertCell().textContent=value;
    }
    if(!list.length){const td=body.insertRow().insertCell();td.colSpan=6;td.textContent=view.seen[selected]?"该时段未见记录。":"该时段没有可用明细。";}
  }
  function pick(i){
    selected=Math.max(0,Math.min(view.count-1,i));
    slider.value=selected;
    draw();
    renderSlot();
  }
  function update(keepTime = false) {
    if(!report)return;
    const previousTime = view?.start + selected * view?.interval;
    view=historyView(report,filters());
    const peak=view.series.reduce((a,[,values])=>a.map((sum,i)=>sum+values[i]),new Array(view.count).fill(0));
    const highest=peak.lastIndexOf(Math.max(...peak));
    const next = keepTime&&Number.isFinite(previousTime) ? Math.floor((previousTime-view.start)/view.interval) : highest;
    slider.max=view.count-1;
    slider.disabled=view.count<2;
    legend.replaceChildren();
    for(const [id] of view.series){
      const l=document.createElement("span");
      const swatch=document.createElement("i");
      const [,color,dash]=PROVIDERS[id]||PROVIDERS.unknown;
      swatch.style.setProperty("--history-line","var("+color+")");
      if(dash)swatch.classList.add("dashed");
      l.append(swatch,label(id));legend.append(l);
    }
    exportButton.disabled=!view.slots.some(rows=>rows.length);
    pick(next>=0?next:highest);
  }
  slider.addEventListener("input",()=>pick(Number(slider.value)));
  chart.addEventListener("click",event=>{
    if(!plot||!view)return;
    const x=event.clientX-chart.getBoundingClientRect().left;
    pick(Math.floor((x-plot.left)/(plot.right-plot.left)*view.count));
  });
  for(const control of [timerange,interval,project,provider,metric])control.addEventListener("change",()=>update());
  exportButton.addEventListener("click",()=>{
    if(!report||!view)return;
    const url=URL.createObjectURL(new Blob([historyCsv(report,view,{offsetMinutes,timeLabel,providerLabels})],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download=csvFilename;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  new ResizeObserver(draw).observe(chart);
  return async key => {
    if (inFlight || (loadedKey!==null && loadedKey===key))return;
    inFlight=true;
    try{
      const received=await load();
      if(received.schema_version!==1)throw Error("unsupported history version");
      report=received;
      renderWorkload(report.workload);
      const projected=new Set(report.rows.map(r=>r[2]));
      optionList(project,[["all","全部项目"],...report.sources.map(s=>[s.id,s.label])]);
      optionList(provider,[["all","全部供应商"],...[...projected].map(id=>[id,label(id)]).sort((x,y)=>x[1].localeCompare(y[1],"zh-CN"))]);
      stamp.textContent="采集于 "+t(report.generated_at);
      const coverage = report.sources.map(s=>{
        const li=document.createElement("li");
        const through=s.coverage_end!=null ? " · 覆盖至 "+t(s.coverage_end) : "";
        const last = s.last!=null ? " · 最近一条 "+t(s.last) : "";
        li.textContent=s.label+" · "+s.source+" · "+COVERAGE[s.state]+through+last;
        return li;
      });
      find("[data-coverage]").replaceChildren(...coverage);
      update(true);
      loadedKey=report.generated_at;
    }catch{
      stamp.textContent=report?"历史暂未刷新":"历史尚不可用";
      if(!report)readout.textContent="暂未采集到分时记录。";
    }finally{inFlight=false;}
  };
}

function compact(value){
  if (value < 1000) return n(value);
  const [divisor, unit] = value >= 1000000 ? [1000000, "M"] : [1000, "K"];
  return (value / divisor).toFixed(1).replace(/\.0$/, "") + unit;
}
