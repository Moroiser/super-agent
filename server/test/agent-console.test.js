import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const probe = `
  const { openDatabase, now } = await import("./server/src/database.js");
  const { createCore } = await import("./server/src/core.js");
  const { createApp } = await import("./server/src/app.js");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { default: bcrypt } = await import("./server/node_modules/bcryptjs/index.js");
  const db = openDatabase(":memory:");
  const core = createCore(db);
  const mediaRoot = mkdtempSync(join(tmpdir(), "sa-agent-console-"));
  for (const [id, name, role] of [[1,"adminuser","admin"], [2,"normaluser","user"]]) {
    core.run("INSERT INTO people(id,username,password_hash,role,created_at) VALUES(?,?,?,?,?)",
      id, name, bcrypt.hashSync("test-password", 10), role, now());
  }
  const server = createApp(db, { testing: true, mediaRoot, fieldIds: [] }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/api/v2";
  try {
    const rows = [];
    for (const username of ["adminuser", "normaluser"]) {
      const login = await fetch(base + "/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password: "test-password" }),
      });
      if (!login.ok) throw Error("Login failed " + login.status);
      const data = await login.json();
      const verify = await fetch(base + "/verify", { headers: { Authorization: "Bearer " + data.token } });
      if (!verify.ok) throw Error("Verify failed " + verify.status);
      rows.push([data.user.agentConsoleUrl, (await verify.json()).user.agentConsoleUrl,
        data.user.ownerConsoleUrl, verify.headers.get("cache-control")]);
    }
    const unauthenticated = await fetch(base + "/verify");
    console.log(JSON.stringify({ rows, anonymous: unauthenticated.status }));
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
    rmSync(mediaRoot, { recursive: true, force: true });
  }
`;

function run(source, value) {
  const env = { ...process.env, SUPER_AGENT_INSTANCE_ENV: "/dev/null", SUPER_AGENT_AGENT_CONSOLE_URL: value,
    SUPER_AGENT_OWNER_CONSOLE_URL: "https://owner.example.org/" };
  return execFileSync(process.execPath, ["--input-type=module", "-e", source], {
    cwd: root, env, encoding: "utf8", timeout: 15000, stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

test("only administrators receive the optional agent console URL", () => {
  const url = "https://agent.example.org/_super_agent_dsh/login";
  assert.deepEqual(JSON.parse(run(probe, url)), {
    rows: [[url, url, "https://owner.example.org/", "no-store"], [null, null, null, "no-store"]],
    anonymous: 401,
  });
});

test("optional console stays disabled when unset and rejects embedded secrets", () => {
  const inspect = 'const {instanceConfig}=await import("./server/src/instance-config.js");console.log(JSON.stringify(instanceConfig.agentConsoleUrl));';
  assert.equal(run(inspect, ""), "null");
  for (const url of ["http://agent.example.org", "https://owner:secret@agent.example.org",
    "https://agent.example.org/?token=test", "https://agent.example.org/#token"]) {
    assert.throws(() => run(inspect, url), /SUPER_AGENT_AGENT_CONSOLE_URL must be an HTTPS URL/);
  }
});
