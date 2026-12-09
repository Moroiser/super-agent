import { reject, id } from "./core.js";
import { now } from "./database.js";

export function researchRoutes(
  router,
  c,
  auth,
  { upstream = "http://127.0.0.1:18080", fetchImpl = fetch } = {},
) {
  const { get, all, run } = c,
    leases = new Map(),
    submitting = new Set();
  const pendingJobs = () =>
    all(
      "SELECT * FROM research_jobs WHERE status NOT IN ('completed','failed')",
    );
  let lastReconcile = 0,
    reconciling = null;
  const prefix = "/projects/daily-stock-analysis";
  function capacity() {
    for (const [uid, until] of leases)
      if (until < Date.now()) leases.delete(uid);
    return {
      active: new Set([
        ...leases.keys(),
        ...all("SELECT user_id FROM project_leases WHERE project='dsa' AND expires_at>?",Date.now()).map(l=>l.user_id),
        ...pendingJobs().map((j) => j.user_id),
        ...submitting,
      ]).size,
      limit: Number(
        get("SELECT value FROM settings WHERE key='dsa_capacity'").value,
      ),
    };
  }
  async function reconcile() {
    if (reconciling) return reconciling;
    if (Date.now() - lastReconcile < 15000) return;
    lastReconcile = Date.now();
    reconciling = Promise.all(
      pendingJobs().map(async (job) => {
        try {
          const result = await upstreamRequest(
            "/api/v1/analysis/status/" + encodeURIComponent(job.task_id),
          );
          run(
            "UPDATE research_jobs SET status=?,result=? WHERE task_id=?",
            String(result.status || "pending"),
            JSON.stringify(result),
            job.task_id,
          );
        } catch {
          /* An unreachable engine does not release a running task's seat. */
        }
      }),
    );
    try {
      await reconciling;
    } finally {
      reconciling = null;
    }
  }
  function lease(req, res, next) {
    capacity();
    if (!leases.has(req.user.id))
      return res
        .status(409)
        .json({ success: false, error: "Please open the configured native application first" });
    leases.set(req.user.id, Date.now() + 90000);
    next();
  }
  async function upstreamRequest(path, body) {
    const response = await fetchImpl(upstream + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok)
      reject(
        response.status === 503
          ? "研究引擎繁忙，请稍后再试"
          : "研究引擎暂时无法完成请求",
        502,
      );
    return response.json();
  }
  router.get("/projects/capacity", async (req, res) => {
    await reconcile();
    res.json({
      success: true,
      data: { projects: { "daily-stock-analysis": capacity() } },
    });
  });
  router.get(prefix + "/access", auth, (req, res) =>
    res.json({ success: true, data: { web_capacity: capacity() } }),
  );
  router.post(prefix + "/session", auth, async (req, res) => {
    await reconcile();
    const cap = capacity();
    if (
      !leases.has(req.user.id) &&
      !pendingJobs().some((j) => j.user_id === req.user.id) &&
      cap.active >= cap.limit
    )
      reject("当前使用人数已满，请稍后再试", 409);
    leases.set(req.user.id, Date.now() + 90000);
    res.json({ success: true });
  });
  router.post(prefix + "/session/heartbeat", auth, lease, (req, res) =>
    res.json({ success: true }),
  );
  router.post(prefix + "/session/leave", auth, (req, res) => {
    leases.delete(req.user.id);
    res.json({ success: true });
  });
  router.post(
    prefix + "/native/api/v1/analysis/analyze",
    auth,
    lease,
    async (req, res) => {
      const uid = req.user.id,
        code = String(req.body.stock_code || "")
          .trim()
          .toUpperCase();
      if (!/^[A-Z0-9.^:_-]{1,20}$/.test(code)) reject("请输入有效证券代码");
      if (submitting.has(uid) || pendingJobs().some((j) => j.user_id === uid))
        reject("已有分析任务，请先查看任务结果", 409);
      submitting.add(uid);
      try {
        const result = await upstreamRequest("/api/v1/analysis/analyze", {
          stock_code: code,
          report_type: "simple",
          async_mode: true,
          notify: false,
        });
        if (!result.task_id) reject("引擎未返回可追踪的任务编号", 502);
        run(
          "INSERT INTO research_jobs(user_id,task_id,stock_code,status,created_at) VALUES(?,?,?,?,?)",
          uid,
          String(result.task_id),
          code,
          "pending",
          now(),
        );
        res.status(202).json(result);
      } finally {
        submitting.delete(uid);
      }
    },
  );
  router.get(
    prefix + "/native/api/v1/analysis/status/:task",
    auth,
    async (req, res) => {
      const job = get(
        "SELECT * FROM research_jobs WHERE user_id=? AND task_id=?",
        req.user.id,
        req.params.task,
      );
      if (!job) reject("任务不存在", 404);
      if (job.result && ["completed", "failed"].includes(job.status))
        return res.json(JSON.parse(job.result));
      const result = await upstreamRequest(
        "/api/v1/analysis/status/" + encodeURIComponent(job.task_id),
      );
      run(
        "UPDATE research_jobs SET status=?,result=? WHERE task_id=?",
        String(result.status || "pending"),
        JSON.stringify(result),
        job.task_id,
      );
      res.json(result);
    },
  );
  router.get(prefix + "/native/api/v1/history", auth, lease, (req, res) => {
    const recent = all(
      "SELECT task_id id,stock_code,status,created_at,result FROM research_jobs WHERE user_id=? ORDER BY created_at DESC LIMIT 50",
      req.user.id,
    ).map((j) => ({ ...j, kind: "task", result: undefined }));
    const migrated = all(
      "SELECT external_id id,title stock_name,created_at FROM personal_records WHERE user_id=? AND service='daily-stock-analysis' AND kind='history-record' ORDER BY created_at DESC LIMIT 50",
      req.user.id,
    ).map((j) => ({ ...j, kind: "history" }));
    res.json({ items: [...recent, ...migrated] });
  });
  router.get(
    prefix + "/native/api/v1/history/:id",
    auth,
    lease,
    async (req, res) => {
      if (
        !get(
          "SELECT 1 FROM personal_records WHERE user_id=? AND service='daily-stock-analysis' AND kind='history-record' AND external_id=?",
          req.user.id,
          req.params.id,
        )
      )
        reject("研究记录不存在", 404);
      res.json(await upstreamRequest("/api/v1/history/" + id(req.params.id)));
    },
  );
  return capacity;
}
