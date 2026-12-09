import { id, pair, reject } from "./core.js";
import { now } from "./database.js";

export function economyRoutes(router, c, auth, guestAuth = auth) {
  const { get, all, run, atomic, once, transfer } = c;
  const accessible = (letter, uid) => {
    if (!letter) return false;
    const receipt = get(
      "SELECT * FROM letter_receipts WHERE letter_id=? AND user_id=?",
      letter.id,
      uid,
    );
    if (receipt?.deleted_at) return false;
    return (
      letter.recipient === uid ||
      (letter.recipient === null &&
        (letter.created_at >=
          get("SELECT created_at FROM people WHERE id=?", uid).created_at ||
          Boolean(receipt)))
    );
  };
  const balance = (uid) =>
    get("SELECT balance FROM wallets WHERE user_id=?", uid)?.balance ?? 0;
  router.get("/wallet", auth, (req, res) =>
    res.json({
      success: true,
      data: {
        balance: balance(req.user.id),
        transactions: all(
          "SELECT id,amount,balance_after,kind transaction_type,counterparty,created_at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 200",
          req.user.id,
        ),
      },
    }),
  );
  router.get("/store", auth, (req, res) =>
    res.json({
      success: true,
      data: {
        balance: balance(req.user.id),
        products: {
          rose: {
            name: "玫瑰",
            coin_cost: 5,
            affection_value: 5,
            kind: "gift",
            category: "gifts",
          },
        },
      },
    }),
  );
  router.post("/users/:id/gift", auth, (req, res) => {
    const recipient = c.person(req.params.id).id;
    if (recipient === req.user.id || !c.friends(req.user.id, recipient))
      reject("仅可向互相关注的好友赠送", 403);
    if (req.body.product !== "rose" || req.body.confirmed_cost !== 5)
      reject("请确认本次赠送使用 5 狗狗币", 409);
    const result = once(req, (key) => {
      const remaining = transfer(
        req.user.id,
        -5,
        "gift",
        "gift:" + req.user.id + ":" + key,
        recipient,
      );
      const result = run(
        "INSERT INTO gifts(sender,recipient,product,cost,affection,created_at) VALUES(?,?,'rose',5,5,?)",
        req.user.id,
        recipient,
        now(),
      );
      run(
        "INSERT INTO affection VALUES(?,?,5) ON CONFLICT(low_id,high_id) DO UPDATE SET score=score+5",
        ...pair(req.user.id, recipient),
      );
      return {
        success: true,
        id: Number(result.lastInsertRowid),
        balance: remaining,
      };
    });
    res.json(result);
  });
  router.get("/mail", auth, (req, res) => {
    const messages = all(
      `SELECT l.id,l.sender_name sender_name_snapshot,l.subject,l.body,f.url source_url,l.reward reward_amount,l.delivery reward_delivery,l.created_at,r.read_at,r.claimed_at
      FROM letters l LEFT JOIN site_feed_letter_links f ON f.letter_id=l.id
      LEFT JOIN letter_receipts r ON r.letter_id=l.id AND r.user_id=?
      WHERE (l.recipient=? OR (l.recipient IS NULL AND (l.created_at>=? OR r.user_id IS NOT NULL))) AND r.deleted_at IS NULL
      ORDER BY l.id DESC LIMIT 200`,
      req.user.id,
      req.user.id,
      req.user.created_at,
    );
    res.json({
      success: true,
      data: {
        messages,
        pending_rewards: messages.reduce(
          (sum, m) =>
            sum +
            (!m.claimed_at && m.reward_delivery === "claim"
              ? m.reward_amount
              : 0),
          0,
        ),
      },
    });
  });
  router.post("/mail/:id/read", auth, (req, res) => {
    const letter = get("SELECT * FROM letters WHERE id=?", id(req.params.id));
    if (!accessible(letter, req.user.id)) reject("邮件不存在", 404);
    run(
      "INSERT INTO letter_receipts(letter_id,user_id,read_at) VALUES(?,?,?) ON CONFLICT(letter_id,user_id) DO UPDATE SET read_at=excluded.read_at",
      letter.id,
      req.user.id,
      now(),
    );
    res.json({ success: true });
  });
  router.post("/mail/read-all", auth, (req, res) => {
    atomic(() => {
      for (const l of all(
        `SELECT l.id FROM letters l LEFT JOIN letter_receipts r ON r.letter_id=l.id AND r.user_id=? WHERE (l.recipient=? OR (l.recipient IS NULL AND (l.created_at>=? OR r.user_id IS NOT NULL))) AND r.deleted_at IS NULL`,
        req.user.id,
        req.user.id,
        req.user.created_at,
      ))
        run(
          "INSERT INTO letter_receipts(letter_id,user_id,read_at) VALUES(?,?,?) ON CONFLICT(letter_id,user_id) DO UPDATE SET read_at=excluded.read_at",
          l.id,
          req.user.id,
          now(),
        );
    });
    res.json({ success: true });
  });
  router.post("/mail/claim-all", auth, (req, res) => {
    const result = once(req, (key) => {
      let total = 0;
      const letters = all(
        `SELECT l.* FROM letters l LEFT JOIN letter_receipts r ON r.letter_id=l.id AND r.user_id=? WHERE (l.recipient=? OR(l.recipient IS NULL AND (l.created_at>=? OR r.user_id IS NOT NULL))) AND l.delivery='claim' AND l.reward>0 AND r.claimed_at IS NULL AND r.deleted_at IS NULL`,
        req.user.id,
        req.user.id,
        req.user.created_at,
      );
      for (const l of letters) {
        transfer(
          req.user.id,
          l.reward,
          "mail_reward",
          "letter:" + l.id + ":" + req.user.id,
        );
        run(
          "INSERT INTO letter_receipts(letter_id,user_id,read_at,claimed_at) VALUES(?,?,?,?) ON CONFLICT(letter_id,user_id) DO UPDATE SET read_at=excluded.read_at,claimed_at=excluded.claimed_at",
          l.id,
          req.user.id,
          now(),
          now(),
        );
        total += l.reward;
      }
      return { success: true, amount: total, balance: balance(req.user.id) };
    });
    res.json(result);
  });
  router.get("/me/work", guestAuth, (req, res) =>
    res.json({
      success: true,
      data: all(
        "SELECT service,name,data,updated_at FROM saved_work WHERE user_id=? ORDER BY updated_at DESC",
        req.user.id,
      ),
    }),
  );
  router.put("/me/work/:name", guestAuth, (req, res) => {
    const name = String(req.params.name);
    if (
      !/^[a-zA-Z0-9_-]{1,60}$/.test(name) ||
      typeof req.body.content !== "string" ||
      Buffer.byteLength(req.body.content) > 512000
    )
      reject("草稿名称无效或内容大于 500 KB");
    run(
      "INSERT INTO saved_work VALUES(?,'transport',?,?,?) ON CONFLICT(user_id,service,name) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at",
      req.user.id,
      name,
      JSON.stringify({ content: req.body.content }),
      now(),
    );
    res.json({ success: true });
  });
}
