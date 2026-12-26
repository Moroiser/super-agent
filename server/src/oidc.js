import { isAppGranted, getAccessCatalogMap } from "./access.js";
import express from "express";
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  createSign,
  generateKeyPairSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { buildOidcRoleClaims } from "./identity-policy.js";

const CODE_TTL_MS = 60_000;
const ACCESS_TTL_MS = 300_000;
const ID_TOKEN_TTL_SEC = 600;
const LIMIT = 256;

function b64url(input) {
  return Buffer.from(input).toString("base64url");
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function parseOidcRedirectUris(raw = process.env.SUPER_AGENT_OIDC_REDIRECT_URIS || "") {
  const allowed = new Set();
  for (const part of String(raw || "").split(",")) {
    const u = part.trim();
    if (!u) continue;
    try {
      const parsed = new URL(u);
      const isHttps = parsed.protocol === "https:";
      const isImmichApp = parsed.protocol === "app.immich:";
      if ((isHttps || isImmichApp) && !parsed.username && !parsed.password && !parsed.hash) {
        allowed.add(u);
      }
    } catch {
      // Ignore malformed URIs.
    }
  }
  return allowed;
}

export function parseOidcEmailMap(raw = process.env.SUPER_AGENT_OIDC_EMAIL_MAP || "") {
  const map = new Map();
  for (const part of String(raw || "").split(",")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const email = trimmed.slice(eq + 1).trim().toLowerCase();
    if (key && email.includes("@")) map.set(key, email);
  }
  return map;
}

export function synthesizeFamilyEmail(person, emailMap, domain = "family.example.invalid") {
  const mapped = emailMap.get(person.account_key) || emailMap.get(String(person.login_name || "").toLowerCase());
  if (mapped) return mapped;
  const rawLogin = String(person.login_name || "").trim().toLowerCase();
  if (/^[a-z0-9][a-z0-9._-]{1,39}$/.test(rawLogin)) {
    return `${rawLogin}@${domain}`;
  }
  const shortKey = String(person.account_key || "member").replace(/[^a-z0-9]/gi, "").slice(0, 12).toLowerCase();
  return `u-${shortKey}@${domain}`;
}

export function loadOrCreateOidcKey(keyPath) {
  let pem;
  if (keyPath && existsSync(keyPath)) {
    pem = readFileSync(keyPath, "utf8");
  } else {
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    pem = privateKey;
    if (keyPath) {
      mkdirSync(dirname(keyPath), { recursive: true });
      writeFileSync(keyPath, pem, { mode: 0o600 });
    }
  }
  const privateKey = createPrivateKey(pem);
  const publicKey = createPublicKey(privateKey);
  const pubJwk = publicKey.export({ format: "jwk" });
  const kid = createHash("sha256")
    .update(JSON.stringify({ e: pubJwk.e, kty: pubJwk.kty, n: pubJwk.n }))
    .digest("base64url")
    .slice(0, 16);
  return {
    privateKey,
    kid,
    jwk: { ...pubJwk, kid, use: "sig", alg: "RS256" },
  };
}

function signJwt(payload, keyPair, typ = "JWT") {
  const header = { alg: "RS256", typ, kid: keyPair.kid };
  const body = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const signer = createSign("RSA-SHA256");
  signer.update(body);
  signer.end();
  const sig = signer.sign(keyPair.privateKey).toString("base64url");
  return `${body}.${sig}`;
}

function pruneMap(map, now) {
  for (const [k, v] of map) {
    if (v.expires <= now) map.delete(k);
  }
  while (map.size >= LIMIT) {
    map.delete(map.keys().next().value);
  }
}

function extractClientCredentials(req) {
  const authHeader = String(req.get("authorization") || "");
  if (authHeader.startsWith("Basic ")) {
    const decoded = Buffer.from(authHeader.slice(6).trim(), "base64").toString("utf8");
    const colon = decoded.indexOf(":");
    if (colon > 0) {
      return {
        clientId: decodeURIComponent(decoded.slice(0, colon)),
        clientSecret: decodeURIComponent(decoded.slice(colon + 1)),
      };
    }
  }
  return {
    clientId: String(req.body?.client_id || ""),
    clientSecret: String(req.body?.client_secret || ""),
  };
}

export function oidcRoutes(
  router,
  c,
  auth,
  {
    accountAuthority = null,
    publicOrigin = process.env.SUPER_AGENT_PUBLIC_ORIGIN || "",
    clientId = process.env.SUPER_AGENT_OIDC_CLIENT_ID || "",
    clientSecret = process.env.SUPER_AGENT_OIDC_CLIENT_SECRET || "",
    redirectUris = parseOidcRedirectUris(process.env.SUPER_AGENT_OIDC_REDIRECT_URIS || ""),
    emailMap = parseOidcEmailMap(process.env.SUPER_AGENT_OIDC_EMAIL_MAP || ""),
    emailDomain = process.env.SUPER_AGENT_OIDC_FAMILY_EMAIL_DOMAIN || "family.example.invalid",
    keyPath = process.env.SUPER_AGENT_DATA_DIR
      ? resolve(process.env.SUPER_AGENT_DATA_DIR, "oidc-rsa-key.pem")
      : null,
    accessAppId = process.env.SUPER_AGENT_OIDC_APP_ID || "",
    admin = null,
    logoutUrl = process.env.SUPER_AGENT_OIDC_LOGOUT_URL || "",
    send = fetch,
    keyPair = null,
    clock = Date.now,
  } = {},
) {
  if (!clientId || !clientSecret || clientSecret.length < 32 || redirectUris.size === 0 || !publicOrigin) {
    return;
  }

  const origin = new URL(publicOrigin).origin;
  const issuer = `${origin}/api/v2/oidc`;
  const authority = accountAuthority || c;
  const signingKey = keyPair || loadOrCreateOidcKey(keyPath);
  const codes = new Map();
  const accessTokens = new Map();

  // Legacy unbound clients retain family gating but inherit no project roles.
  function allowed(person) {
    return !!person?.is_family && !person.disabled && !person.is_guest &&
      (!accessAppId || isAppGranted(authority, person, accessAppId));
  }

  function buildClaims(person) {
    const roleClaims = buildOidcRoleClaims(authority, person, accessAppId);
    return {
      sub: person.account_key,
      name: person.username,
      preferred_username: person.login_name || person.username,
      email: synthesizeFamilyEmail(person, emailMap, emailDomain),
      email_verified: true,
      immich_role: person.role === "admin" ? "admin" : "user",
      groups: roleClaims.groups,
      app_role_level: roleClaims.app_role_level,
    };
  }

  // Opt-in only. No browser-provided target, redirects or automatic retries.
  let logoutApp = null;
  if (logoutUrl) {
    const url = new URL(logoutUrl);
    if (!admin || !accessAppId || !getAccessCatalogMap().has(accessAppId) ||
        url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        ![...redirectUris].some(uri => new URL(uri).origin === url.origin))
      throw new Error("Invalid OIDC logout binding");
    logoutApp = accessAppId;
    router.post("/admin/access/logout", admin, async (req, res) => {
      const body = req.body || {};
      const stamp = body.expected_updated_at;
      if (body.app_id !== accessAppId || typeof body.account_key !== "string" ||
          typeof stamp !== "string" || !stamp) return res.status(400).json({ success: false });
      const member = authority.get(
        "SELECT id, account_key, role, is_guest, is_family, disabled FROM people WHERE account_key=? AND is_guest=0", body.account_key);
      const grant = authority.get(
        "SELECT status,updated_at FROM app_access_grants WHERE app_id=? AND account_key=?", accessAppId, body.account_key);
      if (!member || member.role === "admin" || grant?.status !== "revoked" || grant.updated_at !== stamp)
        return res.status(409).json({ success: false, error: "请先核对最新的撤销记录" });
      const iat = Math.floor(clock() / 1000);
      const token = signJwt({
        iss: issuer, aud: clientId, sub: member.account_key, iat, exp: iat + 120,
        jti: randomBytes(24).toString("base64url"),
        events: { "http://schemas.openid.net/event/backchannel-logout": {} },
      }, signingKey, "logout+jwt");
      const target = accessAppId + ":" + member.id;
      authority.audit(req.user.id, "oidc.logout.requested", target);
      let accepted = false;
      try {
        const result = await send(url.href, {
          method: "POST", body: new URLSearchParams({ logout_token: token }),
          redirect: "error", signal: AbortSignal.timeout(5000),
        });
        accepted = [200, 204].includes(result.status);
        await result.body?.cancel();
      } catch { /* Response unavailable. A completed remote logout is still possible. */ }
      authority.audit(req.user.id, accepted ? "oidc.logout.accepted" : "oidc.logout.unconfirmed", target);
      if (!accepted) return res.status(502).json({ success: false, error: "未收到原生注销确认，请到应用核对会话" });
      res.json({ success: true, data: { accepted: true } });
    });
  }

  router.get("/oidc/.well-known/openid-configuration", (_req, res) => {
    res.set("Cache-Control", "public, max-age=300").json({
      issuer,
      ...(logoutApp ? { backchannel_logout_supported: true, backchannel_logout_session_supported: false } : {}),
      authorization_endpoint: `${origin}/account/oidc-authorize`,
      token_endpoint: `${issuer}/token`,
      userinfo_endpoint: `${issuer}/userinfo`,
      jwks_uri: `${issuer}/jwks`,
      response_types_supported: ["code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      scopes_supported: ["openid", "profile", "email"],
      token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
      claims_supported: [
        "sub",
        "iss",
        "aud",
        "exp",
        "iat",
        "name",
        "preferred_username",
        "email",
        "email_verified",
        "immich_role",
        "groups",
        "app_role_level",
      ],
      code_challenge_methods_supported: ["S256"],
    });
  });

  router.get("/oidc/jwks", (_req, res) => {
    res.set("Cache-Control", "public, max-age=300").json({
      keys: [signingKey.jwk],
    });
  });

  router.post("/oidc/authorize", auth, (req, res) => {
    const reqClientId = String(req.body?.client_id || "").trim();
    const redirectUri = String(req.body?.redirect_uri || "").trim();
    const responseType = String(req.body?.response_type || "code").trim();
    const state = String(req.body?.state || "");
    const nonce = String(req.body?.nonce || "");
    const codeChallenge = String(req.body?.code_challenge || "").trim();
    const codeChallengeMethod = String(req.body?.code_challenge_method || "").trim();

    if (reqClientId !== clientId) {
      return res.status(400).json({ success: false, error: "未授权的 OIDC 客户端" });
    }
    if (responseType !== "code") {
      return res.status(400).json({ success: false, error: "不支持的授权响应类型" });
    }
    if (!redirectUris.has(redirectUri)) {
      return res.status(400).json({ success: false, error: "未授权的回调地址" });
    }
    if (codeChallenge && codeChallengeMethod !== "S256") {
      return res.status(400).json({ success: false, error: "仅支持 S256 PKCE 校验" });
    }

    const person = authority.get(
      "SELECT id, account_key, username, login_name, role, disabled, is_guest, is_family FROM people WHERE account_key=? AND is_guest=0",
      req.user.account_key,
    );
    if (!person || person.disabled) {
      return res.status(401).json({ success: false, error: "账号不可用" });
    }
    if (!allowed(person)) {
      return res.status(403).json({
        success: false,
        code: "FAMILY_REQUIRED",
        error: "Only authorized accounts may access this OIDC client. Contact the administrator to grant access.",
      });
    }

    const now = clock();
    pruneMap(codes, now);
    const code = randomBytes(32).toString("base64url");
    codes.set(code, {
      account_key: person.account_key,
      client_id: clientId,
      redirect_uri: redirectUri,
      nonce: nonce || null,
      code_challenge: codeChallenge || null,
      expires: now + CODE_TTL_MS,
    });

    const target = new URL(redirectUri);
    target.searchParams.set("code", code);
    if (state) target.searchParams.set("state", state);
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: { redirect_to: target.href },
    });
  });

  router.post("/oidc/token", express.urlencoded({ extended: false }), (req, res) => {
    const creds = extractClientCredentials(req);
    if (!safeEqual(creds.clientId, clientId) || !safeEqual(creds.clientSecret, clientSecret)) {
      return res.status(401).json({ error: "invalid_client" });
    }
    const grantType = String(req.body?.grant_type || "");
    if (grantType !== "authorization_code") {
      return res.status(400).json({ error: "unsupported_grant_type" });
    }
    const code = String(req.body?.code || "");
    const redirectUri = String(req.body?.redirect_uri || "");
    const codeVerifier = String(req.body?.code_verifier || "");

    const entry = codes.get(code);
    codes.delete(code);
    const now = clock();
    if (!entry || entry.expires <= now) {
      return res.status(400).json({ error: "invalid_grant", error_description: "code expired or used" });
    }
    if (entry.redirect_uri !== redirectUri) {
      return res.status(400).json({ error: "invalid_grant", error_description: "redirect_uri mismatch" });
    }
    if (entry.code_challenge) {
      if (!codeVerifier) {
        return res.status(400).json({ error: "invalid_grant", error_description: "code_verifier required" });
      }
      const computed = createHash("sha256").update(codeVerifier).digest("base64url");
      if (!safeEqual(computed, entry.code_challenge)) {
        return res.status(400).json({ error: "invalid_grant", error_description: "PKCE verification failed" });
      }
    }

    const person = authority.get(
      "SELECT id, account_key, username, login_name, role, disabled, is_guest, is_family FROM people WHERE account_key=? AND is_guest=0",
      entry.account_key,
    );
    if (!allowed(person)) {
      return res.status(400).json({ error: "access_denied", error_description: "family membership required" });
    }

    const iat = Math.floor(now / 1000);
    const claims = buildClaims(person);
    const idTokenPayload = {
      iss: issuer,
      aud: clientId,
      iat,
      auth_time: iat,
      exp: iat + ID_TOKEN_TTL_SEC,
      ...claims,
    };
    if (entry.nonce) idTokenPayload.nonce = entry.nonce;

    const idToken = signJwt(idTokenPayload, signingKey);
    pruneMap(accessTokens, now);
    const accessToken = randomBytes(32).toString("base64url");
    accessTokens.set(accessToken, {
      claims,
      expires: now + ACCESS_TTL_MS,
    });

    res.set("Cache-Control", "no-store").json({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: Math.floor(ACCESS_TTL_MS / 1000),
      id_token: idToken,
      scope: "openid profile email",
    });
  });

  router.get("/oidc/userinfo", (req, res) => {
    const hdr = String(req.get("authorization") || "");
    if (!hdr.startsWith("Bearer ")) {
      return res.status(401).json({ error: "invalid_token" });
    }
    const token = hdr.slice(7).trim();
    const entry = accessTokens.get(token);
    if (!entry || entry.expires <= clock()) {
      accessTokens.delete(token);
      return res.status(401).json({ error: "invalid_token" });
    }
    const current = authority.get("SELECT * FROM people WHERE account_key=? AND is_guest=0", entry.claims.sub);
    if (!allowed(current)) {
      accessTokens.delete(token);
      return res.status(401).json({ error: "invalid_token" });
    }
    res.set("Cache-Control", "no-store").json(buildClaims(current));
  });
  return logoutApp;
}
