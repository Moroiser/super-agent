import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, writeFile, mkdir, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {openDatabase} from "../src/database.js";
import {createApp} from "../src/app.js";

test("community bundle posts as the bound account, handles replies and isolates the two stores", async (t) => {
  const root = await mkdtemp(join(tmpdir(),"sa-forum-"));
  const previousHome = process.env.HOME;
  t.after(async () => {process.env.HOME = previousHome; await rm(root,{recursive:true,force:true});});
  process.env.HOME = root;
  const dbs = [openDatabase(":memory:"),openDatabase(":memory:")];
  const origins = ["https://community.example.org","https://node.example.org"];
  const apps = dbs.map(db => createApp(db,{testing:true,communityOnly:true,fieldIds:[],mediaRoot:root}));
  const servers = apps.map(app => app.listen(0,"127.0.0.1"));
  await Promise.all(servers.map(server => new Promise(done=>server.once("listening",done))));
  t.after(async()=>{await Promise.all(servers.map(server=>new Promise(done=>server.close(done))));dbs.forEach(db=>db.close());});
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis,"fetch",(url,options) => {
    const requested = new URL(url), i=origins.indexOf(requested.origin);
    assert.ok(i>=0);
    return realFetch("http://127.0.0.1:"+servers[i].address().port+requested.pathname+requested.search,options);
  });
  const config=join(root,"config.json");
  await writeFile(config,JSON.stringify({site:origins[1],mainCommunity:origins[0]+"/community",fields:[],projects:[]}));
  execFileSync(process.execPath,["ops/dsh/install-projects.mjs","--config",config,"--output",root,"--prepare-only"],{cwd:new URL("../../",import.meta.url)});
  const bindings=join(root,".config/super-agent/forum-sessions");
  await mkdir(bindings,{recursive:true});
  const {readdir}=await import("node:fs/promises");
  const exec={agent:{id:"local-session"}, signal:new AbortController().signal};
  const post=(url,body)=>fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const pluginRoot=join(root,"community");
  const dir=join(pluginRoot,(await readdir(pluginRoot))[0]);
  const plugin=await import(pathToFileURL(join(dir,"host.mjs")));
  const tools={};
  plugin.apply({tools:{register(tool){tools[tool.name]=tool;}},inject(){}});
  assert.equal(Object.keys(tools).length,6);
  for(const [i,id] of ["main-community","self-community"].entries()){
    const tool = suffix => tools["sa_" + id.replaceAll("-", "_") + "_" + suffix];
    const base=origins[i]+"/api/v2/";
    const account={username:"tester",password:"Temporary123x"};
    assert.equal((await post(base+"register",account)).status,201);
    const token=(await (await post(base+"login",account)).json()).token;
    await writeFile(join(bindings,id+".json"),JSON.stringify({"local-session":{origin:origins[i],token}}),{mode:0o600});
    assert.equal(JSON.parse(await tool("feed").execute({},exec)).length,0);
    assert.equal(await tool("post").execute({title:id,content:"Example post"},exec),origins[i]+"/post/1");
    assert.equal(await tool("reply").execute({post:1,content:"Example reply"},exec),origins[i]+"/post/1");
    await assert.rejects(tool("post").execute({content:"Other session"},{...exec,agent:{id:"other"}}),/Bind an account/);
    const feed=await (await fetch(base+"feed")).json();
    assert.deepEqual(feed.data.map(row=>[row.title,row.username,row.comments_count]),[[id,"tester",1]]);
    assert.equal((await fetch(base+"native/capacity")).status,404);
  }
});
