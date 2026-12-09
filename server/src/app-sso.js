import bcrypt from "bcryptjs";
import { randomBytes, timingSafeEqual } from "node:crypto";

const TTL = 45_000;
const LIMIT = 512;
const APP_ID_RE = /^[a-z][a-z0-9-]{0,31}$/;
const TICKET_RE = /^[A-Za-z0-9_-]{35,96}$/;
const FAKE_HASH = bcrypt.hashSync(randomBytes(24).toString("hex"), 12);

export function parseSsoTargets(raw = process.env.SUPER_AGENT_SSO_TARGETS || "", { allowHttpLocal = false } = {}) {
  const targets = new Map();
  for (const part of String(raw || "").split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const app = trimmed.slice(0, eq).trim().toLowerCase();
    const rawUrl = trimmed.slice(eq + 1).trim();
    if (!APP_ID_RE.test(app) || !rawUrl) continue;
    try {
      const parsed = new URL(rawUrl);
      const isHttps = parsed.protocol === "https:";
      const isLocalHttp = allowHttpLocal && parsed.protocol === "http:" && ["127.0.0.1", "localhost"].includes(parsed.hostname);
      if ((!isHttps && !isLocalHttp) || parsed.username || parsed.password) continue;
      targets.set(app, parsed.origin);
    } catch {
      // Ignore malformed entries rather than weakening origin validation.
    }
  }
  return targets;
}

export function createAppSsoTicketStore({
  clock = Date.now,
  random = () => randomBytes(32).toString("base64url"),
} = {}) {
  const tickets = new Map();
  function prune() {
    const now = clock();
    for (const [token, entry] of tickets) {
      if (entry.expires <= now) tickets.delete(token);
    }
    while (tickets.size >= LIMIT) {
      tickets.delete(tickets.keys().next().value);
    }
  }
  return {
    issue(user, app) {
      prune();
      const token = random();
      tickets.set(token, {
        id: user.id,
        account_key: user.account_key,
        username: user.username,
        app,
        expires: clock() + TTL,
      });
      return token;
    },
    consume(token, expectedApp) {
      if (typeof token !== "string" || !TICKET_RE.test(token)) return null;
      const record = tickets.get(token);
      tickets.delete(token);
      if (!record || record.expires <= clock()) return null;
      if (!expectedApp || record.app !== expectedApp) return null;
      return {
        id: record.id,
        account_key: record.account_key,
        username: record.username,
        app: record.app,
      };
    },
  };
}

function verifySecret(provided, secret) {
  if (typeof provided !== "string" || !secret) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function appSsoRoutes(
  router,
  c,
  auth,
  {
    accountAuthority = null,
    secret = process.env.SUPER_AGENT_APP_SSO_SECRET || "",
    targets = parseSsoTargets(process.env.SUPER_AGENT_SSO_TARGETS || ""),
    tickets = createAppSsoTicketStore(),
  } = {},
) {
  if (!secret || secret.length < 32 || targets.size === 0) return;
  const authority = accountAuthority || c;

  router.get("/sso/target", (req, res) => {
    const app = String(req.query?.app || "").trim().toLowerCase();
    const origin = targets.get(app);
    if (!origin) {
      return res.status(404).json({ success: false, error: "未授权的应用目标" });
    }
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: { app, origin },
    });
  });

  router.post("/sso/ticket", auth, (req, res) => {
    const app = String(req.body?.app || "").trim().toLowerCase();
    const origin = targets.get(app);
    if (!origin) {
      return res.status(404).json({ success: false, error: "未授权的应用目标" });
    }
    const ticket = tickets.issue(req.user, app);
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: { app, origin, ticket, expires_in_seconds: 45 },
    });
  });

  router.post("/sso/redeem", (req, res) => {
    if (!verifySecret(req.get("x-app-sso-secret"), secret)) {
      return res.status(403).json({ success: false, error: "bridge not authorized" });
    }
    const app = String(req.body?.app || "").trim().toLowerCase();
    if (!targets.has(app)) {
      return res.status(404).json({ success: false, error: "unknown target app" });
    }
    const profile = tickets.consume(req.body?.ticket, app);
    if (!profile) {
      return res.status(401).json({ success: false, error: "ticket expired or already redeemed" });
    }
    const person = authority.get(
      "SELECT id, account_key, username, login_name, role, disabled, is_guest, is_family FROM people WHERE account_key=? AND is_guest=0",
      profile.account_key,
    );
    if (!person || person.disabled) {
      return res.status(401).json({ success: false, error: "account not available" });
    }
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: {
        id: person.id,
        account_key: person.account_key,
        username: person.username,
        login_name: person.login_name,
        isAdmin: person.role === "admin",
        isFamily: Boolean(person.is_family),
      },
    });
  });

  router.post("/sso/verify-password", async (req, res) => {
    if (!verifySecret(req.get("x-app-sso-secret"), secret)) {
      return res.status(403).json({ success: false, error: "bridge not authorized" });
    }
    const app = String(req.body?.app || "").trim().toLowerCase();
    if (!targets.has(app)) {
      return res.status(404).json({ success: false, error: "unknown target app" });
    }
    const name = String(req.body?.username || "").trim().slice(0, 50);
    const pw = req.body?.password;
    if (!name || typeof pw !== "string" || !pw || Buffer.byteLength(pw) > 72) {
      return res.status(401).json({ success: false, error: "用户名或密码不正确" });
    }
    let account = authority.get(
      "SELECT id, account_key, username, login_name, password_hash, role, disabled, is_guest, is_family FROM people WHERE login_name=? AND is_guest=0",
      name,
    );
    if (!account) {
      const ciRows = authority.all(
        "SELECT id, account_key, username, login_name, password_hash, role, disabled, is_guest, is_family FROM people WHERE lower(login_name)=lower(?) AND is_guest=0 LIMIT 2",
        name,
      );
      if (ciRows.length === 1) account = ciRows[0];
    }
    const valid = await bcrypt.compare(pw, account?.password_hash || FAKE_HASH);
    if (!valid || !account || account.disabled) {
      return res.status(401).json({ success: false, error: "用户名或密码不正确，或账号已停用" });
    }
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: {
        id: account.id,
        account_key: account.account_key,
        username: account.username,
        login_name: account.login_name,
        isAdmin: account.role === "admin",
        isFamily: Boolean(account.is_family),
      },
    });
  });

  router.post("/sso/account-status", (req, res) => {
    if (!verifySecret(req.get("x-app-sso-secret"), secret)) {
      return res.status(403).json({ success: false, error: "bridge not authorized" });
    }
    const app = String(req.body?.app || "").trim().toLowerCase();
    if (!targets.has(app)) {
      return res.status(404).json({ success: false, error: "unknown target app" });
    }
    const accountKey = String(req.body?.account_key || "").trim();
    if (!accountKey) {
      return res.status(400).json({ success: false, error: "missing account_key" });
    }
    const person = authority.get(
      "SELECT id, account_key, username, login_name, role, disabled, is_guest, is_family FROM people WHERE account_key=? AND is_guest=0",
      accountKey,
    );
    if (!person || person.disabled) {
      return res.set("Cache-Control", "no-store").json({
        success: true,
        data: { active: false, isAdmin: false, isFamily: false },
      });
    }
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: {
        active: true,
        id: person.id,
        account_key: person.account_key,
        username: person.username,
        login_name: person.login_name,
        isAdmin: person.role === "admin",
        isFamily: Boolean(person.is_family),
      },
    });
  });
}
