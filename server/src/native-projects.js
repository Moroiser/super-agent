import { isAppGranted } from "./access.js";
import { createHmac, randomBytes } from "node:crypto";
import { digest, reject } from "./core.js";
import { now } from "./database.js";
import { includesCatalogProject } from "../../shared/catalog-projects.js";
import { nativeLeaseMilliseconds, nativeProjectPolicy } from "./config.js";
import { allowedRequestOrigins, instanceConfig } from "./instance-config.js";

const cookiePrefix = String(process.env.SUPER_AGENT_COOKIE_PREFIX || "super_agent").trim() || "super_agent";
const cookieName = (id) => (id === "dsa" ? `${cookiePrefix}_dsa` : `${cookiePrefix}_tool`);
const cookiePath = (id) => (id === "dsa" ? "/" : `/tools/${id}/`);

export function nativeRoutes(router, c, guestAuth, auth = guestAuth, dsaOwnerOnly = false, authority = c, policies = nativeProjectPolicy) {
  // A configured project grant is an additional condition, never a substitute for owner checks.
  function hasAccess(policy, person) {
    if (!Object.hasOwn(policy, "accessId")) return true;
    if (!person?.account_key || person.is_guest) return false;
    const account = authority.get("SELECT * FROM people WHERE account_key=? AND is_guest=0", person.account_key);
    return isAppGranted(authority, account, policy.accessId);
  }

  c.run(
    "INSERT OR IGNORE INTO settings VALUES('native_identity_key',?)",
    randomBytes(32).toString("hex"),
  );
  const secret = c.get(
    "SELECT value FROM settings WHERE key='native_identity_key'",
  ).value;

  function capacity(id) {
    c.run("DELETE FROM project_leases WHERE expires_at<=?", Date.now());
    const policy = policies[id];
    const setting = id === "dsa" ? "dsa_capacity" : `project_capacity_${id}`;
    const limit = Number(c.get("SELECT value FROM settings WHERE key=?", setting)?.value) || policy.limit;
    return {
      active: c.get(
        "SELECT count(DISTINCT user_id) n FROM project_leases WHERE project=?",
        id,
      ).n,
      limit,
      access_scope: "account",
      record_scope: "account",
      upstream_data_scope: policy.upstreamDataScope,
    };
  }

  // Public native pages do not consume account seats. The legacy
  // authenticated session routes retain their historical lease limits,
  // but those limits must not be presented as visitor capacity.
  function displayedCapacity(id) {
    const policy = policies[id];
    if (!policy.guestAccess) return capacity(id);
    return {
      active: null,
      limit: null,
      access_scope: "public",
      record_scope: policy.upstreamDataScope === "browser" ? "browser" : "none",
      account_session_required: false,
      upstream_data_scope: policy.upstreamDataScope,
    };
  }

  router.get("/native/capacity", (req, res) =>
    res.json({
      success: true,
      data: Object.fromEntries(
        Object.keys(policies)
          .filter((id) => includesCatalogProject(instanceConfig.catalogProjectIds, id))
          .map((id) => [id, displayedCapacity(id)]),
      ),
    }),
  );

  router.get("/me/project-records", guestAuth, (req, res) =>
    res.json({
      success: true,
      data: c.all(
        "SELECT id,service,kind,title,created_at,data FROM personal_records WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 200",
        req.user.id,
      ),
    }),
  );

  router.post("/native/:project/session", guestAuth, (req, res) => {
    const id = req.params.project;
    const policy = policies[id];
    if (!policy) reject("项目不存在", 404);
    if (!hasAccess(policy, req.user)) reject("该项目未授权或权限已撤销", 403);
    if ((policy.adminOnly || (id === "dsa" && dsaOwnerOnly)) && req.user.role !== "admin")
      reject("此项目当前仅向管理员开放", 403);

    const result = c.atomic(() => {
      const current = capacity(id);
      const existing = c.get(
        "SELECT 1 FROM project_leases WHERE project=? AND user_id=?",
        id,
        req.user.id,
      );
      const legacyDsaBusy = id === "dsa" && c.researchCapacity?.().active >= current.limit;
      if (!existing && (current.active >= current.limit || legacyDsaBusy))
        reject("当前使用人数已满，请稍后再试", 409);

      const lease = c.get(
        "SELECT 1 FROM project_leases WHERE project=? AND token_hash=?",
        id,
        req.sessionHash,
      );
      c.run(
        "INSERT INTO project_leases VALUES(?,?,?,?,?) ON CONFLICT(project,token_hash) DO UPDATE SET expires_at=excluded.expires_at",
        id,
        req.sessionHash,
        req.user.id,
        Date.now() + nativeLeaseMilliseconds,
        now(),
      );
      if (!lease) {
        c.run(
          "INSERT INTO personal_records(user_id,service,kind,title,data,created_at) VALUES(?,?,?,?,?,?)",
          req.user.id,
          id,
          "visit",
          `进入 ${id}`,
          JSON.stringify({
            access_scope: "account",
            record_scope: "account",
            upstream_data_scope: policy.upstreamDataScope,
          }),
          now(),
        );
        c.interaction(req.user.id, "project.open", "project", "project", id, {
          upstream_data_scope: policy.upstreamDataScope,
        });
      }
      return capacity(id);
    });

    res.cookie(cookieName(id), req.sessionToken, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: cookiePath(id),
      maxAge: 14 * 24 * 3_600_000,
    });
    res.json({ success: true, path: policy.path, capacity: result });
  });

  router.post("/native/:project/heartbeat", guestAuth, (req, res) => {
    const policy = policies[req.params.project];
    if (!policy || !hasAccess(policy, req.user)) reject("该项目未授权或权限已撤销", 403);
    const result = c.run(
      "UPDATE project_leases SET expires_at=? WHERE project=? AND token_hash=? AND expires_at>?",
      Date.now() + nativeLeaseMilliseconds,
      req.params.project,
      req.sessionHash,
      Date.now(),
    );
    if (!result.changes) reject("席位已释放，请重新进入", 409);
    res.json({ success: true });
  });

  router.post("/native/:project/leave", guestAuth, (req, res) => {
    c.run(
      "DELETE FROM project_leases WHERE project=? AND token_hash=?",
      req.params.project,
      req.sessionHash,
    );
    res.json({ success: true });
  });

  router.get("/native/:project/authorize", (req, res) => {
    const id = req.params.project;
    const policy = policies[id];
    if (!policy) return res.sendStatus(404);

    // Native project sessions issued before the rename remain valid.
    const cookieAliases = id === "dsa"
      ? [cookieName(id), "super_agent_dsa_legacy"]
      : [cookieName(id), "super_agent_tool_legacy"];
    const pairs = (req.get("cookie") || "").split(";").map((part) => part.trim());
    const token = cookieAliases.map((name) => {
      const prefix = name + "=";
      return pairs.find((part) => part.startsWith(prefix))?.slice(prefix.length);
    }).find(Boolean);
    if (!/^[a-f0-9]{64}$/.test(token || "")) return res.sendStatus(401);

    const person = c.get(
      "SELECT p.id,p.role,p.is_guest,p.account_key FROM sessions s JOIN people p ON p.id=s.user_id JOIN project_leases l ON l.token_hash=s.token_hash WHERE s.token_hash=? AND s.expires_at>? AND p.disabled=0 AND l.project=? AND l.expires_at>?",
      digest(token),
      now(),
      id,
      Date.now(),
    );
    if (!person) return res.sendStatus(401);
    if (!hasAccess(policy, person)) return res.sendStatus(403);
    if ((policy.adminOnly || (id === "dsa" && dsaOwnerOnly)) && person.role !== "admin") return res.sendStatus(403);

    const method = req.get("x-original-method") || "GET";
    const origin = req.get("x-original-origin");
    if (!["GET", "HEAD", "OPTIONS"].includes(method) && !allowedRequestOrigins.includes(origin))
      return res.sendStatus(403);

    // Appearance has a short-lived guest identity and no persisted uploads.
    // Restrict non-administrators to endpoints that do not redistribute the
    // SCUT research dataset, derived scores, or protected sample images.
    // This is a path-level authorizer, not an anonymous proxy bypass.
    if (id === "appearance" && person.role !== "admin") {
      const originalUri = req.get("x-original-uri") || "";
      let path;
      try {
        if (!originalUri.startsWith("/tools/appearance/")) return res.sendStatus(403);
        const url = new URL(originalUri, instanceConfig.publicOrigin);
        if (!url.pathname.startsWith("/tools/appearance/")) return res.sendStatus(403);
        path = decodeURIComponent(url.pathname.slice("/tools/appearance".length));
      } catch {
        return res.sendStatus(403);
      }

      const publicRead = method === "GET" && (
        ["/", "/api/meta", "/api/appearance-registry",
          "/api/assets/face_landmarker.task", "/api/assets/pose_landmarker_lite.task"].includes(path)
        || path.startsWith("/static/") || path.startsWith("/vendor/")
      );
      const publicMeasure = method === "POST" &&
        ["/api/faces", "/api/faces/batch", "/api/body/analyze"].includes(path);
      if (!publicRead && !publicMeasure) return res.sendStatus(403);
    }

    if (id === "dsa" && person.role !== "admin") {
      let path;
      try {
        path = decodeURIComponent(
          new URL(req.get("x-original-uri") || "/", instanceConfig.publicOrigin).pathname,
        );
      } catch {
        return res.sendStatus(403);
      }
      const readableStatus = [
        "/api/v1/auth/status",
        "/api/v1/system/config/setup/status",
        "/api/v1/system/config/agent-backends/status",
        "/api/v1/system/config/generation-backends/status",
      ];
      const protectedPath = path.startsWith("/api/v1/system/") || path.startsWith("/api/v1/auth/");
      if (protectedPath && !(method === "GET" && readableStatus.includes(path)))
        return res.sendStatus(403);
      if (person.is_guest) {
        // Account-specific upstream state is shared globally in the original
        // DSA deployment. Only analysis/research is guest-friendly; portfolio,
        // saved chats, management, and global task/history lists require an
        // explicitly registered account. No guest-only compute throttling.
        const privateNamespaces = [
          "/api/v1/portfolio", "/api/v1/history", "/api/v1/agent",
          "/api/v1/alerts", "/api/v1/intelligence", "/api/v1/usage",
          "/api/v1/backtest", "/api/v1/decision-signals",
        ];
        const privatePath = privateNamespaces.some(prefix => path === prefix || path.startsWith(prefix + "/"));
        const guestAnalysis = path === "/api/v1/analysis/analyze" ||
          path.startsWith("/api/v1/analysis/status/") ||
          path.startsWith("/api/v1/analysis/tasks/");
        const globalWatchlist = path === "/api/v1/stocks/watchlist" || path.startsWith("/api/v1/stocks/watchlist/");
        const globalTaskList = path === "/api/v1/analysis/tasks" || path.startsWith("/api/v1/analysis/tasks/");
        const globalScreeningHistory = path === "/api/v1/screening/history" || path.startsWith("/api/v1/screening/history/") || path === "/api/v1/screening/source-history";
        // DSA home uses only these public skill IDs/names/descriptions to
        // select a research mode; all stored agent conversations stay private.
        const publicSkillMetadata = method === "GET" && path === "/api/v1/agent/skills";
        if ((privatePath && !publicSkillMetadata) || globalWatchlist || globalTaskList || globalScreeningHistory || guestAnalysis)
          return res.sendStatus(403);
      }
    }

    if (id === "appearance") {
      res.set("X-Native-Research", person.role === "admin" ? "1" : "0");
    }

    if (id === "example-native") {
      const identity = createHmac("sha256", secret)
        .update(String(person.id))
        .digest("hex");
      const sessionIdentity = createHmac("sha256", secret)
        .update(`session:${token}`)
        .digest("base64")
        .replace(/[^A-Za-z0-9]/g, "")
        .slice(0, 16);
      res.set(
        "X-Native-Cookie",
        `ms%2f=${sessionIdentity}; SpectrumViewerUUID=${identity}`,
      );
    }
    res.sendStatus(204);
  });

  return capacity;
}
