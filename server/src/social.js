import { id, pair, publicUser, reject, text } from "./core.js";
import { now } from "./database.js";

export function socialRoutes(router, c, auth, presence) {
  const { get, all, run, atomic, person, blocked, friends } = c;
  const online = (p) =>
    p.presence !== "hidden" && (presence.get(p.id) || 0) > Date.now() - 130000;
  const peopleList = (viewer, kind) =>
    all(
      "SELECT id,username,avatar,presence,created_at FROM people WHERE id<>? AND disabled=0 ORDER BY username LIMIT 1000",
      viewer,
    )
      .filter((p) => {
        if (blocked(viewer, p.id)) return false;
        const following = !!get(
            "SELECT 1 FROM connections WHERE source=? AND target=? AND kind='follow'",
            viewer,
            p.id,
          ),
          followed = !!get(
            "SELECT 1 FROM connections WHERE source=? AND target=? AND kind='follow'",
            p.id,
            viewer,
          );
        return kind === "friends"
          ? following && followed
          : kind === "following"
            ? following
            : followed;
      })
      .map((p) => ({ ...p, is_online: friends(viewer, p.id) && online(p) }));
  function membership(roomId, userId) {
    if (
      !get(
        "SELECT 1 FROM members WHERE room_id=? AND user_id=?",
        id(roomId),
        userId,
      )
    )
      reject("无权访问此会话", 404);
    return get("SELECT * FROM rooms WHERE id=?", id(roomId));
  }
  router.get("/members/search", (req,res) => {
    const q = text(req.query.q,24);
    const matches = all("SELECT id,username,avatar FROM people WHERE disabled=0 AND is_guest=0 AND instr(lower(username),lower(?))>0 ORDER BY username LIMIT 50",q);
    res.json({success:true,data:matches.filter(p=>!req.user || !blocked(req.user.id,p.id)).slice(0,20)});
  });
  router.get("/users/:id", (req, res) => {
    const p = person(req.params.id),
      viewer = req.user?.id || 0;
    if (p.is_guest) reject("游客没有公开个人主页", 404);
    if (blocked(viewer, p.id)) reject("用户不可访问", 404);
    const ids = pair(viewer, p.id);
    res.json({
      success: true,
      data: {
        ...publicUser(p),
        is_following: !!get(
          "SELECT 1 FROM connections WHERE source=? AND target=? AND kind='follow'",
          viewer,
          p.id,
        ),
        is_friend: friends(viewer, p.id),
        is_online: friends(viewer, p.id) && online(p),
        affection: viewer
          ? get(
              "SELECT score FROM affection WHERE low_id=? AND high_id=?",
              ...ids,
            )?.score || 0
          : 0,
      },
    });
  });
  for (const kind of ["friends", "following", "followers"])
    router.get("/social/" + kind, auth, (req, res) =>
      res.json({ success: true, data: peopleList(req.user.id, kind) }),
    );
  router.get("/presence/friends", auth, (req, res) => {
    const users = peopleList(req.user.id, "friends").filter((p) => p.is_online);
    res.json({
      success: true,
      data: {
        online_user_ids: users.map((p) => p.id),
        users: users.map((p) => ({ user_id: p.id, status: p.presence })),
      },
    });
  });
  router.post("/users/:id/follow", auth, (req, res) => {
    const target = person(req.params.id).id;
    if (target === req.user.id || blocked(req.user.id, target))
      reject("不能关注此用户", 403);
    run(
      "INSERT OR IGNORE INTO connections VALUES(?,?,'follow',?)",
      req.user.id,
      target,
      now(),
    );
    res.json({ success: true });
  });
  router.delete("/users/:id/follow", auth, (req, res) => {
    run(
      "DELETE FROM connections WHERE source=? AND target=? AND kind='follow'",
      req.user.id,
      id(req.params.id),
    );
    res.json({ success: true });
  });
  router.post("/users/:id/block", auth, (req, res) => {
    const target = person(req.params.id).id;
    if (target === req.user.id) reject("不能屏蔽自己");
    atomic(() => {
      run(
        "INSERT OR IGNORE INTO connections VALUES(?,?,'block',?)",
        req.user.id,
        target,
        now(),
      );
      run(
        "DELETE FROM connections WHERE kind='follow' AND ((source=? AND target=?) OR(source=? AND target=?))",
        req.user.id,
        target,
        target,
        req.user.id,
      );
    });
    res.json({ success: true });
  });
  router.delete("/users/:id/block", auth, (req, res) => {
    run(
      "DELETE FROM connections WHERE source=? AND target=? AND kind='block'",
      req.user.id,
      id(req.params.id),
    );
    res.json({ success: true });
  });
  router.get("/me/blocks", auth, (req, res) =>
    res.json({
      success: true,
      data: all(
        "SELECT p.id,p.username,p.avatar FROM connections b JOIN people p ON p.id=b.target WHERE b.source=? AND b.kind='block'",
        req.user.id,
      ),
    }),
  );
  router.post("/conversations/direct/:id", auth, (req, res) => {
    const target = person(req.params.id).id;
    if (target === req.user.id || !friends(req.user.id, target))
      reject("互相关注成为好友后可以私信", 403);
    const roomId = atomic(() => {
      const key = pair(req.user.id, target).join(":");
      const prior = get("SELECT id FROM rooms WHERE pair_key=?", key);
      if (prior) return prior.id;
      const result = run(
        "INSERT INTO rooms(kind,pair_key,owner,created_at) VALUES('direct',?,?,?)",
        key,
        req.user.id,
        now(),
      );
      const roomId = Number(result.lastInsertRowid);
      for (const uid of [req.user.id, target])
        run(
          "INSERT INTO members(room_id,user_id,joined_at) VALUES(?,?,?)",
          roomId,
          uid,
          now(),
        );
      return roomId;
    });
    res.json({ success: true, conversation_id: roomId });
  });
  router.post("/conversations/groups", auth, (req, res) => {
    if (!Array.isArray(req.body.member_ids)) reject("请选择群成员");
    const ids = [...new Set(req.body.member_ids.map(id))].filter(
      (uid) => uid !== req.user.id,
    );
    if (
      ids.length < 1 ||
      ids.length > 29 ||
      ids.some((uid) => !friends(req.user.id, uid))
    )
      reject("可邀请 1–29 位互相关注的好友");
    const roomId = atomic(() => {
      const result = run(
        "INSERT INTO rooms(kind,name,owner,created_at) VALUES('group',?,?,?)",
        text(req.body.name, 50),
        req.user.id,
        now(),
      );
      const roomId = Number(result.lastInsertRowid);
      for (const uid of [req.user.id, ...ids])
        run(
          "INSERT INTO members(room_id,user_id,joined_at) VALUES(?,?,?)",
          roomId,
          uid,
          now(),
        );
      return roomId;
    });
    res.status(201).json({ success: true, conversation_id: roomId });
  });
  router.get("/conversations", auth, (req, res) => {
    const rooms = all(
      "SELECT r.*,m.read_at FROM rooms r JOIN members m ON m.room_id=r.id WHERE m.user_id=? ORDER BY COALESCE((SELECT MAX(id) FROM chat WHERE room_id=r.id),r.id) DESC LIMIT 200",
      req.user.id,
    );
    res.json({
      success: true,
      data: rooms
        .map((room) => {
          const other =
            room.kind === "direct"
              ? get(
                  "SELECT p.* FROM people p JOIN members m ON m.user_id=p.id WHERE m.room_id=? AND p.id<>?",
                  room.id,
                  req.user.id,
                )
              : null;
          if (other && blocked(req.user.id, other.id)) return null;
          return {
            id: room.id,
            type: room.kind,
            display_name: room.name || other?.username || "会话",
            avatar: other?.avatar,
            last_message:
              get(
                `SELECT x.content FROM chat x WHERE x.room_id=? AND NOT EXISTS(SELECT 1 FROM connections b WHERE b.kind='block' AND ((b.source=? AND b.target=x.sender) OR (b.source=x.sender AND b.target=?))) ORDER BY x.id DESC LIMIT 1`,
                room.id, req.user.id, req.user.id,
              )?.content || "",
            unread_count: get(
              `SELECT COUNT(*) n FROM chat x WHERE x.room_id=? AND x.sender<>? AND x.created_at>? AND NOT EXISTS(SELECT 1 FROM connections b WHERE b.kind='block' AND ((b.source=? AND b.target=x.sender) OR (b.source=x.sender AND b.target=?)))`,
              room.id, req.user.id, room.read_at || "", req.user.id, req.user.id,
            ).n,
          };
        })
        .filter(Boolean),
    });
  });
  router.get("/conversations/:id/messages", auth, (req, res) => {
    membership(req.params.id, req.user.id);
    const before = req.query.before
      ? id(req.query.before)
      : Number.MAX_SAFE_INTEGER;
    const rows = all(
      "SELECT c.id,c.sender AS sender_id,c.content,c.created_at,p.username,p.avatar FROM chat c JOIN people p ON p.id=c.sender WHERE c.room_id=? AND c.id<? ORDER BY c.id DESC LIMIT 100",
      id(req.params.id),
      before,
    )
      .filter((m) => !blocked(req.user.id, m.sender_id))
      .reverse();
    res.json({ success: true, data: rows });
  });
  router.post("/conversations/:id/read", auth, (req, res) => {
    membership(req.params.id, req.user.id);
    run(
      "UPDATE members SET read_at=? WHERE room_id=? AND user_id=?",
      now(),
      id(req.params.id),
      req.user.id,
    );
    res.json({ success: true });
  });
  router.post("/conversations/:id/messages", auth, (req, res) => {
    const room = membership(req.params.id, req.user.id);
    if (room.kind === "direct") {
      const other = get(
        "SELECT user_id FROM members WHERE room_id=? AND user_id<>?",
        room.id,
        req.user.id,
      );
      if (!other || !friends(req.user.id, other.user_id))
        reject("当前无法向此会话发送消息", 403);
    }
    const result = run(
      "INSERT INTO chat(room_id,sender,content,created_at) VALUES(?,?,?,?)",
      room.id,
      req.user.id,
      text(req.body.content, 2000),
      now(),
    );
    res.status(201).json({ success: true, id: Number(result.lastInsertRowid) });
  });
  router.get("/relationships", auth, (req, res) => {
    const viewer = req.user.id;
    const accepted = all(
      "SELECT b.*,p.id user_id,p.username,p.avatar FROM bonds b JOIN people p ON p.id=CASE WHEN b.low_id=? THEN b.high_id ELSE b.low_id END WHERE b.low_id=? OR b.high_id=?",
      viewer,
      viewer,
      viewer,
    ).map((b) => ({ ...b, relationship_type: b.kind }));
    const requests = all(
      "SELECT r.id,r.sender requester_user_id,r.recipient recipient_user_id,r.kind relationship_type,r.created_at,s.username requester_username,p.username recipient_username FROM bond_requests r JOIN people s ON s.id=r.sender JOIN people p ON p.id=r.recipient WHERE r.status='pending' AND (r.sender=? OR r.recipient=?)",
      viewer,
      viewer,
    );
    res.json({ success: true, data: { accepted, requests } });
  });
  function eligible(a, b, kind) {
    if (a === b || !friends(a, b)) reject("需要双方互相关注", 409);
    if (!["brother", "lover"].includes(kind)) reject("关系类型无效");
    const ids = pair(a, b);
    if (
      (get("SELECT score FROM affection WHERE low_id=? AND high_id=?", ...ids)
        ?.score || 0) < 100
    )
      reject("亲密值达到 100 后可以申请", 409);
    if (get("SELECT id FROM bonds WHERE low_id=? AND high_id=?", ...ids))
      reject("双方已经建立关系", 409);
    if (
      kind === "lover" &&
      get(
        "SELECT id FROM bonds WHERE kind='lover' AND (low_id IN (?,?) OR high_id IN (?,?))",
        a,
        b,
        a,
        b,
      )
    )
      reject("双方均无恋人关系时可以申请", 409);
  }
  router.post("/relationships/:id/request", auth, (req, res) => {
    const target = person(req.params.id).id,
      kind = req.body.relationship_type;
    atomic(() => {
      eligible(req.user.id, target, kind);
      if (
        get(
          "SELECT id FROM bond_requests WHERE status='pending' AND ((sender=? AND recipient=?) OR(sender=? AND recipient=?))",
          req.user.id,
          target,
          target,
          req.user.id,
        )
      )
        reject("已有待处理的申请", 409);
      run(
        "INSERT INTO bond_requests(sender,recipient,kind,created_at) VALUES(?,?,?,?)",
        req.user.id,
        target,
        kind,
        now(),
      );
    });
    res.status(201).json({ success: true });
  });
  router.post("/relationships/requests/:id/respond", auth, (req, res) => {
    if (typeof req.body.accept !== "boolean") reject("请选择接受或拒绝");
    atomic(() => {
      const request = get(
        "SELECT * FROM bond_requests WHERE id=?",
        id(req.params.id),
      );
      if (!request || request.recipient !== req.user.id)
        reject("无权处理此申请", 403);
      if (request.status !== "pending") reject("申请已经处理", 409);
      if (req.body.accept) {
        eligible(request.sender, request.recipient, request.kind);
        run(
          "INSERT INTO bonds(low_id,high_id,kind,created_at) VALUES(?,?,?,?)",
          ...pair(request.sender, request.recipient),
          request.kind,
          now(),
        );
      }
      run(
        "UPDATE bond_requests SET status=?,responded_at=? WHERE id=?",
        req.body.accept ? "accepted" : "rejected",
        now(),
        request.id,
      );
    });
    res.json({ success: true });
  });
  router.delete("/relationships/:id", auth, (req, res) => {
    const bond = get("SELECT * FROM bonds WHERE id=?", id(req.params.id));
    if (!bond || ![bond.low_id, bond.high_id].includes(req.user.id))
      reject("无权解除此关系", 403);
    atomic(() => {
      run("DELETE FROM bonds WHERE id=?", bond.id);
      c.audit(req.user.id, "bond.end", bond.id);
    });
    res.json({ success: true });
  });
}
