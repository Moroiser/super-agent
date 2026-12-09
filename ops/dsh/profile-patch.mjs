import { copyFileSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export function enableSidebarBrowser(profile, dshHome = join(homedir(), ".dsh")) {
  if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(profile))
    throw new Error("Invalid DSH profile name");

  const profileRoot = join(dshHome, "profiles", profile);
  const patchPath = join(profileRoot, "cordis.patch.yml");
  if (!existsSync(profileRoot)) throw new Error("DSH profile does not exist: " + profile);

  const original = existsSync(patchPath) ? readFileSync(patchPath, "utf8") : "";
  const lines = original ? original.replace(/\r\n/g, "\n").split("\n") : [];
  const start = lines.findIndex(line => /^-\s+id:\s*ui-sidebar-browser\s*$/.test(line));
  let changed = false;

  if (start >= 0) {
    let end = start + 1;
    while (end < lines.length && !/^-\s+id:/.test(lines[end])) end++;
    const block = lines.slice(start, end);
    const disabled = block.findIndex(line => /^\s{2}disabled\s*:/.test(line));
    if (disabled >= 0) {
      if (!/^\s{2}disabled\s*:\s*false\s*(?:#.*)?$/.test(block[disabled])) {
        block[disabled] = block[disabled].replace(/(disabled\s*:\s*)[^#\s]+/, "$1false");
        changed = true;
      }
    } else {
      block.splice(1, 0, "  disabled: false");
      changed = true;
    }
    lines.splice(start, end - start, ...block);
  } else {
    if (lines.length && lines.at(-1) !== "") lines.push("");
    lines.push("- id: ui-sidebar-browser", "  disabled: false");
    changed = true;
  }

  if (!changed) return false;
  const updated = lines.join("\n").replace(/\n*$/, "\n");
  if (existsSync(patchPath)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    copyFileSync(patchPath, patchPath + ".bak-" + stamp);
    writeFileSync(patchPath, updated, { mode: statSync(patchPath).mode & 0o777 });
  } else {
    writeFileSync(patchPath, updated, { mode: 0o600 });
  }
  return true;
}
