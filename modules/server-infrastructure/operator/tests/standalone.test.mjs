import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../server/stdio.js", import.meta.url));
test("standalone installation has its own locked SDK and refuses an implicit host configuration", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
  assert.equal(pkg.type, "module");
  assert.ok(pkg.dependencies["@modelcontextprotocol/sdk"]);
  const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url)));
  assert.equal(lock.packages[""].dependencies["@modelcontextprotocol/sdk"], pkg.dependencies["@modelcontextprotocol/sdk"]);
  const result = spawnSync(process.execPath, [entry], {env:{PATH:process.env.PATH}, encoding:"utf8", timeout:5000});
  assert.notEqual(result.status,0);
  assert.match(result.stderr, /OP_MCP_WORKSPACE/);
});

test("independent local MCP uses only explicitly configured assets and current OS identity", async () => {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const root = mkdtempSync(join(tmpdir(),"sa-independent-operator-"));
  const state = join(root,"state"), repo = join(root,"project");
  mkdirSync(state,{mode:0o700}); mkdirSync(repo);
  const registry = join(root,"registry.json");
  writeFileSync(registry, JSON.stringify({projects:[{id:"example",repo,git:{workspace_mode:"native"}}]}));
  const transport = new StdioClientTransport({command:process.execPath,args:[entry],stderr:"pipe",
    env:{PATH:process.env.PATH, OP_MCP_WORKSPACE:repo,OP_MCP_STATE_DIR:state,OP_MCP_PROJECT_REGISTRY_FILE:registry}});
  const client = new Client({name:"independent-client",version:"1.0.0"});
  try {
    await client.connect(transport);
    const {tools} = await client.listTools();
    const byName = new Map(tools.map(t=>[t.name,t]));
    for (const name of ["server_context","exec","read_file","git_status","project_catalog","operator_audit_logs"]) assert.ok(byName.has(name));
    for (const name of ["host_panel_overview","workspace_claim","workspace_release","version_start","version_status","version_job"]) assert.ok(!byName.has(name),name);
    assert.equal(byName.get("exec").annotations.destructiveHint,true);
    assert.match(byName.get("exec").description,/ok=false/);
    assert.match(byName.get("exec").description,/stdoutTruncated/);
    assert.doesNotMatch(byName.get("exec").description,/NoNewPrivileges|PrivateHost/);
    async function call(name,args={}) {
      const r=await client.callTool({name,arguments:args});
      assert.notEqual(r.isError,true,JSON.stringify(r));
      return r.structuredContent.data;
    }
    const context=await call("server_context");
    assert.deepEqual(context.projects.map(p=>p.id),["example"]);
    assert.equal(context.observations.shared_context,"not_configured");
    assert.deepEqual(context.zones,[]);
    assert.equal((await call("exec",{command:"id -un"})).stdout.trim(),userInfo().username);
    assert.equal((await call("exec",{command:"pwd"})).stdout.trim(),repo);
    writeFileSync(join(repo,"sample.txt"),"sample\n");
    const read=await call("read_file",{path:join(repo,"sample.txt")});
    assert.ok(JSON.stringify(read).includes("sample"));
    assert.ok(existsSync(join(state,"audit.sqlite")));
    assert.deepEqual((await call("operator_server_info")).workspacePool,[]);
    const git = command => spawnSync("git",command,{cwd:repo,encoding:"utf8"});
    for (const command of [["init","-b","main"],["config","user.name","Example"],["config","user.email","example@example.invalid"]]) assert.equal(git(command).status,0);
    const status=await call("git_status",{repo});
    assert.equal(status.clean,false);
    const committed=await call("git_commit",{repo,message:"fixture",addAll:true});
    assert.match(committed.commit,/^[0-9a-f]{40}$/);
    assert.equal((await call("git_status",{repo})).clean,true);
  } finally { await client.close(); rmSync(root,{recursive:true,force:true}); }
});

test("a trusted native controller is an optional attachment, not a mandatory provider", async () => {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const root=mkdtempSync(join(tmpdir(),"sa-controller-fixture-"));
  const state=join(root,"state");
  mkdirSync(state,{mode:0o700});
  const registry=join(root,"registry.json"), controller=join(root,"controller");
  writeFileSync(registry,JSON.stringify({projects:[{id:"example",repo:root,git:{workspace_mode:"shared-worktree"}}]}));
  writeFileSync(controller,"#!/bin/sh\ncase \"$1\" in\n context) echo '{\"guide\":{\"instructions\":\"fixture live rules\"},\"handoff\":{\"open\":[]}}';;\n version) echo '{\"projects\":[{\"project\":\"example\",\"clean\":true}]}';;\n *) exit 2;;\nesac\n",{mode:0o700});
  const transport=new StdioClientTransport({command:process.execPath,args:[entry],stderr:"pipe",
    env:{PATH:process.env.PATH,OP_MCP_WORKSPACE:root,OP_MCP_STATE_DIR:state,OP_MCP_PROJECT_REGISTRY_FILE:registry,OP_MCP_HOST_CONTROL_COMMAND:controller}});
  const client=new Client({name:"controller-fixture",version:"1.0.0"});
  try {
    await client.connect(transport);
    const {tools}=await client.listTools();
    const names=new Set(tools.map(t=>t.name));
    for(const name of ["version_start","version_status","version_job","workspace_claim","workspace_release"]) assert.ok(names.has(name));
    assert.ok(!names.has("host_panel_overview"));
    const context=await client.callTool({name:"server_context",arguments:{}});
    assert.notEqual(context.isError,true);
    assert.equal(context.structuredContent.data.guide.instructions,"fixture live rules");
    const version=await client.callTool({name:"version_status",arguments:{project:"example"}});
    assert.notEqual(version.isError,true);
    assert.equal(version.structuredContent.data.projects[0].project,"example");
  } finally { await client.close();rmSync(root,{recursive:true,force:true}); }
});
