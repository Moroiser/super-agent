import { id, reject, text } from "./core.js";
import { now } from "./database.js";
import { insightsSnapshot } from "./insights.js";
import {
  hotControlSnapshot,
  previewHotSourceCandidate,
  recentHotResearchRuns,
  registerHotSourceCandidate,
  syncHotSourceCandidate,
} from "./hot-control.js";

export function adminRoutes(
  router,
  c,
  admin,
  presence,
  capacity,
  news,
  {
    aiScheduler = null,
    newsAdminRegistrar = null,
    hotControl = null,
    hotSourceSupervisor = null,
  } = {},
) {
  const { get, all, run, atomic, audit } = c;
  router.get("/admin/overview", admin, (req, res) =>
    res.json({
      success: true,
      data: {
        counts: {
          users: get("SELECT COUNT(*) n FROM people").n,
          posts: get("SELECT COUNT(*) n FROM entries WHERE visible=1").n,
          comments: get("SELECT COUNT(*) n FROM replies WHERE visible=1").n,
        },
        site_presence: {
          online_users: [...presence.values()].filter(
            (t) => t > Date.now() - 130000,
          ).length,
          generated_at: now(),
        },
      },
    }),
  );
  router.get("/admin/insights", admin, (req, res, next) => {
    try {
      res.json({ success: true, data: insightsSnapshot(c) });
    } catch (error) {
      next(error);
    }
  });

  router.get("/admin/guest-policy", admin, (req,res) => res.json({
    success:true,
    data:{retention_days:Number(get("SELECT value FROM settings WHERE key='guest_retention_days'").value),
      active_guests:get("SELECT COUNT(*) n FROM people WHERE is_guest=1").n},
  }));
  router.put("/admin/guest-policy", admin, (req,res) => {
    const days = Number(req.body.retention_days);
    if (!Number.isSafeInteger(days) || days < 1 || days > 3650) reject("保留天数须为1至3650天");
    run("UPDATE settings SET value=? WHERE key='guest_retention_days'", String(days));
    res.json({success:true,data:{retention_days:days}});
  });
  router.get("/admin/users", admin, (req, res) =>
    res.json({
      success: true,
      data: all(
        "SELECT p.id,p.username,p.role,p.is_guest,p.is_family,p.last_active_at,p.disabled,p.created_at,(SELECT COUNT(*) FROM entries WHERE author=p.id) post_count,(SELECT COUNT(*) FROM replies WHERE author=p.id) comment_count FROM people p ORDER BY p.id LIMIT 1000",
      ),
    }),
  );
  router.get("/admin/comments", admin, (req, res) =>
    res.json({
      success: true,
      data: all(
        "SELECT r.id,r.content,r.entry_id post_id,r.created_at,p.username FROM replies r JOIN people p ON p.id=r.author WHERE r.visible=1 ORDER BY r.id DESC LIMIT 200",
      ),
    }),
  );
  router.get("/admin/posts", admin, (req, res) =>
    res.json({
      success: true,
      data: all(
        "SELECT e.id,e.title,e.content,e.created_at,p.username FROM entries e JOIN people p ON p.id=e.author WHERE e.visible=1 ORDER BY e.id DESC LIMIT 200",
      ),
    }),
  );
  for (const [path, table] of [
    ["comments", "replies"],
    ["posts", "entries"],
  ])
    router.delete("/admin/" + path + "/:id", admin, (req, res) => {
      atomic(() => {
        if (!get(`SELECT id FROM ${table} WHERE id=?`, id(req.params.id)))
          reject("内容不存在", 404);
        run(`UPDATE ${table} SET visible=0 WHERE id=?`, id(req.params.id));
        audit(req.user.id, path + ".hide", req.params.id);
      });
      res.json({ success: true });
    });
  router.put("/admin/users/:id", admin, (req, res) => {
    const targetId = id(req.params.id);
    if (
      (req.body.role !== undefined &&
        !["user", "admin"].includes(req.body.role)) ||
      (req.body.disabled !== undefined &&
        ![0, 1].includes(Number(req.body.disabled))) ||
      (req.body.is_family !== undefined &&
        ![0, 1].includes(Number(req.body.is_family)))
    )
      reject("无效权限");
    atomic(() => {
      const target = get("SELECT * FROM people WHERE id=?", targetId);
      if (!target) reject("用户不存在", 404);
      if (target.is_guest && req.body.role !== undefined) reject("游客需先注册后才能变更账号角色", 403);
      if (target.is_guest && req.body.is_family !== undefined) reject("游客需先注册后才能标注为家人", 403);
      const changingPrivilege = req.body.role !== undefined || req.body.disabled !== undefined;
      if (target.id === req.user.id && changingPrivilege) reject("不能修改自己的管理权限", 403);
      const role = req.body.role ?? target.role,
        disabled = Number(req.body.disabled ?? target.disabled),
        isFamily = Number(req.body.is_family ?? target.is_family ?? 0);
      if (
        target.role === "admin" &&
        !target.disabled &&
        (role !== "admin" || disabled) &&
        get("SELECT COUNT(*) n FROM people WHERE role='admin' AND disabled=0")
          .n <= 1
      )
        reject("至少需要保留一名可用的管理员", 409);
      run(
        "UPDATE people SET role=?,disabled=?,is_family=?,auth_epoch=auth_epoch+1 WHERE id=?",
        role,
        disabled,
        isFamily,
        target.id,
      );
      if (disabled) run("DELETE FROM sessions WHERE user_id=?", target.id);
      const auditAction = !changingPrivilege && req.body.is_family !== undefined ? "account.family" : "account.permissions";
      audit(req.user.id, auditAction, target.id, { role, disabled, is_family: isFamily });
    });
    res.json({ success: true });
  });
  router.get("/admin/project-directory", admin, (req, res) =>
    res.json({
      success: true,
      data: {
        projects: [
          {
            id: "daily-stock-analysis",
            name: "Example External App",
            ...capacity(),
            kind: "现成项目",
          },
        ],
      },
    }),
  );
  router.put("/admin/capacity", admin, (req, res) => {
    const limit = id(req.body.limit);
    if (limit > 4) reject("当前服务器最多允许 4 人同时使用");
    atomic(() => {
      run(
        "UPDATE settings SET value=? WHERE key='dsa_capacity'",
        String(limit),
      );
      audit(req.user.id, "capacity.update", "dsa", { limit });
    });
    res.json({ success: true });
  });
  if (aiScheduler) {
    router.get("/admin/ai-scheduler", admin, (req, res) =>
      res.json({ success: true, data: aiScheduler.status({ recentLimit: 10 }) }),
    );
    router.get("/admin/ai-scheduler/trace/:resourceType/:resourceId", admin, (req, res) =>
      res.json({
        success: true,
        data: aiScheduler.trace(req.params.resourceType, req.params.resourceId),
      }),
    );
  }
  if (news && newsAdminRegistrar) newsAdminRegistrar(router, c, admin, news);
  if (hotControl) {
    const targetIds = new Set(hotControl.targets.map((item) => item.id));
    const requireTarget = (value) => {
      const fieldId = String(value || "").trim();
      if (!targetIds.has(fieldId)) reject("此领域没有挂载 Hot 控制面", 404);
      return fieldId;
    };
    const requireCandidate = (fieldId, value) => {
      const candidateId = id(value);
      const row = get("SELECT field_id FROM hot_source_candidates WHERE id=?", candidateId);
      if (!row || row.field_id !== fieldId) reject("候选信源不存在", 404);
      return candidateId;
    };

    router.post("/admin/hot-control/:fieldId/session", admin, async (req, res, next) => {
      try {
        const fieldId = requireTarget(req.params.fieldId);
        const target = hotControl.target(fieldId);
        const scope = hotControl.browserCookieScope(fieldId);
        if (!scope) reject("未配置与此 HOT 兼容的共享登录域", 409);
        if (!req.body.existing) {
          const session = await hotControl.browserSession(fieldId);
          const baseCookie = { httpOnly: true, secure: true, sameSite: "lax" };
          res.clearCookie("aihot_admin", { path: "/", ...baseCookie });
          const cookieOpts = {...scope, ...baseCookie};
          res.cookie("aihot_admin", session.token, cookieOpts);
          audit(req.user.id, "hot.admin.login", fieldId);
        }
        res.json({ success: true, data: { path: target.adminUrl } });
      } catch (error) { next(error); }
    });
    router.get("/admin/hot-control/:fieldId", admin, (req, res) => {
      const fieldId = requireTarget(req.params.fieldId);
      const worker = hotSourceSupervisor?.status?.().workers.find(
        (item) => item.id === `hot-source:${fieldId}`,
      ) || null;
      res.json({
        success: true,
        data: {
          target: hotControl.target(fieldId),
          ingestConfigured: hotControl.ingestConfigured(fieldId),
          worker,
          researchRuns: recentHotResearchRuns(c, fieldId, 10),
          ...hotControlSnapshot(c, fieldId),
        },
      });
    });
    router.get("/admin/hot-control/:fieldId/remote", admin, async (req, res, next) => {
      try {
        const fieldId = requireTarget(req.params.fieldId);
        res.json({ success: true, data: await hotControl.remoteOverview(fieldId) });
      } catch (error) {
        next(error);
      }
    });
    router.post("/admin/hot-control/:fieldId/candidates", admin, (req, res) => {
      const fieldId = requireTarget(req.params.fieldId);
      const candidate = registerHotSourceCandidate(c, {
        fieldId,
        payload: req.body.payload,
        provenance: req.body.provenance,
      });
      audit(req.user.id, "hot.source.candidate", `${fieldId}:${candidate.id}`, {
        provider_id: req.body.provenance?.providerId || "manual_url",
      });
      res.status(201).json({ success: true, data: candidate });
    });
    router.post("/admin/hot-control/:fieldId/run", admin, async (req, res, next) => {
      try {
        const fieldId = requireTarget(req.params.fieldId);
        const workerId = `hot-source:${fieldId}`;
        const worker = hotSourceSupervisor?.status?.().workers.find((item) => item.id === workerId);
        const data = worker
          ? await hotSourceSupervisor.runNow(workerId)
          : await hotControl.runFlywheel(c, fieldId);
        audit(req.user.id, "hot.source.run", fieldId, { worker_id: workerId });
        res.json({ success: true, data });
      } catch (error) {
        next(error);
      }
    });
    router.post("/admin/hot-control/:fieldId/ingest", admin, async (req, res, next) => {
      try {
        const fieldId = requireTarget(req.params.fieldId);
        const body = req.body && typeof req.body === "object" ? req.body : {};
        if (!Array.isArray(body.items) || !body.items.length) reject("items 必须为非空数组");
        if (body.items.length > 500) reject("单次外部研究注入最多提交 500 条");
        const data = await hotControl.ingestResearchItems(c, fieldId, {
          ...(body.sourceId ? { sourceId: body.sourceId } : {}),
          ...(body.sourceName ? { sourceName: body.sourceName } : {}),
          items: body.items,
          backfill: body.backfill !== undefined ? Boolean(body.backfill) : true,
          query: body.query ?? null,
          provider: body.provider || "admin_research",
          dryRun: Boolean(body.dryRun),
        });
        audit(req.user.id, "hot.research.ingest", fieldId, {
          source_id: data.sourceId,
          provider: data.provider,
          submitted: data.submitted,
          skipped: data.skipped,
          created: data.created,
          dry_run: data.dryRun,
        });
        res.json({ success: true, data });
      } catch (error) {
        next(error);
      }
    });
    router.post("/admin/hot-control/:fieldId/candidates/:candidateId/preview", admin, async (req, res, next) => {
      try {
        const fieldId = requireTarget(req.params.fieldId);
        const candidateId = requireCandidate(fieldId, req.params.candidateId);
        const value = await previewHotSourceCandidate(c, candidateId, hotControl.client(fieldId));
        audit(req.user.id, "hot.source.preview", `${fieldId}:${candidateId}`, { status: value.status });
        res.json({ success: true, data: value });
      } catch (error) {
        next(error);
      }
    });
    router.post("/admin/hot-control/:fieldId/candidates/:candidateId/sync", admin, async (req, res, next) => {
      try {
        const fieldId = requireTarget(req.params.fieldId);
        const candidateId = requireCandidate(fieldId, req.params.candidateId);
        const value = await syncHotSourceCandidate(c, candidateId, hotControl.client(fieldId));
        audit(req.user.id, "hot.source.sync", `${fieldId}:${candidateId}`, {
          status: value.status,
          remote_source_id: value.remoteSourceId,
        });
        res.json({ success: true, data: value });
      } catch (error) {
        next(error);
      }
    });
  }
  router.get("/admin/audit", admin, (req, res) =>
    res.json({
      success: true,
      data: all(
        "SELECT a.id,a.action,a.target,a.details,a.created_at,p.username FROM audit a LEFT JOIN people p ON p.id=a.actor ORDER BY a.id DESC LIMIT 200",
      ),
    }),
  );
  router.post("/admin/mail", admin, (req, res) => {
    const recipient = c.person(id(req.body.recipient_user_id)).id;
    const subject = text(req.body.subject, 100),
      body = text(req.body.body, 5000),
      reward = Number(req.body.reward_amount || 0);
    if (!Number.isSafeInteger(reward) || reward < 0 || reward > 1000)
      reject("奖励必须在 0–1000 之间");
    res.json(
      c.once(req, (key) => {
        const result = run(
          "INSERT INTO letters(sender,sender_name,recipient,subject,body,reward,created_at) VALUES(?,?,?,?,?,?,?)",
          req.user.id,
          req.user.username,
          recipient,
          subject,
          body,
          reward,
          now(),
        );
        audit(req.user.id, "mail.send", result.lastInsertRowid, {
          recipient,
          reward,
        });
        return { success: true, id: Number(result.lastInsertRowid) };
      }),
    );
  });
}
