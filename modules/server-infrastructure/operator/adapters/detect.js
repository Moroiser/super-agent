// 项目自动识别：不要求提前登记，直接根据目录内文件判断语言/框架/命令/部署提示。
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { run } from "./exec.js";
import { INTEGRATION_REPO } from "../server/config.js";

export async function detectProject({ path = INTEGRATION_REPO } = {}) {
  const root = resolve(String(path || INTEGRATION_REPO));
  let names = [];
  try {
    names = await readdir(root);
  } catch {
    return { path: root, error: "目录不可读" };
  }
  const has = (n) => names.includes(n);
  const readJson = async (rel) => {
    try {
      return JSON.parse(await readFile(join(root, rel), "utf8"));
    } catch {
      return null;
    }
  };
  const packageJson = await readJson("package.json");
  const cargo = has("Cargo.toml");
  const go = has("go.mod");
  const docker = has("docker-compose.yml") || has("docker-compose.yaml") || has("Dockerfile");
  const python = has("pyproject.toml") || has("requirements.txt") || has("setup.py") || has("setup.cfg");

  let language = null;
  let framework = null;
  let testCommand = null;
  let buildCommand = null;
  if (packageJson) {
    language = "javascript/typescript";
    framework = packageJson.type === "module" ? "node-esm" : "node";
    testCommand = packageJson.scripts?.test || null;
    buildCommand = packageJson.scripts?.build || null;
  } else if (cargo) {
    language = "rust";
    testCommand = "cargo test";
    buildCommand = "cargo build --release";
  } else if (go) {
    language = "go";
    testCommand = "go test ./...";
    buildCommand = "go build ./...";
  } else if (python) {
    language = "python";
    testCommand = "pytest";
    buildCommand = null;
  }

  let gitRoot = null;
  if (has(".git")) {
    gitRoot = root;
  } else {
    const r = await run(["git", "-C", root, "rev-parse", "--show-toplevel"], { env: { GIT_OPTIONAL_LOCKS: "0" } });
    if (r.ok) gitRoot = r.stdout.trim() || null;
  }

  return {
    path: root,
    language,
    framework,
    gitRoot,
    markers: {
      git: has(".git") || Boolean(gitRoot),
      packageJson: Boolean(packageJson),
      python,
      rust: cargo,
      go,
      docker,
      systemdUnit: names.some((n) => n.endsWith(".service")),
    },
    commands: { test: testCommand, build: buildCommand },
    deploymentHints: docker ? ["存在 Dockerfile 或 docker-compose，可能使用容器部署"] : [],
    note: "基于目录内文件名的启发式识别，实际命令请以项目 README/脚本为准。",
  };
}
