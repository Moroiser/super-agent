import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
// 信源字段标准只有一份，数据库约束、服务端校验与后台界面都读它。
import {
  AUTHORITY_VALUES,
  PRIORITY_IDS,
  ACQUISITION_TYPE_IDS,
  VERIFICATION_STATUS_IDS,
  CONFIDENCE_BY_EVIDENCE,
} from "../../shared/source-standard.js";

export const now = () => new Date().toISOString();

// 历史迁移专用：v10-v12 曾把“来源”强行投影成一来源一机构。
// v26 起这不再是运行时不变量；未确认机构归属的来源保持 organization_id=NULL。
// 保留函数只为了旧数据库按顺序走完历史迁移，正常 openDatabase 末尾不再调用。
export function linkLegacyOrganizations(db) {
  const stamp = now();
  const legacySources = db
    .prepare(
      `SELECT id,name,homepage_url,authority_level FROM news_sources
       WHERE organization_id IS NULL OR organization_id = '' OR organization_id LIKE 'legacy-%'`,
    )
    .all();
  if (!legacySources.length) return 0;
  const ensureOrg = db.prepare(
    `INSERT INTO organizations(id,name,aliases,homepage,authority_level,kind,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, homepage=excluded.homepage, updated_at=excluded.updated_at`,
  );
  const repoint = db.prepare(
    "UPDATE news_sources SET organization_id=?,organization_name=? WHERE id=?",
  );
  const dropOrphan = db.prepare(
    `DELETE FROM organizations
     WHERE id LIKE 'legacy-%'
       AND NOT EXISTS (SELECT 1 FROM news_sources WHERE organization_id = organizations.id)`,
  );
  db.transaction(() => {
    for (const source of legacySources) {
      // 用来源名的完整十六进制做 id：截断哈希会把不同来源合并成同一个机构。
      const orgId = `legacy-${Buffer.from(source.name).toString("hex")}`;
      ensureOrg.run(
        orgId,
        source.name,
        "[]",
        source.homepage_url,
        source.authority_level,
        "legacy",
        stamp,
        stamp,
      );
      repoint.run(orgId, source.name, source.id);
    }
    dropOrphan.run();
  })();
  return legacySources.length;
}

  // 信源字段标准的回填：从旧列推导新列，幂等。
// 迁移 v8 与「新库种子写入」都调用它，保证无论来源从哪条路径进入，
// 权威度/采集方式/状态/优先级/健康度都不会停在默认值上。
export function applySourceStandardBackfill(db, { inferPriority = false } = {}) {
  db.exec(`
    UPDATE news_sources SET authority_level = tier WHERE authority_level IS NULL OR authority_level <> tier;
    UPDATE news_sources SET acquisition_type =
      CASE method WHEN 'rss' THEN 'rss_atom' WHEN 'web' THEN 'html' ELSE 'html' END
      WHERE acquisition_type IS NULL OR acquisition_type = 'html' AND method = 'rss';
    UPDATE news_sources SET verification_status =
      CASE
        WHEN enabled = 0 THEN 'disabled'
        WHEN last_error IS NOT NULL THEN 'degraded'
        WHEN verification_status = 'candidate' THEN 'candidate'
        ELSE 'active'
      END
      WHERE verification_status IS NULL OR verification_status = 'active' AND (enabled = 0 OR last_error IS NOT NULL);
    UPDATE news_sources SET failure_count = CASE WHEN last_error IS NULL THEN 0 ELSE MAX(failure_count,1) END;
    UPDATE news_sources SET last_failure_at =
      CASE WHEN last_error IS NULL THEN NULL ELSE COALESCE(last_failure_at,last_attempt_at) END;
    -- 健康度初始标定：只标定「还没被运行期写过」的行。
    -- 第三个条件处理迁移历史里「已经有错误、但新增列的默认分还是满分」的残留，
    -- 一旦运行期把分数降下来，条件就不再命中，不会反复覆盖真实健康度。
    UPDATE news_sources SET health_score =
      CASE
        WHEN enabled = 0 THEN 0
        WHEN last_error IS NOT NULL THEN 40
        WHEN last_success_at IS NULL THEN 80
        ELSE 100
      END
      WHERE health_score IS NULL
         OR (last_error IS NOT NULL AND health_score >= 100)
         OR (enabled = 0 AND health_score > 0);
    UPDATE news_sources SET verified_at = created_at
      WHERE verified_at IS NULL AND verification_status IN ('verified','active','degraded');
  `);
  // 只有在迁移历史数据时才用轮询周期反推优先级。
  //
  // 这个函数在每次 openDatabase 都会跑，如果无条件按周期重算优先级，
  // 就会把人工/种子声明的优先级（例如 P1）覆盖成周期对应的档位（例如 P2）——
  // 那等于让「调度周期」反过来定义了「优先级」，与字段标准正好相反。
  if (inferPriority) {
    const setPriority = db.prepare(
      "UPDATE news_sources SET priority=? WHERE interval_minutes BETWEEN ? AND ?",
    );
    for (const [priority, low, high] of [
      ["P0", 1, 5],
      ["P1", 6, 15],
      ["P2", 16, 30],
      ["P3", 31, 120],
      ["P4", 121, 10080],
    ])
      setPriority.run(priority, low, high);
  }
  // 下一次抓取时间按各自周期与上次尝试时间铺开；没有历史的来源立即排队。
  db.exec(`
    UPDATE news_sources SET next_poll_at =
      CASE
        WHEN last_attempt_at IS NULL THEN datetime('now')
        WHEN datetime(last_attempt_at, '+' || interval_minutes || ' minutes') < datetime('now')
          THEN datetime('now')
        ELSE datetime(last_attempt_at, '+' || interval_minutes || ' minutes')
      END
      WHERE next_poll_at IS NULL;
  `);
}

