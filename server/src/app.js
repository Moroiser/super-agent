import express from "express";
import { rateLimit } from "express-rate-limit";
import { createCore } from "./core.js";
import { authRoutes } from "./auth.js";
import { registerAppAdapters } from "./app-adapters.js";
import { appSsoRoutes } from "./app-sso.js";
import { accessRoutes } from "./access.js";
import { identityRoutes } from "./identity-policy.js";
import { oidcRoutes } from "./oidc.js";
import { communityRoutes } from "./community.js";
import { socialRoutes } from "./social.js";
import { economyRoutes } from "./economy.js";
import { researchRoutes } from "./research.js";
import { adminRoutes } from "./admin.js";
import { verticalById } from "../../shared/verticals.js";
import { nativeRoutes } from "./native-projects.js";
import { interactionRoutes } from "./interactions.js";
import { allowedRequestOrigins, instanceConfig } from "./instance-config.js";
import { createDisabledAiRuntime } from "./ai/runtime.js";
import { createAiScheduler } from "./ai/scheduler.js";
import { createHotControlService } from "./hot-control.js";
import { createFlywheelSupervisor } from "./flywheel-supervisor.js";
import { registerSiteFeed } from "./site-feed.js";

export function createApp(
  db,
  {
    mediaRoot,
    testing = false,
    communityOnly = false,
    accountAuthority = null,
    dsaOwnerOnly = !testing && Boolean(process.env.SUPER_AGENT_DSH_HOME_URL),
    requestOrigins = allowedRequestOrigins,
    newsFetchImpl = fetch,
    newsResolveImpl,
    newsRuntimeFactory = null,
    newsAdminRegistrar = null,
    aiRuntime = createDisabledAiRuntime(),
    fieldIds = instanceConfig.fieldIds,
    publicFeedUrl = instanceConfig.publicFeedUrl,
    hotControlOptions = {},
    ...researchOptions
  } = {},
) {
  const app = express(),
    router = express.Router(),
    c = createCore(db),
    presence = new Map();
  const aiScheduler = createAiScheduler(c, aiRuntime);
  if (!testing && aiRuntime.enabled && typeof aiRuntime.discoverModel === "function")
    setImmediate(() => void aiRuntime.discoverModel().catch(() => {}));
  app.disable("x-powered-by");
  app.set("trust proxy", "loopback");
  app.use((req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    const origin = req.get("origin");
    if (origin && !requestOrigins.includes(origin))
      return res
        .status(403)
        .json({ success: false, error: "不接受此来源的请求" });
    next();
  });
  app.use(express.json({ limit: "600kb" }));
  app.use((req, res, next) => {
    req.body ??= {};
    if (typeof req.body !== "object" || Array.isArray(req.body))
      return res
        .status(400)
        .json({ success: false, error: "请求正文必须为对象" });
    next();
  });
  if (!testing) {
    app.use(
      "/api/v2",
      rateLimit({
        windowMs: 60_000,
        skip: req =>
          /^\/native\/[^/]+\/authorize$/.test(req.path),
        limit: 240,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { success: false, error: "请求频繁，请稍后重试" },
      }),
    );
    app.use(
      ["/api/v2/login", "/api/v2/register", "/api/v2/sso/verify-password"],
      rateLimit({
        windowMs: 900_000,
        limit: 25,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { success: false, error: "登录或注册尝试过多，请稍后再试" },
      }),
    );
  }
  router.get("/health", (req, res) =>
    res.json({
      success: true,
      service: "super-agent",
      version: "2.0.0",
      database: db.pragma("quick_check", { simple: true }) === "ok",
    }),
  );
  const { auth, guestAuth, admin } = authRoutes(router, c, presence, accountAuthority, hotControlOptions);
  if (communityOnly) {
    communityRoutes(router, c, auth, mediaRoot);
    identityRoutes(router, c, auth, admin, { accountAuthority, selfOnly: true });
    socialRoutes(router, c, auth, presence);
    economyRoutes(router, c, auth, guestAuth);
    interactionRoutes(router, c, auth);
    return finishApp(app, router, mediaRoot);
  }
  appSsoRoutes(router, c, auth, { accountAuthority });
  const logoutApp = oidcRoutes(router, c, auth, { admin, accountAuthority, publicOrigin: instanceConfig.publicOrigin });
  accessRoutes(router, c, auth, admin, { accountAuthority, logoutApp });
  identityRoutes(router, c, auth, admin, { accountAuthority });
  interactionRoutes(router, c, auth);
  if (dsaOwnerOnly) {
    router.use("/projects/daily-stock-analysis", admin);
    router.all("/native/dsa/guest-bridge", (_req, res) => res.sendStatus(403));
  }
  nativeRoutes(router,c,guestAuth,auth,dsaOwnerOnly,accountAuthority || c);
  registerAppAdapters({ router, core: c, auth, aiRuntime, researchOptions });
  const enabledFields = new Set(fieldIds || []);
  const hotControl = createHotControlService({
    fieldIds: [...enabledFields],
    publicOrigin: instanceConfig.publicOrigin,
    ...hotControlOptions,
  });
  const hotSourceSupervisor = createFlywheelSupervisor({
    onRun(run) {
      c.run(
        "INSERT INTO flywheel_runs(worker_id,status,started_at,finished_at,duration_ms,result,error,consecutive_failures) VALUES(?,?,?,?,?,?,?,?)",
        run.worker_id,
        run.status,
        run.started_at,
        run.finished_at,
        Math.max(0, Number(run.duration_ms) || 0),
        JSON.stringify(run.result ?? {}),
        run.error || null,
        Math.max(0, Number(run.consecutive_failures) || 0),
      );
    },
  });
  // Automatic source-discovery flywheel is paused by default in favor of manual curated sources
  // and on-demand research backfill; set HOT_AUTO_SOURCE_FLYWHEEL=true to re-enable.
  if (process.env.HOT_AUTO_SOURCE_FLYWHEEL === "true") {
    hotControl.targets
      .filter((target) => target.credentialConfigured)
      .forEach((target, index) => {
        hotSourceSupervisor.register({
          id: `hot-source:${target.id}`,
          label: `${target.label}信源飞轮`,
          intervalMs: 6 * 60 * 60 * 1000,
          initialDelayMs: 90_000 + index * 30_000,
          maxBackoffMs: 24 * 60 * 60 * 1000,
          task: () => hotControl.runFlywheel(c, target.id),
        });
      });
  }
  registerSiteFeed(router, c, auth, hotSourceSupervisor, publicFeedUrl, { fetchImpl: newsFetchImpl, resolveImpl: newsResolveImpl });
  if (!testing) hotSourceSupervisor.start();
  const newsVertical = [...enabledFields]
    .map((fieldId) => verticalById(fieldId))
    .find((vertical) => vertical?.modules?.some((module) => module.id === "news")) || null;
  const newsModule = newsVertical?.modules?.find((module) => module.id === "news") || null;
  const enableLegacyNewsRuntime = Boolean(
    newsRuntimeFactory && newsVertical && (testing || (!newsModule?.nativeHotPath && !newsModule?.externalUrl)),
  );
  // The retired Super Agent news engine is an injectable rollback/test fixture. Production does not
  // import or instantiate it once the Field Pack delegates the complete product to native HOT.
  const news = enableLegacyNewsRuntime
    ? newsRuntimeFactory(router, c, {
        auth,
        fetchImpl: newsFetchImpl,
        aiRuntime,
        aiScheduler,
        ...(newsResolveImpl ? { resolveImpl: newsResolveImpl } : {}),
      })
    : null;
  communityRoutes(router, c, auth, mediaRoot, Boolean(publicFeedUrl));
  socialRoutes(router, c, auth, presence);
  economyRoutes(router, c, auth, guestAuth);
  const capacity = researchRoutes(router, c, guestAuth, researchOptions);
  c.researchCapacity=capacity;
  adminRoutes(router, c, admin, presence, capacity, news, {
    aiScheduler,
    newsAdminRegistrar,
    hotControl,
    hotSourceSupervisor,
  });
  app.locals.news = news;
  app.locals.aiScheduler = aiScheduler;
  app.locals.hotControl = hotControl;
  app.locals.hotSourceSupervisor = hotSourceSupervisor;
  app.locals.fields = Object.freeze([...enabledFields]);
  app.locals.core = c;
  return finishApp(app, router, mediaRoot);
}

function finishApp(app, router, mediaRoot) {
  app.use("/api/v2", router);
  app.use(
    "/media",
    express.static(mediaRoot, {
      dotfiles: "deny",
      index: false,
      setHeaders(res) {
        res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
      },
    }),
  );
  app.use((req, res) =>
    res.status(404).json({ success: false, error: "接口不存在" }),
  );
  app.use((error, req, res, next) => {
    const status =
      error.status ||
      ([
        "LIMIT_FILE_SIZE",
        "LIMIT_FILE_COUNT",
        "LIMIT_UNEXPECTED_FILE",
      ].includes(error.code)
        ? 400
        : 500);
    if (status === 500)
      console.error("request_failed", {
        method: req.method,
        path: req.path,
        code: error.code || error.name,
      });
    res
      .status(status)
      .json({
        success: false,
        error:
          status === 500 ? "服务暂时无法完成请求，请稍后重试" : error.message,
      });
  });
  return app;
}