export function openDatabase(filename) {
  if (filename !== ":memory:")
    mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  if (
    db
      .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='people'")
      .get()
  )
    db.prepare("UPDATE people SET role='admin' WHERE role='super_admin'").run();
  db.exec(`
    CREATE TABLE IF NOT EXISTS people (
      id INTEGER PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL, avatar TEXT, role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
      presence TEXT NOT NULL DEFAULT 'online' CHECK(presence IN ('online','busy','hidden')),
      disabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      device TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS session_owner ON sessions(user_id);
    CREATE TABLE IF NOT EXISTS project_leases (
      project TEXT NOT NULL, token_hash TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES people(id), expires_at INTEGER NOT NULL,
      entered_at TEXT NOT NULL, PRIMARY KEY(project,token_hash)
    );
    CREATE INDEX IF NOT EXISTS project_lease_expiry ON project_leases(project,expires_at);
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY, author INTEGER NOT NULL REFERENCES people(id), title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '[]', image TEXT, images TEXT NOT NULL DEFAULT '[]', thumbnails TEXT NOT NULL DEFAULT '[]', video TEXT, width INTEGER, height INTEGER,
      visible INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS entries_timeline ON entries(visible,id DESC);
    CREATE INDEX IF NOT EXISTS entries_author ON entries(author,id DESC);
    CREATE TABLE IF NOT EXISTS replies (
      id INTEGER PRIMARY KEY, entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
      author INTEGER NOT NULL REFERENCES people(id), content TEXT NOT NULL, visible INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS replies_entry ON replies(entry_id,id);
    CREATE TABLE IF NOT EXISTS reactions (
      user_id INTEGER NOT NULL REFERENCES people(id), entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('like','save')), created_at TEXT NOT NULL, PRIMARY KEY(user_id,entry_id,kind)
    );
    CREATE INDEX IF NOT EXISTS reactions_entry ON reactions(entry_id,kind);
    CREATE TABLE IF NOT EXISTS connections (
      source INTEGER NOT NULL REFERENCES people(id), target INTEGER NOT NULL REFERENCES people(id),
      kind TEXT NOT NULL CHECK(kind IN ('follow','block')), created_at TEXT NOT NULL,
      PRIMARY KEY(source,target,kind), CHECK(source<>target)
    );
    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('direct','group')),
      name TEXT, pair_key TEXT UNIQUE, owner INTEGER REFERENCES people(id), created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS members (
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES people(id),
      joined_at TEXT NOT NULL, read_at TEXT, PRIMARY KEY(room_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS chat (
      id INTEGER PRIMARY KEY, room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      sender INTEGER NOT NULL REFERENCES people(id), content TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS chat_room ON chat(room_id,id DESC);
    CREATE TABLE IF NOT EXISTS wallets (
      user_id INTEGER PRIMARY KEY REFERENCES people(id), balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0)
    );
    CREATE TABLE IF NOT EXISTS ledger (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES people(id), amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL CHECK(balance_after>=0), kind TEXT NOT NULL, reference TEXT NOT NULL UNIQUE,
      counterparty INTEGER REFERENCES people(id), created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ledger_owner ON ledger(user_id,id DESC);
    CREATE TABLE IF NOT EXISTS actions (
      user_id INTEGER NOT NULL REFERENCES people(id), request_key TEXT NOT NULL, fingerprint TEXT NOT NULL,
      response TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(user_id,request_key)
    );
    CREATE TABLE IF NOT EXISTS affection (
      low_id INTEGER NOT NULL REFERENCES people(id), high_id INTEGER NOT NULL REFERENCES people(id),
      score INTEGER NOT NULL CHECK(score>=0), PRIMARY KEY(low_id,high_id), CHECK(low_id<high_id)
    );
    CREATE TABLE IF NOT EXISTS bonds (
      id INTEGER PRIMARY KEY, low_id INTEGER NOT NULL REFERENCES people(id), high_id INTEGER NOT NULL REFERENCES people(id),
      kind TEXT NOT NULL CHECK(kind IN ('brother','lover')), created_at TEXT NOT NULL,
      UNIQUE(low_id,high_id), CHECK(low_id<high_id)
    );
    CREATE TABLE IF NOT EXISTS bond_requests (
      id INTEGER PRIMARY KEY, sender INTEGER NOT NULL REFERENCES people(id), recipient INTEGER NOT NULL REFERENCES people(id),
      kind TEXT NOT NULL CHECK(kind IN ('brother','lover')), status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected','cancelled')),
      created_at TEXT NOT NULL, responded_at TEXT, CHECK(sender<>recipient)
    );
    CREATE TABLE IF NOT EXISTS gifts (
      id INTEGER PRIMARY KEY, sender INTEGER NOT NULL REFERENCES people(id), recipient INTEGER NOT NULL REFERENCES people(id),
      product TEXT NOT NULL, cost INTEGER NOT NULL, affection INTEGER NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS letters (
      id INTEGER PRIMARY KEY, sender INTEGER REFERENCES people(id), sender_name TEXT NOT NULL,
      recipient INTEGER REFERENCES people(id), subject TEXT NOT NULL, body TEXT NOT NULL,
      reward INTEGER NOT NULL DEFAULT 0 CHECK(reward>=0), delivery TEXT NOT NULL DEFAULT 'claim', created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS site_feed_watchers (
      source_key TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      PRIMARY KEY(source_key,user_id)
    );
    CREATE TABLE IF NOT EXISTS site_feed_seen (
      source_key TEXT NOT NULL, item_id TEXT NOT NULL, PRIMARY KEY(source_key,item_id)
    );
    CREATE TABLE IF NOT EXISTS site_feed_letter_links (
      letter_id INTEGER PRIMARY KEY REFERENCES letters(id) ON DELETE CASCADE, url TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS letter_receipts (
      letter_id INTEGER NOT NULL REFERENCES letters(id), user_id INTEGER NOT NULL REFERENCES people(id),
      read_at TEXT, claimed_at TEXT, deleted_at TEXT, PRIMARY KEY(letter_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS research_jobs (
      user_id INTEGER NOT NULL REFERENCES people(id), task_id TEXT NOT NULL UNIQUE, query_id TEXT, history_id TEXT,
      stock_code TEXT, status TEXT NOT NULL, result TEXT, created_at TEXT NOT NULL,
      PRIMARY KEY(user_id,task_id)
    );
    CREATE TABLE IF NOT EXISTS personal_records (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES people(id), service TEXT NOT NULL,
      kind TEXT NOT NULL, external_id TEXT, title TEXT, data TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS saved_work (
      user_id INTEGER NOT NULL REFERENCES people(id), service TEXT NOT NULL, name TEXT NOT NULL,
      data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(user_id,service,name)
    );
    CREATE TABLE IF NOT EXISTS past_slots (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES people(id), starts_at TEXT NOT NULL, expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, actor INTEGER REFERENCES people(id), action TEXT NOT NULL, target TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS interaction_events (
      id INTEGER PRIMARY KEY,
      user_id INTEGER REFERENCES people(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      surface TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS interaction_events_time ON interaction_events(created_at DESC);
    CREATE INDEX IF NOT EXISTS interaction_events_action ON interaction_events(action,created_at DESC);
    CREATE INDEX IF NOT EXISTS interaction_events_entity ON interaction_events(entity_type,entity_id,created_at DESC);
    CREATE TABLE IF NOT EXISTS news_sources (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      homepage_url TEXT NOT NULL, poll_url TEXT NOT NULL, category TEXT NOT NULL,
      tier INTEGER NOT NULL DEFAULT 10 CHECK(tier IN (5,10,12,15,18,20,25)),
      method TEXT NOT NULL DEFAULT 'rss' CHECK(method IN ('rss','web')),
      interval_minutes INTEGER NOT NULL DEFAULT 60 CHECK(interval_minutes BETWEEN 15 AND 10080),
      enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
      last_attempt_at TEXT, last_success_at TEXT, last_error TEXT,
      etag TEXT, last_modified TEXT, content_hash TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS news_items (
      id INTEGER PRIMARY KEY, source_id INTEGER NOT NULL REFERENCES news_sources(id) ON DELETE CASCADE,
      external_key TEXT NOT NULL, event_key TEXT NOT NULL, title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '', url TEXT NOT NULL, image_url TEXT,
      published_at TEXT, discovered_at TEXT NOT NULL,
      ingestion_mode TEXT NOT NULL DEFAULT 'live',
      ai_title TEXT, ai_summary TEXT, ai_category TEXT, ai_score INTEGER, ai_reason TEXT,
      content_type TEXT, content_type_method TEXT,
      ai_dimensions TEXT, ai_rubric TEXT,
      ai_processed_at TEXT, ai_attempts INTEGER NOT NULL DEFAULT 0, ai_error TEXT,
      domain TEXT, subdomain TEXT,
      applications TEXT NOT NULL DEFAULT '[]', secondary_domains TEXT NOT NULL DEFAULT '[]',
      entities TEXT NOT NULL DEFAULT '[]', domain_method TEXT, needs_review INTEGER NOT NULL DEFAULT 0,
      detail_checked_at TEXT, detail_error TEXT,
      image_candidates TEXT NOT NULL DEFAULT '[]',
      ai_image_analysis TEXT, ai_image_model TEXT, ai_image_checked_at TEXT, ai_image_error TEXT,
      UNIQUE(source_id,external_key)
    );
    CREATE INDEX IF NOT EXISTS news_items_timeline ON news_items(published_at DESC,discovered_at DESC);
    CREATE INDEX IF NOT EXISTS news_items_event ON news_items(event_key);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT OR IGNORE INTO settings VALUES ('dsa_capacity','1');
  `);
  const entryColumns = new Set(
    db.prepare("PRAGMA table_info(entries)").all().map((column) => column.name),
  );
  if (!entryColumns.has("thumbnails"))
    db.exec("ALTER TABLE entries ADD COLUMN thumbnails TEXT NOT NULL DEFAULT '[]'");
  const newsItemColumns = new Set(
    db.prepare("PRAGMA table_info(news_items)").all().map((column) => column.name),
  );
  for (const [name, definition] of [
    ["ai_title", "TEXT"],
    ["ai_summary", "TEXT"],
    ["ai_category", "TEXT"],
    ["ai_score", "INTEGER"],
    ["ai_reason", "TEXT"],
    ["content_type", "TEXT"],
    ["content_type_method", "TEXT"],
    ["ai_dimensions", "TEXT"],
    ["ai_rubric", "TEXT"],
    ["image_url", "TEXT"],
    ["ai_processed_at", "TEXT"],
    ["ai_attempts", "INTEGER NOT NULL DEFAULT 0"],
    ["ai_error", "TEXT"],
    // 分面导航需要的维度。domain / subdomain 存稳定 ID，中文只在界面上显示。
    // 旧字段 category、ai_category、content_type 暂不删除，保留为可回溯的历史数据。
    ["domain", "TEXT"],
    ["subdomain", "TEXT"],
    ["applications", "TEXT NOT NULL DEFAULT '[]'"],
    ["secondary_domains", "TEXT NOT NULL DEFAULT '[]'"],
    ["entities", "TEXT NOT NULL DEFAULT '[]'"],
    ["domain_method", "TEXT"],
    ["needs_review", "INTEGER NOT NULL DEFAULT 0"],
    ["detail_checked_at", "TEXT"],
    ["detail_error", "TEXT"],
    ["image_candidates", "TEXT NOT NULL DEFAULT '[]'"],
    ["ai_image_analysis", "TEXT"],
    ["ai_image_model", "TEXT"],
    ["ai_image_checked_at", "TEXT"],
    ["ai_image_error", "TEXT"],
    ["ingestion_mode", "TEXT NOT NULL DEFAULT 'live'"],
  ]) {
    if (!newsItemColumns.has(name))
      db.exec(`ALTER TABLE news_items ADD COLUMN ${name} ${definition}`);
  }
  // 新增视觉候选字段后，把历史上已经通过规则清洗的单张封面作为首个候选。
  // 这样不必等待每个来源再次抓详情页，Article Enrichment 可以渐进复核存量图片。
  const legacyImageCandidates = db.prepare(
    `SELECT id,image_url FROM news_items
     WHERE image_url IS NOT NULL AND image_url<>'' AND COALESCE(image_candidates,'[]')='[]'`,
  ).all();
  const seedImageCandidate = db.prepare("UPDATE news_items SET image_candidates=? WHERE id=?");
  for (const row of legacyImageCandidates)
    seedImageCandidate.run(JSON.stringify([row.image_url]), row.id);

  db.exec("CREATE INDEX IF NOT EXISTS news_items_domain ON news_items(domain)");
  const schemaVersion = db.pragma("user_version", { simple: true });
  if (schemaVersion < 2) {
    db.exec(`
      DELETE FROM news_items
      WHERE source_id IN (SELECT id FROM news_sources WHERE method='web');
      UPDATE news_sources
      SET content_hash=NULL,etag=NULL,last_modified=NULL,last_attempt_at=NULL
      WHERE method='web';
    `);
    db.pragma("user_version = 2");
  }
  // 网页列表通常只给日期，历史数据里的 00:00 是补零而不是真实时刻，降为日期精度。
  if (schemaVersion < 3) {
    db.exec(`
      UPDATE news_items SET published_at=substr(published_at,1,10)
      WHERE published_at LIKE '%T00:00:00.000Z'
        AND source_id IN (SELECT id FROM news_sources WHERE method='web');
    `);
    db.pragma("user_version = 3");
  }
  // 放宽轮询周期并错峰：机构站点更新频率不高，过密的轮询对上游和服务端都不划算。
  if (schemaVersion < 4) {
    const relaxed = {
      "IAEA 新闻": 60,
      "美国核管会新闻": 90,
      "美国核管会事件报告": 120,
      "ITER 新闻": 240,
      "IAEA 核数据服务": 480,
      "国家核安全局": 240,
      "国家原子能机构": 180,
      "中国核能行业协会": 180,
      "中国广核集团": 180,
      "清华大学核研院": 480,
      "中国科学院近代物理研究所": 480,
    };
    const stamp = now();
    const setInterval_ = db.prepare(
      "UPDATE news_sources SET interval_minutes=?,updated_at=? WHERE name=?",
    );
    const setPhase = db.prepare(
      "UPDATE news_sources SET last_attempt_at=? WHERE id=?",
    );
    const rows = db
      .prepare("SELECT id,name,interval_minutes FROM news_sources ORDER BY id")
      .all();
    db.transaction(() => {
      for (const row of rows) {
        if (relaxed[row.name]) setInterval_.run(relaxed[row.name], stamp, row.name);
      }
      // 把下一次轮询按来源均匀铺开，避免 11 个来源在同一分钟集中发起请求。
      const enabled = db
        .prepare("SELECT id,interval_minutes FROM news_sources WHERE enabled=1 ORDER BY id")
        .all();
      enabled.forEach((source, index) => {
        const interval = Math.max(15, Number(source.interval_minutes) || 60);
        const phase = Math.round((interval * index) / Math.max(1, enabled.length));
        setPhase.run(
          new Date(Date.now() - (interval - phase) * 60_000).toISOString(),
          source.id,
        );
      });
    })();
    db.pragma("user_version = 4");
  }
  // 信源等级从粗粒度三档细化为七档。等级只作为权威性规则和同事件主条排序依据，
  // 不再额外复制成一个评分维度，避免同一信号被综合分重复计算。
  if (schemaVersion < 5) {
    db.pragma("foreign_keys = OFF");
    try {
      db.exec(`
        BEGIN IMMEDIATE;
        DROP TABLE IF EXISTS news_sources_v5;
        CREATE TABLE news_sources_v5 (
          id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
          homepage_url TEXT NOT NULL, poll_url TEXT NOT NULL, category TEXT NOT NULL,
          tier INTEGER NOT NULL DEFAULT 10 CHECK(tier IN (5,10,12,15,18,20,25)),
          method TEXT NOT NULL DEFAULT 'rss' CHECK(method IN ('rss','web')),
          interval_minutes INTEGER NOT NULL DEFAULT 60 CHECK(interval_minutes BETWEEN 15 AND 10080),
          enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
          last_attempt_at TEXT, last_success_at TEXT, last_error TEXT,
          etag TEXT, last_modified TEXT, content_hash TEXT,
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        INSERT INTO news_sources_v5
          SELECT id,name,homepage_url,poll_url,category,tier,method,interval_minutes,enabled,
                 last_attempt_at,last_success_at,last_error,etag,last_modified,content_hash,
                 created_at,updated_at
          FROM news_sources;
        DROP TABLE news_sources;
        ALTER TABLE news_sources_v5 RENAME TO news_sources;
        COMMIT;
      `);
    } catch (error) {
      if (db.inTransaction) db.exec("ROLLBACK");
      throw error;
    } finally {
      db.pragma("foreign_keys = ON");
    }
    const violations = db.pragma("foreign_key_check");
    if (violations.length) throw new Error("信源等级迁移后外键校验失败");
    const setTier = db.prepare("UPDATE news_sources SET tier=?,updated_at=? WHERE name=?");
    const stamp = now();
    db.transaction(() => {
      for (const [name, tier] of [
        ["IAEA 新闻", 5],
        ["IAEA 核数据服务", 5],
        ["美国核管会新闻", 5],
        ["美国核管会事件报告", 5],
        ["国家核安全局", 5],
        ["国家原子能机构", 5],
        ["ITER 新闻", 10],
        ["中国核能行业协会", 10],
        ["中国广核集团", 10],
        ["清华大学核研院", 12],
        ["中国科学院近代物理研究所", 12],
      ]) setTier.run(tier, stamp, name);
    })();
    db.pragma("user_version = 5");
  }
  // 国家原子能机构官网只有 HTTP 可用，HTTPS 会直接断连；修正地址并清空缓存头，
  // 让下轮轮询按新地址重新取一次，而不是继续沿用失败记录。
  if (schemaVersion < 6) {
    db.prepare(
      `UPDATE news_sources
       SET homepage_url=?,poll_url=?,last_error=NULL,etag=NULL,last_modified=NULL,
           content_hash=NULL,last_attempt_at=NULL,updated_at=?
       WHERE name=?`,
    ).run(
      "http://www.caea.gov.cn/",
      "http://www.caea.gov.cn/",
      now(),
      "国家原子能机构",
    );
    db.pragma("user_version = 6");
  }
  // OECD 核能署条目页没有机器可读的发布日期，采集到的条目无法确定时间，先停用来源，
  // 已经入库但没有时间的条目保留，等来源提供结构化时间后再打开。
  if (schemaVersion < 7) {
    db.prepare(
      "UPDATE news_sources SET enabled=0,updated_at=? WHERE name=? AND enabled=1",
    ).run(now(), "OECD 核能署");
    db.pragma("user_version = 7");
  }
  // 信源字段标准（迁移 v8）：把混在一起的概念拆成单一职责字段。
  //
  // 审计结论：原有体系里 tier 是权威度（7 级），method 是采集方式，
  // enabled 是生命周期状态，interval_minutes 是调度，last_error 系列是健康度原始信号；
  // 但 UI 与文档用「T0/T1/T1.2/…」和「T1/T1.5/T2 三档」两套标签描述同一个 tier，
  // 且没有调度优先级、健康分、置信度与 provenance。
  //
  // 这里只新增列并回填，不删除任何历史值：tier、method、enabled、interval_minutes、
  // category 全部保留，双写同步，回滚时旧代码仍可运行。
  if (schemaVersion < 8) {
    const sourceColumns = new Set(
      db.prepare("PRAGMA table_info(news_sources)").all().map((row) => row.name),
    );
    for (const [name, definition] of [
      // 权威度：与 tier 同一套 7 级数值，改名以避免「tier 到底是权威还是调度」的歧义。
      ["authority_level", "INTEGER NOT NULL DEFAULT 10"],
      ["priority", `TEXT NOT NULL DEFAULT 'P3'`],
      ["acquisition_type", `TEXT NOT NULL DEFAULT 'html'`],
      ["verification_status", `TEXT NOT NULL DEFAULT 'active'`],
      ["organization_id", "TEXT"],
      ["organization_name", "TEXT"],
      ["health_score", "INTEGER NOT NULL DEFAULT 100"],
      ["failure_count", "INTEGER NOT NULL DEFAULT 0"],
      ["last_failure_at", "TEXT"],
      ["next_poll_at", "TEXT"],
      ["consecutive_empty_polls", "INTEGER NOT NULL DEFAULT 0"],
      ["recent_item_count", "INTEGER NOT NULL DEFAULT 0"],
      ["discovered_from", "TEXT"],
      ["verified_at", "TEXT"],
      ["parser_profile", "TEXT"],
      ["url_versions", "TEXT NOT NULL DEFAULT '[]'"],
    ]) {
      if (!sourceColumns.has(name))
        db.exec(`ALTER TABLE news_sources ADD COLUMN ${name} ${definition}`);
    }
    const itemColumns = new Set(
      db.prepare("PRAGMA table_info(news_items)").all().map((row) => row.name),
    );
    for (const [name, definition] of [
      // 时效只保存时间戳，lag 由时间戳计算，不设「时效等级」。
      ["first_seen_at", "TEXT"],
      ["fetched_at", "TEXT"],
      ["indexed_at", "TEXT"],
      // provenance：canonicalSource 与 discoveredVia 分开保存。
      ["canonical_source_id", "INTEGER"],
      ["discovered_via", "TEXT"],
      ["original_url", "TEXT"],
      ["canonical_url", "TEXT"],
      // 分类置信度 0-1，独立于 source Authority。
      ["classification_confidence", "REAL"],
    ]) {
      if (!itemColumns.has(name))
        db.exec(`ALTER TABLE news_items ADD COLUMN ${name} ${definition}`);
    }
    db.exec(
      "CREATE INDEX IF NOT EXISTS news_sources_due ON news_sources(verification_status,next_poll_at)",
    );

    // 回填新列：与「种子写入后」共用同一个函数，避免两条路径算出不同结果。
    applySourceStandardBackfill(db);

    // 条目：历史行只有一个 discovered_at，三个时间戳同值——不假装有更细的精度，
    // 只把「发现/抓取/入库」三个语义位置明确下来，后续新条目各自记录真实时刻。
    db.exec(`
      UPDATE news_items SET first_seen_at = discovered_at WHERE first_seen_at IS NULL;
      UPDATE news_items SET fetched_at = discovered_at WHERE fetched_at IS NULL;
      UPDATE news_items SET indexed_at = discovered_at WHERE indexed_at IS NULL;
      UPDATE news_items SET canonical_url = url WHERE canonical_url IS NULL;
      UPDATE news_items SET original_url = url WHERE original_url IS NULL;
      UPDATE news_items SET discovered_via = 'registry' WHERE discovered_via IS NULL;
      UPDATE news_items SET canonical_source_id = source_id WHERE canonical_source_id IS NULL;
    `);
    // 分类置信度按证据类型回填：规则命中 > 模型判断 > 历史映射 > 来源先验。
    const setConfidence = db.prepare(
      "UPDATE news_items SET classification_confidence=? WHERE domain_method=?",
    );
    for (const [method, value] of Object.entries(CONFIDENCE_BY_EVIDENCE)) {
      if (method === "unknown") continue;
      setConfidence.run(value, method);
    }
    db.prepare(
      "UPDATE news_items SET classification_confidence=? WHERE domain IS NULL",
    ).run(CONFIDENCE_BY_EVIDENCE.unknown);

    // 迁移记录：保留旧值快照，便于回滚与事后核对，而不是直接覆盖。
    db.exec(`
      CREATE TABLE IF NOT EXISTS source_field_migration (
        id INTEGER PRIMARY KEY,
        source_id INTEGER NOT NULL,
        migrated_at TEXT NOT NULL,
        legacy_tier INTEGER, legacy_method TEXT, legacy_enabled INTEGER,
        legacy_interval_minutes INTEGER, legacy_category TEXT,
        authority_level INTEGER, priority TEXT, acquisition_type TEXT, verification_status TEXT
      );
    `);
    db.prepare(
      `INSERT INTO source_field_migration(
         source_id,migrated_at,legacy_tier,legacy_method,legacy_enabled,legacy_interval_minutes,
         legacy_category,authority_level,priority,acquisition_type,verification_status)
       SELECT id,?,tier,method,enabled,interval_minutes,category,
              authority_level,priority,acquisition_type,verification_status
       FROM news_sources`,
    ).run(now());

    // 旧列作为新字段的别名：用触发器保证任何一侧被改动时自动同步，
    // 否则「改了 tier 但 authority_level 没变」会变成第二套并行的分级。
    // 注意 method → acquisition_type 是单向投影（7 种采集方式压不回 2 种旧值），
    // 因此只做 method→acquisition_type 的前向同步，不反向覆盖。
    db.exec(`
      DROP TRIGGER IF EXISTS news_sources_sync_authority;
      CREATE TRIGGER news_sources_sync_authority
      AFTER UPDATE OF tier ON news_sources
      FOR EACH ROW WHEN NEW.tier IS NOT OLD.tier
      BEGIN UPDATE news_sources SET authority_level=NEW.tier WHERE id=NEW.id; END;

      DROP TRIGGER IF EXISTS news_sources_sync_tier;
      CREATE TRIGGER news_sources_sync_tier
      AFTER UPDATE OF authority_level ON news_sources
      FOR EACH ROW WHEN NEW.authority_level IS NOT OLD.authority_level
      BEGIN UPDATE news_sources SET tier=NEW.authority_level WHERE id=NEW.id; END;

      DROP TRIGGER IF EXISTS news_sources_sync_method;
      CREATE TRIGGER news_sources_sync_method
      AFTER UPDATE OF method ON news_sources
      FOR EACH ROW WHEN NEW.method IS NOT OLD.method
      BEGIN
        UPDATE news_sources
        SET acquisition_type = CASE NEW.method WHEN 'rss' THEN 'rss_atom' ELSE 'html' END
        WHERE id=NEW.id;
      END;

      DROP TRIGGER IF EXISTS news_sources_sync_enabled;
      CREATE TRIGGER news_sources_sync_enabled
      AFTER UPDATE OF verification_status ON news_sources
      FOR EACH ROW WHEN NEW.verification_status IS NOT OLD.verification_status
      BEGIN
        UPDATE news_sources
        SET enabled = CASE WHEN NEW.verification_status='disabled' THEN 0 ELSE 1 END
        WHERE id=NEW.id;
      END;
    `);
    db.pragma("user_version = 8");
  }
  // 迁移 v9：健康度初始标定的修正。
  // v8 给新列加了 NOT NULL DEFAULT 100，导致「已经有 last_error」的来源也停在满分，
  // 于是出现「状态已降级、健康度却是 100」的自相矛盾。这里一次性把初始分对齐到运行信号；
  // 判据只会命中「有错误但仍是满分」或「已停用但分数非零」的行，
  // 运行期写入过的真实健康度不会被覆盖。
  if (schemaVersion < 9) {
    db.exec(`
      UPDATE news_sources SET health_score =
        CASE
          WHEN enabled = 0 THEN 0
          WHEN last_error IS NOT NULL THEN 40
          WHEN last_success_at IS NULL THEN 80
          ELSE 100
        END
      WHERE health_score IS NULL
         OR (last_error IS NOT NULL AND health_score >= 100)
         OR (enabled = 0 AND health_score > 0);
    `);
    db.pragma("user_version = 9");
  }
  // 迁移 v10：Organization 层与 API 来源的查询画像。
  //
  // 为什么需要 organizations 表：一个机构会派生多个 feed（学院新闻 / 通知公告 /
  // 科研进展 / 招聘），它们必须指向同一个 organization_id 才能做机构级统计与去重。
  // 之前 organization_id 只是一列空文本，没有可校验的机构实体。
  //
  // query_profile：学术 API 的查询词必须显式保存（例如 "nuclear physics"），
  // 并由 API 适配器读取——不允许在代码里写死，也不允许全库扫取。
  if (schemaVersion < 10) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS organizations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        aliases TEXT NOT NULL DEFAULT '[]',
        homepage TEXT,
        authority_level INTEGER NOT NULL DEFAULT 10,
        kind TEXT,
        country TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS organizations_authority ON organizations(authority_level);
    `);
    const sourceCols = new Set(
      db.prepare("PRAGMA table_info(news_sources)").all().map((row) => row.name),
    );
    // parser_profile 已存在（v8 之前就加了）；这里补 query_profile 与 feed 级元数据。
    for (const [name, definition] of [
      ["query_profile", "TEXT"],
      ["section", "TEXT"],
      ["feed_kind", "TEXT"],
      ["blocked_reason", "TEXT"],
    ]) {
      if (!sourceCols.has(name))
        db.exec(`ALTER TABLE news_sources ADD COLUMN ${name} ${definition}`);
    }
    // 把已有来源的 organization_name 回填成正式机构记录，避免新旧两套机构口径。
    const stamp = now();
    const insertOrg = db.prepare(
      `INSERT OR IGNORE INTO organizations(id,name,aliases,homepage,authority_level,kind,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?)`,
    );
    const legacyOrgs = db
      .prepare(
        `SELECT name,homepage_url,authority_level FROM news_sources
         WHERE organization_id IS NULL OR organization_id = ''`,
      )
      .all();
    db.transaction(() => {
      for (const row of legacyOrgs) {
        // 用来源名做机构 id 的种子（已有来源尚未拆分 feed，一来源一机构）。
        const orgId = `legacy-${Buffer.from(row.name).toString("hex").slice(0, 16)}`;
        insertOrg.run(
          orgId,
          row.name,
          "[]",
          row.homepage_url,
          row.authority_level,
          "legacy",
          stamp,
          stamp,
        );
        db.prepare(
          "UPDATE news_sources SET organization_id=?,organization_name=COALESCE(organization_name,?) WHERE name=?",
        ).run(orgId, row.name, row.name);
      }
    })();
    db.pragma("user_version = 10");
  }
  // 迁移 v11：修正 v10 里 legacy 机构 id 的哈希碰撞。
  //
  // v10 用 `name` 的 UTF-8 十六进制前 16 位当 id，中文名只够覆盖 2 个多字，
  // 于是 19 个来源只生成了 17 个机构（两组来源被合并到同一机构）。
  // 这里改用完整十六进制，并把受影响的来源指回正确的机构。
  if (schemaVersion < 11) {
    const legacyOrgs = db
      .prepare("SELECT id,name FROM organizations WHERE id LIKE 'legacy-%'")
      .all();
    const insertOrg = db.prepare(
      `INSERT OR IGNORE INTO organizations(id,name,aliases,homepage,authority_level,kind,created_at,updated_at)
       SELECT ?,name,aliases,homepage,authority_level,kind,created_at,updated_at FROM organizations WHERE id=?`,
    );
    const moveSources = db.prepare(
      "UPDATE news_sources SET organization_id=? WHERE organization_id=?",
    );
    const dropOrg = db.prepare("DELETE FROM organizations WHERE id=?");
    db.transaction(() => {
      for (const org of legacyOrgs) {
        const nextId = `legacy-${Buffer.from(org.name).toString("hex")}`;
        if (nextId === org.id) continue;
        insertOrg.run(nextId, org.id);
        moveSources.run(nextId, org.id);
        dropOrg.run(org.id);
      }
    })();
    db.pragma("user_version = 11");
  }
  // 迁移 v12：把 legacy 机构彻底拆回「一个来源一个机构」。
  //
  // v10 的截断哈希把不同来源合并到了同一个机构，v11 只是重算 id，
  // 已经合并的信息无法凭 id 恢复。这里换一个方向：以**来源自身的名字**为准，
  // 为每条来源确保存在对应的机构记录，再把来源指回去；最后清掉不再被引用的机构。
  if (schemaVersion < 12) {
    linkLegacyOrganizations(db);
    db.pragma("user_version = 12");
  }
  // 迁移 v13：补齐 parser_profile，并修正被「按周期反推」覆盖过的优先级。
  //
  // 背景：applySourceStandardBackfill 初期无条件按 interval_minutes 重算 priority，
  // 把种子声明的 P1 覆盖成了周期对应的 P2/P4。那个覆盖已修掉（只在历史迁移时推断），
  // 这里把已经写错的既有来源改回按性质声明的优先级。
  // parser_profile 之前只对新来源写入，历史来源一直是空，也在这里补齐。
  if (schemaVersion < 13) {
    // 采集方式 → 解析画像：结构化订阅与 API 用各自解析器，其余走网页列表。
    db.exec(`
      UPDATE news_sources SET parser_profile =
        CASE acquisition_type
          WHEN 'rss_atom' THEN 'rss_atom'
          WHEN 'api' THEN COALESCE(parser_profile, 'api')
          ELSE 'html_list'
        END
      WHERE parser_profile IS NULL OR parser_profile = '';
    `);
    // 既有种子来源的优先级：监管与官方接口偏高，静态资料与非正式来源偏低。
    const seededPriorities = [
      ["IAEA 新闻", "P1"],
      ["美国核管会新闻", "P1"],
      ["美国核管会事件报告", "P1"],
      ["国家核安全局", "P1"],
      ["国家原子能机构", "P1"],
      ["生态环境部", "P1"],
      ["ITER 新闻", "P2"],
      ["中国核能行业协会", "P2"],
      ["中国广核集团", "P2"],
      ["World Nuclear News", "P2"],
      ["美国能源部核能办公室", "P2"],
      ["清华大学核研院", "P3"],
      ["中国科学院近代物理研究所", "P3"],
      ["世界核协会", "P3"],
      ["IAEA 核数据服务", "P4"],
      ["arXiv 核理论", "P4"],
      ["arXiv 核实验", "P4"],
      ["OECD 核能署", "P4"],
      ["科学网人才", "P4"],
    ];
    const setPriority = db.prepare(
      "UPDATE news_sources SET priority=?,updated_at=? WHERE name=?",
    );
    const stamp13 = now();
    db.transaction(() => {
      for (const [name, priority] of seededPriorities) setPriority.run(priority, stamp13, name);
    })();
    db.pragma("user_version = 13");
  }
  // 迁移 v14：历史来源补上 discovered_from。
  // 这一列记录「这条来源是怎么进来的」：人工核验的种子、学术 API 种子，
  // 或旧站迁移。留空会让人无法判断一条来源的来路。
  if (schemaVersion < 14) {
    db.prepare(
      "UPDATE news_sources SET discovered_from=?,updated_at=? WHERE discovered_from IS NULL OR discovered_from=''",
    ).run("legacy-import", now());
    db.pragma("user_version = 14");
  }
  // 迁移 v15：清理被会议日期、未来卷期或模板年份误认成“发布时间”的历史数据。
  // 发布时间是已发生事实，最多允许 36 小时时区偏差；未来日期留空等待来源提供真实时间。
  if (schemaVersion < 15) {
    db.exec(`
      UPDATE news_items SET published_at=NULL
      WHERE published_at IS NOT NULL
        AND julianday(published_at) > julianday('now','+36 hours');
    `);
    db.pragma("user_version = 15");
  }
  // 迁移 v16：候选来源还没有通过验证，verified_at 必须为空。
  // 早期通用回填把 created_at 写进了所有来源，导致生命周期语义失真。
  if (schemaVersion < 16) {
    db.exec(`UPDATE news_sources SET verified_at=NULL WHERE verification_status='candidate';`);
    db.pragma("user_version = 16");
  }
  // 迁移 v17：把首次建库/扩源时一次性抓到的历史资料与实时采集分开。
  // 只有 live 条目参与“发现延迟”SLA；否则刚接入一个旧档案站就会把 P95 拉到数年。
  if (schemaVersion < 17) {
    db.exec(`
      UPDATE news_items SET ingestion_mode =
        CASE
          WHEN published_at IS NOT NULL AND first_seen_at IS NOT NULL
            AND julianday(first_seen_at)-julianday(published_at) > 7 THEN 'backfill'
          ELSE 'live'
        END;
      CREATE INDEX IF NOT EXISTS news_items_ingestion
        ON news_items(ingestion_mode,first_seen_at);
    `);
    db.pragma("user_version = 17");
  }
  // 迁移 v18：运行中心保存低频只读趋势快照。
  // 5 分钟粒度、默认只保留 8 天；不记录 URL、正文、凭据或用户数据。
  if (schemaVersion < 18) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS operations_metrics (
        id INTEGER PRIMARY KEY,
        recorded_at TEXT NOT NULL UNIQUE,
        load_5m_per_cpu REAL,
        memory_used_percent REAL,
        disk_used_percent REAL,
        items_24h INTEGER NOT NULL DEFAULT 0,
        crawler_warning_count INTEGER NOT NULL DEFAULT 0,
        degraded_sources INTEGER NOT NULL DEFAULT 0,
        ai_pending INTEGER NOT NULL DEFAULT 0,
        ai_failed INTEGER NOT NULL DEFAULT 0,
        image_pending INTEGER NOT NULL DEFAULT 0,
        discovery_candidates INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS operations_metrics_time
        ON operations_metrics(recorded_at);
    `);
    db.pragma("user_version = 18");
  }
  // 迁移 v19：统一资源时间质量阈值。发布时间不能明显晚于平台首次发现时间；
  // 未来会议/活动日期应进入独立 temporal fact，而不是污染 published_at。
  if (schemaVersion < 19) {
    db.exec(`
      UPDATE news_items SET published_at=NULL
      WHERE published_at IS NOT NULL
        AND (
          julianday(published_at) > julianday('now','+18 hours')
          OR (
            first_seen_at IS NOT NULL
            AND julianday(published_at) > julianday(first_seen_at,'+18 hours')
          )
        );
    `);
    db.pragma("user_version = 19");
  }
  // 迁移 v20：信源 provenance 成为一等数据。一个来源可以被多种机制、多条证据重复发现，
  // 不能再把来源链压缩成 news_sources.discovered_from 的单字符串。
  if (schemaVersion < 20) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS source_provenance (
        id INTEGER PRIMARY KEY,
        provenance_key TEXT NOT NULL UNIQUE,
        source_id INTEGER NOT NULL REFERENCES news_sources(id) ON DELETE CASCADE,
        parent_source_id INTEGER REFERENCES news_sources(id) ON DELETE SET NULL,
        evidence_url TEXT,
        provider_id TEXT NOT NULL,
        mechanism TEXT NOT NULL,
        evidence TEXT,
        discovery_score REAL,
        metadata TEXT NOT NULL DEFAULT '{}',
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        observed_count INTEGER NOT NULL DEFAULT 1
      );
      CREATE INDEX IF NOT EXISTS source_provenance_source
        ON source_provenance(source_id,last_seen_at DESC);
      CREATE INDEX IF NOT EXISTS source_provenance_parent
        ON source_provenance(parent_source_id,last_seen_at DESC);
      CREATE INDEX IF NOT EXISTS source_provenance_provider
        ON source_provenance(provider_id,last_seen_at DESC);
    `);
    db.pragma("user_version = 20");
  }
  // 迁移 v21：早期自动发现已把父来源编码在 discovered_from 中，但当时还没有 provenance 表。
  // 只恢复能够确定的父子关系；精确证据页面无法还原时明确标记 reconstructed，不伪造文章证据。
  if (schemaVersion < 21) {
    db.exec(`
      INSERT OR IGNORE INTO source_provenance(
        provenance_key,source_id,parent_source_id,evidence_url,provider_id,mechanism,evidence,
        discovery_score,metadata,first_seen_at,last_seen_at,observed_count
      )
      SELECT
        'reconstructed:site-navigation:' || child.id,
        child.id,
        parent.id,
        COALESCE(parent.homepage_url,parent.poll_url),
        'site_navigation',
        'rule',
        '根据历史 discovered_from 恢复父来源关系；精确发现页面不可恢复',
        NULL,
        '{"reconstructed":true}',
        COALESCE(child.created_at,child.updated_at,datetime('now')),
        COALESCE(child.updated_at,child.created_at,datetime('now')),
        1
      FROM news_sources child
      JOIN news_sources parent
        ON child.discovered_from='provider:site-navigation:source:' || parent.id
      WHERE child.discovered_from LIKE 'provider:site-navigation:source:%';
    `);
    db.pragma("user_version = 21");
  }
  // 迁移 v22：清理早期 site_navigation 将文章/静态知识详情页误作“持续信源”的候选。
  // 仅处理高置信 URL 模式；不删除记录，保留 provenance 与 blocked_reason 供复盘。
  if (schemaVersion < 22) {
    db.exec(`
      UPDATE news_sources
      SET verification_status='disabled',enabled=0,next_poll_at=NULL,
          blocked_reason='自动清理：历史站内导航把资源详情页误作信源候选',
          updated_at=datetime('now')
      WHERE verification_status='candidate'
        AND discovered_from LIKE 'provider:site-navigation:source:%'
        AND (
          poll_url LIKE '%/site/content/%.html'
          OR poll_url GLOB '*/t????????_*.html'
          OR poll_url GLOB '*/node/[0-9]*/*'
          OR poll_url LIKE '%/fusion-energy/%'
          OR poll_url LIKE '%/fusion-glossary'
          OR poll_url LIKE '%/public/education/%'
          OR poll_url LIKE '%/public/infused-%'
        );
    `);
    db.pragma("user_version = 22");
  }
  // 迁移 v23：AI 来源线索先作为 derived hint 保存，不直接创建或验证 news_source。
  // evidence_url 永远指向产生线索的资源页面；未知机构允许先无 target_url，避免模型猜官网。
  if (schemaVersion < 23) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS source_hints (
        id INTEGER PRIMARY KEY,
        hint_key TEXT NOT NULL UNIQUE,
        news_item_id INTEGER NOT NULL REFERENCES news_items(id) ON DELETE CASCADE,
        parent_source_id INTEGER REFERENCES news_sources(id) ON DELETE SET NULL,
        evidence_url TEXT,
        organization_name TEXT NOT NULL,
        target_url TEXT,
        relation TEXT NOT NULL,
        evidence TEXT,
        confidence REAL NOT NULL,
        model TEXT,
        status TEXT NOT NULL DEFAULT 'candidate',
        resolved_source_id INTEGER REFERENCES news_sources(id) ON DELETE SET NULL,
        metadata TEXT NOT NULL DEFAULT '{}',
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        observed_count INTEGER NOT NULL DEFAULT 1
      );
      CREATE INDEX IF NOT EXISTS source_hints_status
        ON source_hints(status,confidence DESC,last_seen_at DESC);
      CREATE INDEX IF NOT EXISTS source_hints_item
        ON source_hints(news_item_id,last_seen_at DESC);
      CREATE INDEX IF NOT EXISTS source_hints_parent
        ON source_hints(parent_source_id,last_seen_at DESC);
    `);
    db.pragma("user_version = 23");
  }
  // 迁移 v24：磁盘百分比只有 0.1% 精度，在 40 GiB 主机上约等于 40 MiB，
  // 不足以判断短期增长速度。保存精确字节数用于容量趋势与预警，不记录文件名或用户数据。
  if (schemaVersion < 24) {
    const metricColumns = new Set(
      db.prepare("PRAGMA table_info(operations_metrics)").all().map((row) => row.name),
    );
    if (!metricColumns.has("disk_used_bytes"))
      db.exec("ALTER TABLE operations_metrics ADD COLUMN disk_used_bytes INTEGER");
    if (!metricColumns.has("disk_available_bytes"))
      db.exec("ALTER TABLE operations_metrics ADD COLUMN disk_available_bytes INTEGER");
    db.pragma("user_version = 24");
  }
  // 迁移 v25：Organization 之间的关系成为一等、可追溯事实。
  //
  // Shared organization resource graph across enabled Field Packs.
  // 不从机构名称推断母子关系；只有官方专项调研、人工核验、规则或 AI 产生了
  // 明确 evidence 时才写入。AI / 规则关系可以先进入 candidate，只有 verified
  // 关系参与组织层级布局。
  if (schemaVersion < 25) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS organization_relations (
        id INTEGER PRIMARY KEY,
        source_organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        target_organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        relation_type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'candidate'
          CHECK(status IN ('candidate','verified','rejected')),
        evidence_url TEXT,
        evidence TEXT,
        mechanism TEXT NOT NULL DEFAULT 'manual'
          CHECK(mechanism IN ('manual','research','rule','ai','import')),
        confidence REAL,
        metadata TEXT NOT NULL DEFAULT '{}',
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        UNIQUE(source_organization_id,target_organization_id,relation_type)
      );
      CREATE INDEX IF NOT EXISTS organization_relations_source
        ON organization_relations(source_organization_id,status,relation_type);
      CREATE INDEX IF NOT EXISTS organization_relations_target
        ON organization_relations(target_organization_id,status,relation_type);
      CREATE INDEX IF NOT EXISTS organization_relations_status
        ON organization_relations(status,last_seen_at DESC);
    `);
    db.pragma("user_version = 25");
  }
  // 迁移 v26：未确认机构归属的来源不再伪造成“一来源一机构”。
  //
  // v10-v12 为了避免空 organization_id，把每条来源生成了一个 legacy-* 机构。
  // 这会把栏目页、导航页甚至污染标题变成“机构”，破坏组织图谱语义。
  // 来源与 provenance 都保留，只解绑 synthetic legacy 机构；legacy 行暂留作历史兼容，
  // 不参与正式机构匹配/图谱。后续只有有证据的 seed、人工确认或确定性继承才写 organization_id。
  if (schemaVersion < 26) {
    db.exec(`
      UPDATE news_sources
         SET organization_id=NULL, organization_name=NULL
       WHERE organization_id LIKE 'legacy-%';
    `);
    db.pragma("user_version = 26");
  }
  // 迁移 v27：资讯互动独立于社区帖子，但复用同一产品互动语义。
  // 评论属于 news_item；收藏属于用户与 news_item；关注属于用户与 news_source。
  if (schemaVersion < 27) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS news_comments (
        id INTEGER PRIMARY KEY,
        news_item_id INTEGER NOT NULL REFERENCES news_items(id) ON DELETE CASCADE,
        author INTEGER NOT NULL REFERENCES people(id),
        content TEXT NOT NULL,
        visible INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS news_comments_item
        ON news_comments(news_item_id,visible,id);
      CREATE TABLE IF NOT EXISTS news_reactions (
        user_id INTEGER NOT NULL REFERENCES people(id),
        news_item_id INTEGER NOT NULL REFERENCES news_items(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK(kind IN ('save')),
        created_at TEXT NOT NULL,
        PRIMARY KEY(user_id,news_item_id,kind)
      );
      CREATE INDEX IF NOT EXISTS news_reactions_item
        ON news_reactions(news_item_id,kind);
      CREATE TABLE IF NOT EXISTS news_source_follows (
        user_id INTEGER NOT NULL REFERENCES people(id),
        source_id INTEGER NOT NULL REFERENCES news_sources(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY(user_id,source_id)
      );
      CREATE INDEX IF NOT EXISTS news_source_follows_source
        ON news_source_follows(source_id,user_id);
    `);
    db.pragma("user_version = 27");
  }
  // 迁移 v28：AI 运行成为可追溯的一等事实。
  // 业务表继续保存最终结果；这里记录“谁、何时、用什么模型、以什么阶段处理过它”，
  // 供飞轮实时状态、管理员追溯和未来统一调度器复用。它不是第二份业务结果表。
  if (schemaVersion < 28) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ai_runs (
        id INTEGER PRIMARY KEY,
        task_type TEXT NOT NULL,
        provider TEXT,
        model TEXT,
        status TEXT NOT NULL CHECK(status IN ('queued','running','completed','failed','interrupted')),
        selected_items INTEGER NOT NULL DEFAULT 0,
        input_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        metadata TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        started_at TEXT,
        finished_at TEXT,
        error TEXT
      );
      CREATE INDEX IF NOT EXISTS ai_runs_status ON ai_runs(status,created_at DESC);
      CREATE INDEX IF NOT EXISTS ai_runs_task ON ai_runs(task_type,created_at DESC);

      CREATE TABLE IF NOT EXISTS ai_run_items (
        id INTEGER PRIMARY KEY,
        run_id INTEGER NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
        resource_type TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        label TEXT,
        phase TEXT NOT NULL DEFAULT 'queued',
        mode TEXT,
        queue_position INTEGER,
        attempts INTEGER NOT NULL DEFAULT 0,
        estimated_input_tokens INTEGER NOT NULL DEFAULT 0,
        image_count INTEGER NOT NULL DEFAULT 0,
        metadata TEXT NOT NULL DEFAULT '{}',
        queued_at TEXT NOT NULL,
        started_at TEXT,
        finished_at TEXT,
        error TEXT,
        UNIQUE(run_id,resource_type,resource_id)
      );
      CREATE INDEX IF NOT EXISTS ai_run_items_resource
        ON ai_run_items(resource_type,resource_id,run_id DESC);
      CREATE INDEX IF NOT EXISTS ai_run_items_phase ON ai_run_items(phase,run_id DESC);
    `);
    db.pragma("user_version = 28");
  }
  // 迁移 v29：Resource provenance 独立于业务结果，记录资源是如何进入系统的。
  // 自动采集由触发器补记录；管理员人工提交显式写 actor，便于完整追溯。
  if (schemaVersion < 29) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS resource_provenance (
        id INTEGER PRIMARY KEY,
        resource_type TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        mechanism TEXT NOT NULL,
        actor_id INTEGER REFERENCES people(id) ON DELETE SET NULL,
        evidence_url TEXT,
        metadata TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS resource_provenance_resource
        ON resource_provenance(resource_type,resource_id,created_at DESC);

      INSERT INTO resource_provenance(
        resource_type,resource_id,mechanism,actor_id,evidence_url,metadata,created_at
      )
      SELECT 'news_item',CAST(i.id AS TEXT),COALESCE(i.discovered_via,'legacy'),NULL,
             COALESCE(i.original_url,i.url),
             json_object('source_id',i.source_id,'canonical_source_id',i.canonical_source_id),
             COALESCE(i.first_seen_at,i.discovered_at,datetime('now'))
        FROM news_items i
       WHERE NOT EXISTS (
         SELECT 1 FROM resource_provenance p
          WHERE p.resource_type='news_item' AND p.resource_id=CAST(i.id AS TEXT)
       );

      CREATE TRIGGER IF NOT EXISTS news_items_provenance_after_insert
      AFTER INSERT ON news_items
      WHEN COALESCE(NEW.discovered_via,'') <> 'admin_manual'
      BEGIN
        INSERT INTO resource_provenance(
          resource_type,resource_id,mechanism,actor_id,evidence_url,metadata,created_at
        ) VALUES(
          'news_item',CAST(NEW.id AS TEXT),COALESCE(NEW.discovered_via,'registry'),NULL,
          COALESCE(NEW.original_url,NEW.url),
          json_object('source_id',NEW.source_id,'canonical_source_id',NEW.canonical_source_id),
          COALESCE(NEW.first_seen_at,NEW.discovered_at,datetime('now'))
        );
      END;
    `);
    db.pragma("user_version = 29");
  }
  // 迁移 v30：后台飞轮从“定时器拼接”升级为可恢复的独立 worker。
  // 业务表仍然是任务事实源；这里只补 AI 自动回流字段和 worker 运行审计，
  // 不引入第二套消息队列，也不复制业务结果。
  if (schemaVersion < 30) {
    const itemColumns = new Set(
      db.prepare("PRAGMA table_info(news_items)").all().map((row) => row.name),
    );
    for (const [name, definition] of [
      ["ai_retry_after", "TEXT"],
      ["ai_retry_cycles", "INTEGER NOT NULL DEFAULT 0"],
    ]) {
      if (!itemColumns.has(name))
        db.exec("ALTER TABLE news_items ADD COLUMN " + name + " " + definition);
    }
    db.exec(`
      CREATE INDEX IF NOT EXISTS news_items_ai_retry
        ON news_items(ai_attempts,ai_retry_after);
      CREATE TABLE IF NOT EXISTS flywheel_runs (
        id INTEGER PRIMARY KEY,
        worker_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('completed','failed')),
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        result TEXT NOT NULL DEFAULT '{}',
        error TEXT,
        consecutive_failures INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS flywheel_runs_worker
        ON flywheel_runs(worker_id,finished_at DESC);
      CREATE INDEX IF NOT EXISTS flywheel_runs_time
        ON flywheel_runs(finished_at DESC);
    `);
    db.pragma("user_version = 30");
  }
  // 迁移 v31：候选信源拥有自己的验证生命周期，避免 candidate 永久占住扩源背压。
  if (schemaVersion < 31) {
    const sourceColumns = new Set(
      db.prepare("PRAGMA table_info(news_sources)").all().map((row) => row.name),
    );
    for (const [name, definition] of [
      ["verification_attempts", "INTEGER NOT NULL DEFAULT 0"],
      ["verification_retry_after", "TEXT"],
    ]) {
      if (!sourceColumns.has(name))
        db.exec("ALTER TABLE news_sources ADD COLUMN " + name + " " + definition);
    }
    db.exec(`
      CREATE INDEX IF NOT EXISTS news_sources_candidate_retry
        ON news_sources(verification_status,verification_retry_after);
      UPDATE news_sources
         SET verification_attempts=CASE
               WHEN blocked_reason LIKE '验证未通过：%' THEN 1
               ELSE 0
             END,
             verification_retry_after=CASE
               WHEN blocked_reason LIKE '验证未通过：%'
                 THEN datetime(COALESCE(last_attempt_at,updated_at,created_at),'+24 hours')
               ELSE NULL
             END
       WHERE verification_status='candidate'
         AND (discovered_from LIKE 'provider:site-navigation:%'
              OR discovered_from LIKE 'provider:sitemap:%'
              OR discovered_from LIKE 'provider:academic-query:%');
    `);
    db.pragma("user_version = 31");
  }
  // 迁移 v32：外置 Hot Control Plane 只保存 AIHot 入场前事实与同步审计。
  // AIHot 仍然是正式 Sources / Content / Runs 的事实源；这里不复制其运行状态与内容表。
  if (schemaVersion < 32) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS hot_source_candidates (
        id INTEGER PRIMARY KEY,
        field_id TEXT NOT NULL,
        source_identity TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'candidate'
          CHECK(status IN ('candidate','ready','synced','failed')),
        preview_result TEXT,
        previewed_at TEXT,
        synced_source_id TEXT,
        synced_at TEXT,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(field_id,source_identity)
      );
      CREATE INDEX IF NOT EXISTS hot_source_candidates_field_status
        ON hot_source_candidates(field_id,status,updated_at DESC);

      CREATE TABLE IF NOT EXISTS hot_source_provenance (
        id INTEGER PRIMARY KEY,
        candidate_id INTEGER NOT NULL REFERENCES hot_source_candidates(id) ON DELETE CASCADE,
        provenance_key TEXT NOT NULL UNIQUE,
        parent_source_id TEXT,
        evidence_url TEXT,
        provider_id TEXT NOT NULL,
        mechanism TEXT NOT NULL,
        evidence TEXT NOT NULL DEFAULT '',
        discovery_score REAL,
        metadata TEXT NOT NULL DEFAULT '{}',
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        observed_count INTEGER NOT NULL DEFAULT 1
      );
      CREATE INDEX IF NOT EXISTS hot_source_provenance_candidate
        ON hot_source_provenance(candidate_id,last_seen_at DESC);

      CREATE TABLE IF NOT EXISTS hot_source_sync_runs (
        id INTEGER PRIMARY KEY,
        candidate_id INTEGER NOT NULL REFERENCES hot_source_candidates(id) ON DELETE CASCADE,
        field_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('created','duplicate','failed')),
        remote_source_id TEXT,
        result TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS hot_source_sync_runs_candidate
        ON hot_source_sync_runs(candidate_id,created_at DESC);
    `);
    db.pragma("user_version = 32");
  }
  if (schemaVersion < 33) {
    db.exec(`
      ALTER TABLE people ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0 CHECK(is_guest IN (0,1));
      ALTER TABLE people ADD COLUMN last_active_at TEXT;
      CREATE INDEX IF NOT EXISTS people_guest_activity ON people(is_guest,last_active_at);
      CREATE TABLE IF NOT EXISTS guest_native_cleanup (identity TEXT PRIMARY KEY, queued_at TEXT NOT NULL);
    `);
    db.pragma("user_version = 33");
  }
  if (schemaVersion < 34) {
    const replyCols = new Set(db.pragma("table_info(replies)").map((col) => col.name));
    if (!replyCols.has("parent_id")) {
      db.exec("ALTER TABLE replies ADD COLUMN parent_id INTEGER REFERENCES replies(id) ON DELETE CASCADE");
    }
    if (!replyCols.has("reply_to_user_id")) {
      db.exec("ALTER TABLE replies ADD COLUMN reply_to_user_id INTEGER REFERENCES people(id)");
    }
    if (!replyCols.has("reply_to_comment_id")) {
      db.exec("ALTER TABLE replies ADD COLUMN reply_to_comment_id INTEGER REFERENCES replies(id) ON DELETE SET NULL");
    }
    db.exec(`
      CREATE INDEX IF NOT EXISTS replies_parent ON replies(entry_id, parent_id, id);
      CREATE TABLE IF NOT EXISTS reply_reactions (
        user_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        reply_id INTEGER NOT NULL REFERENCES replies(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK(kind IN ('like')),
        created_at TEXT NOT NULL,
        PRIMARY KEY(user_id, reply_id, kind)
      );
      CREATE INDEX IF NOT EXISTS reply_reactions_reply ON reply_reactions(reply_id, kind);
    `);
    db.pragma("user_version = 34");
  }
  if (schemaVersion < 35) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_access_grants (
        account_key TEXT NOT NULL,
        app_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'approved' CHECK(status IN ('approved','revoked')),
        role_level TEXT NOT NULL DEFAULT 'member',
        note TEXT NOT NULL DEFAULT '',
        granted_by INTEGER REFERENCES people(id),
        granted_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY(account_key, app_id)
      );
      CREATE INDEX IF NOT EXISTS app_access_grants_app ON app_access_grants(app_id, status);
      CREATE TABLE IF NOT EXISTS app_access_requests (
        id INTEGER PRIMARY KEY,
        account_key TEXT NOT NULL,
        user_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        app_id TEXT NOT NULL,
        app_label TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
        reviewer_id INTEGER REFERENCES people(id),
        review_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        reviewed_at TEXT
      );
      CREATE INDEX IF NOT EXISTS app_access_requests_status ON app_access_requests(status, id DESC);
      CREATE INDEX IF NOT EXISTS app_access_requests_account ON app_access_requests(account_key, app_id);
    `);
    const seedAt = now();
    const seedGrant = db.prepare(
      `INSERT OR IGNORE INTO app_access_grants(account_key,app_id,status,role_level,note,granted_at,updated_at)
       VALUES(?,?,'approved',?,'历史存量权限初始化',?,?)`,
    );
    const pCols = new Set(db.pragma("table_info(people)").map((col) => col.name));
    const selFamily = pCols.has("is_family") ? "is_family" : "0 AS is_family";
    const selGuest = pCols.has("is_guest") ? "is_guest=0 AND " : "";
    const selKey = pCols.has("account_key") ? "account_key" : "NULL AS account_key";
    for (const p of db.prepare(`SELECT ${selKey}, role, ${selFamily} FROM people WHERE ${selGuest}disabled=0 AND account_key IS NOT NULL`).all()) {
      let configuredApps = [];
      try {
        const rawCat = JSON.parse(String(process.env.SUPER_AGENT_ACCESS_CATALOG_JSON || "[]"));
        if (Array.isArray(rawCat)) configuredApps = rawCat.filter((x) => /^[a-z0-9][a-z0-9_-]{0,31}$/.test(String(x?.id || "").trim().toLowerCase()));
      } catch { configuredApps = []; }
      if (p.role === "admin") {
        for (const item of configuredApps) {
          seedGrant.run(p.account_key, String(item.id).trim().toLowerCase(), "admin", seedAt, seedAt);
        }
      } else if (p.is_family) {
        for (const item of configuredApps.filter((x) => x?.familyDefault === true)) {
          seedGrant.run(p.account_key, String(item.id).trim().toLowerCase(), "member", seedAt, seedAt);
        }
      }
    }
    db.pragma("user_version = 35");
  }
  if (schemaVersion < 36) {
    const pCols36 = new Set(db.pragma("table_info(people)").map((col) => col.name));
    if (!pCols36.has("password_policy")) {
      db.exec("ALTER TABLE people ADD COLUMN password_policy TEXT NOT NULL DEFAULT 'auto'");
    }
    if (!pCols36.has("password_changed_at")) {
      db.exec("ALTER TABLE people ADD COLUMN password_changed_at TEXT");
    }
    if (!pCols36.has("must_change_password")) {
      db.exec("ALTER TABLE people ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0");
    }
    const gCols36 = new Set(db.pragma("table_info(app_access_grants)").map((col) => col.name));
    if (!gCols36.has("scope_json")) {
      db.exec("ALTER TABLE app_access_grants ADD COLUMN scope_json TEXT NOT NULL DEFAULT '[]'");
    }
    db.exec(`
      CREATE TABLE IF NOT EXISTS account_aliases (
        id INTEGER PRIMARY KEY,
        account_key TEXT NOT NULL,
        alias TEXT NOT NULL COLLATE NOCASE UNIQUE,
        alias_type TEXT NOT NULL DEFAULT 'login' CHECK(alias_type IN ('login','nickname','former')),
        can_login INTEGER NOT NULL DEFAULT 1,
        disabled INTEGER NOT NULL DEFAULT 0,
        created_by INTEGER REFERENCES people(id),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS account_aliases_account ON account_aliases(account_key, disabled);
      CREATE TABLE IF NOT EXISTS account_credentials (
        id INTEGER PRIMARY KEY,
        account_key TEXT NOT NULL,
        label TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'secondary' CHECK(kind IN ('secondary','app_password','temp_reset')),
        charset_policy TEXT NOT NULL DEFAULT 'unicode_cn' CHECK(charset_policy IN ('ascii_only','unicode_cn')),
        password_hash TEXT NOT NULL,
        disabled INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT,
        last_used_at TEXT,
        created_by INTEGER REFERENCES people(id),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS account_credentials_account ON account_credentials(account_key, disabled);
    `);
    db.pragma("user_version = 36");
  }
  if (schemaVersion < 37) {
    const pCols37 = new Set(db.pragma("table_info(people)").map((col) => col.name));
    if (!pCols37.has("auth_epoch")) {
      db.exec("ALTER TABLE people ADD COLUMN auth_epoch INTEGER NOT NULL DEFAULT 1");
    }
    const gCols37 = new Set(db.pragma("table_info(app_access_grants)").map((col) => col.name));
    if (!gCols37.has("grant_version")) {
      db.exec("ALTER TABLE app_access_grants ADD COLUMN grant_version INTEGER NOT NULL DEFAULT 1");
    }
    db.pragma("user_version = 37");
  }
  db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('guest_retention_days','180')").run();
  const seedSource = db.prepare(`
    INSERT OR IGNORE INTO news_sources
      (name,homepage_url,poll_url,category,tier,method,interval_minutes,enabled,priority,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
  `);
  const timestamp = now();
  // 每行末尾是调度优先级：由来源性质决定（监管与接口偏高，静态资料偏低），
  // 与权威度无关；也不会被「按轮询周期反推」覆盖（那个推断只用于历史迁移）。
  // Deployers provide curated domain feeds via private overlays or external native HOT engines.
  for (const source of [])
    seedSource.run(...source, timestamp, timestamp);
  // 新加入的来源首次轮询按序错开，避免同一分钟集中请求上游，也避免与模型调用抢时段。
  const unphased = db
    .prepare(
      "SELECT id,interval_minutes FROM news_sources WHERE last_attempt_at IS NULL ORDER BY id",
    )
    .all();
  const phaseSource = db.prepare("UPDATE news_sources SET last_attempt_at=? WHERE id=?");
  unphased.forEach((source, index) => {
    const interval = Math.max(15, Number(source.interval_minutes) || 60);
    const phase = Math.round((interval * index) / Math.max(1, unphased.length));
    phaseSource.run(
      new Date(Date.now() - (interval - phase) * 60_000).toISOString(),
      source.id,
    );
  });
  // 种子来源也要走一遍标准回填：新库首次写入时 authority_level 等列只有默认值，
  // 不补这一步就会出现「tier=5 但 authority_level=10」的隐性第二套分级。
  applySourceStandardBackfill(db);
  // 每个来源至少要有一条 provenance；历史来源无法恢复当年的精确证据时明确标记为 backfill，
  // 不伪造“来自某篇文章”的事实。后续新发现会追加更精确的 provenance edge。
  db.exec(`
    INSERT OR IGNORE INTO source_provenance(
      provenance_key,source_id,parent_source_id,evidence_url,provider_id,mechanism,evidence,
      discovery_score,metadata,first_seen_at,last_seen_at,observed_count
    )
    SELECT
      'backfill:' || id,id,NULL,COALESCE(homepage_url,poll_url),
      'legacy_backfill','import',
      '历史来源回填：' || COALESCE(discovered_from,'registry/seed'),
      NULL,'{}',COALESCE(created_at,updated_at,datetime('now')),
      COALESCE(updated_at,created_at,datetime('now')),1
    FROM news_sources s
    WHERE NOT EXISTS (SELECT 1 FROM source_provenance p WHERE p.source_id=s.id);
  `);
  // 未确认机构归属的来源允许保持 NULL；不要为了“完整”制造伪机构。
  // 明确的 Organization 由 source seed / 人工核验 / 确定性发现链写入。
  // Keep all local social foreign keys intact. The shared identity stays server-side.
  db.transaction(() => {
    if (!db.pragma("table_info(people)").some(c => c.name === "is_family")) {
      db.exec("ALTER TABLE people ADD COLUMN is_family INTEGER NOT NULL DEFAULT 0 CHECK(is_family IN (0,1))");
    }
    if (!db.pragma("table_info(people)").some(c => c.name === "account_key")) {
      db.exec("ALTER TABLE people ADD COLUMN account_key TEXT; ALTER TABLE people ADD COLUMN login_name TEXT COLLATE NOCASE");
      db.exec("UPDATE people SET account_key=lower(hex(randomblob(16))),login_name=username WHERE is_guest=0");
    }
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS people_account_key ON people(account_key);
      CREATE UNIQUE INDEX IF NOT EXISTS people_login_name ON people(login_name);
      CREATE TRIGGER IF NOT EXISTS people_identity_insert AFTER INSERT ON people
        WHEN NEW.is_guest=0 AND NEW.account_key IS NULL BEGIN
        UPDATE people SET login_name=NEW.username,account_key=lower(hex(randomblob(16))) WHERE id=NEW.id; END;
      CREATE TRIGGER IF NOT EXISTS people_identity_promote AFTER UPDATE OF is_guest ON people
        WHEN OLD.is_guest=1 AND NEW.is_guest=0 AND NEW.account_key IS NULL BEGIN
        UPDATE people SET login_name=NEW.username,account_key=lower(hex(randomblob(16))) WHERE id=NEW.id; END;
      CREATE TABLE IF NOT EXISTS community_session_stamps (
        token_hash TEXT PRIMARY KEY REFERENCES sessions(token_hash) ON DELETE CASCADE,stamp TEXT NOT NULL);
    `);
  }).immediate();
  return db;
}
