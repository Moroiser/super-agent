import multer from "multer";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink, rename } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { id, reject, text } from "./core.js";
import { now } from "./database.js";
import { mediaPolicy } from "./config.js";
import { looksLikeMp4, validateVideoProbe } from "./video-media.js";

const execFileAsync = promisify(execFile);

export function communityRoutes(router, c, auth, mediaRoot, siteFeedEnabled = false) {
  const { get, all, run, atomic } = c;
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: mediaPolicy.imageFileBytes,
      files: mediaPolicy.imageCount,
      fields: 4,
      fieldSize: 24 * 1024,
    },
    fileFilter(req, file, done) {
      if (["image/jpeg", "image/png", "image/webp"].includes(file.mimetype))
        return done(null, true);
      const error = new Error("只支持 JPEG、PNG 和 WebP 图片");
      error.code = "LIMIT_UNEXPECTED_FILE";
      done(error);
    },
  }).array("media", mediaPolicy.imageCount);
  router.put("/me/avatar", auth, upload, async (req,res) => {
    const file = req.files?.[0];
    if (req.files?.length !== 1 || !file) reject("请选择一张头像图片");
    const image = await sharp(file.buffer,{limitInputPixels:mediaPolicy.imageMaxPixels})
      .rotate().resize(256,256,{fit:"cover"}).webp({quality:85}).toBuffer();
    const filename = "avatar-"+randomUUID()+".webp";
    await mkdir(mediaRoot,{recursive:true});
    await writeFile(join(mediaRoot,filename),image,{flag:"wx"});
    const url = "/media/"+filename;
    const previous = get("SELECT avatar FROM people WHERE id=?",req.user.id)?.avatar;
    try {
      run("UPDATE people SET avatar=? WHERE id=?",url,req.user.id);
    } catch (error) {
      await unlink(join(mediaRoot,filename)).catch(()=>{});
      throw error;
    }
    if (/^\/media\/avatar-[a-f0-9-]{36}\.webp$/.test(previous || ""))
      await unlink(join(mediaRoot,previous.slice("/media/".length))).catch(()=>{});
    res.json({success:true,avatar:url});
  });
  const postFields = (body) => {
    const content = text(body.content, 5000),
      title = text(body.title || "", 80, false);
    const tags = [
      ...new Set(
        text(body.tags || "", 300, false)
          .split(/[\s,，#]+/u)
          .filter(Boolean),
      ),
    ].slice(0, 10);
    return { content, title, tags };
  };
  const videoUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: mediaPolicy.videoFileBytes,
      files: 1,
      fields: 4,
      fieldSize: 24 * 1024,
    },
    fileFilter(_req, file, done) {
      if (file.mimetype === "video/mp4" && /\.mp4$/i.test(file.originalname))
        return done(null, true);
      const error = new Error("只支持 MP4 视频");
      error.code = "LIMIT_UNEXPECTED_FILE";
      done(error);
    },
  }).single("media");
  const visible = (entry, viewer) =>
    entry &&
    entry.visible &&
    !get("SELECT disabled FROM people WHERE id=?", entry.author)?.disabled &&
    !c.blocked(viewer, entry.author);
  function entry(entryId, viewer) {
    const e = get("SELECT * FROM entries WHERE id=?", id(entryId));
    if (!visible(e, viewer)) reject("内容不存在或不可访问", 404);
    return e;
  }
  function serialize(p, viewer) {
    const u = get("SELECT username,avatar FROM people WHERE id=?", p.author);
    const images = JSON.parse(p.images || "[]");
    const thumbnails = JSON.parse(p.thumbnails || "[]");
    return {
      id: p.id,
      user_id: p.author,
      title: p.title,
      content: p.content,
      tags: JSON.parse(p.tags),
      image: p.image,
      images: images.length ? images : p.image ? [p.image] : [],
      thumbnails,
      video: p.video,
      media_width: p.width,
      media_height: p.height,
      created_at: p.created_at,
      ...u,
      likes: get(
        "SELECT COUNT(*) n FROM reactions WHERE entry_id=? AND kind='like'",
        p.id,
      ).n,
      comments_count: get(
        "SELECT COUNT(*) n FROM replies WHERE entry_id=? AND visible=1",
        p.id,
      ).n,
      isLiked: !!get(
        "SELECT 1 FROM reactions WHERE user_id=? AND entry_id=? AND kind='like'",
        viewer,
        p.id,
      ),
      isSaved: !!get(
        "SELECT 1 FROM reactions WHERE user_id=? AND entry_id=? AND kind='save'",
        viewer,
        p.id,
      ),
    };
  }
  router.get("/feed", (req, res) => {
    const viewer = req.user?.id || 0,
      q = String(req.query.q || "").slice(0, 120),
      sort = req.query.sort || "latest";
    if (!["latest", "hot", "following"].includes(sort)) reject("未知排序");
    if (sort === "following" && !viewer) reject("请登录查看关注动态", 401);
    const limit = Math.floor(
      Math.min(40, Math.max(1, Number(req.query.limit) || 18)),
    );
    const offset = req.query.cursor ? id(req.query.cursor) : 0;
    if (offset > 100000) reject("分页超出范围");
    const clauses = [
      "e.visible=1",
      "u.disabled=0",
      "NOT EXISTS(SELECT 1 FROM connections b WHERE b.kind='block' AND ((b.source=? AND b.target=e.author) OR (b.source=e.author AND b.target=?)))",
    ];
    const args = [viewer, viewer];
    if (q) {
      clauses.push(
        "(e.title LIKE ? ESCAPE '\\' OR e.content LIKE ? ESCAPE '\\' OR e.tags LIKE ? ESCAPE '\\')",
      );
      const pattern = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
      args.push(pattern, pattern, pattern);
    }
    if (req.query.user_id) {
      clauses.push("e.author=?");
      args.push(id(req.query.user_id));
    }
    if (sort === "following") {
      clauses.push(
        "EXISTS(SELECT 1 FROM connections f WHERE f.source=? AND f.target=e.author AND f.kind='follow')",
      );
      args.push(viewer);
    }
    const order =
      sort === "hot"
        ? "(SELECT COUNT(*) FROM reactions r WHERE r.entry_id=e.id AND r.kind='like') DESC,e.id DESC"
        : "e.id DESC";
    const rows = all(
      `SELECT e.* FROM entries e JOIN people u ON u.id=e.author WHERE ${clauses.join(" AND ")} ORDER BY ${order} LIMIT ? OFFSET ?`,
      ...args,
      Math.floor(limit) + 1,
      offset,
    );
    res.json({
      success: true,
      data: rows.slice(0, limit).map((p) => serialize(p, viewer)),
      meta: {
        ...(siteFeedEnabled ? { site_feed_enabled: true } : {}),
        page: {
          hasMore: rows.length > limit,
          nextCursor: rows.length > limit ? String(offset + limit) : null,
        },
      },
    });
  });
  router.get("/posts/:id", (req, res) =>
    res.json({
      success: true,
      data: serialize(
        entry(req.params.id, req.user?.id || 0),
        req.user?.id || 0,
      ),
    }),
  );
  router.get("/me/saves", auth, (req, res) =>
    res.json({
      success: true,
      data: all(
        "SELECT e.* FROM entries e JOIN reactions r ON r.entry_id=e.id WHERE r.user_id=? AND r.kind='save' AND e.visible=1 ORDER BY r.created_at DESC LIMIT 200",
        req.user.id,
      )
        .filter((p) => visible(p, req.user.id))
        .map((p) => serialize(p, req.user.id)),
    }),
  );
  router.post("/posts", auth, upload, async (req, res) => {
    const { content, title, tags } = postFields(req.body);
    const files = req.files || [],
      written = [],
      images = [],
      thumbnails = [];
    let width = null,
      height = null;
    if (files.reduce((n, f) => n + f.size, 0) > mediaPolicy.imageTotalBytes)
      reject("配图合计不能超过 20 MB");
    async function clean() {
      await Promise.all(
        written.map((name) => unlink(join(mediaRoot, name)).catch(() => {})),
      );
    }
    try {
      for (const file of files) {
        const source = { limitInputPixels: mediaPolicy.imageMaxPixels };
        const data = await sharp(file.buffer, source)
          .rotate()
          .resize({
            width: mediaPolicy.imageMaxEdge,
            height: mediaPolicy.imageMaxEdge,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: mediaPolicy.imageQuality })
          .toBuffer({ resolveWithObject: true });
        const thumbnail = await sharp(file.buffer, source)
          .rotate()
          .resize({
            width: mediaPolicy.thumbnailMaxEdge,
            height: mediaPolicy.thumbnailMaxEdge,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: mediaPolicy.thumbnailQuality })
          .toBuffer();
        const stem = randomUUID();
        const filename = `${stem}.webp`;
        const thumbnailName = `${stem}.thumb.webp`;
        await mkdir(mediaRoot, { recursive: true, mode: 0o750 });
        written.push(filename, thumbnailName);
        await writeFile(join(mediaRoot, filename), data.data, {
          flag: "wx",
          mode: 0o640,
        });
        await writeFile(join(mediaRoot, thumbnailName), thumbnail, {
          flag: "wx",
          mode: 0o640,
        });
        images.push("/media/" + filename);
        thumbnails.push("/media/" + thumbnailName);
        if (images.length === 1) {
          width = data.info.width;
          height = data.info.height;
        }
      }
    } catch {
      await clean();
      reject(
        "配图无法读取。最多 6 张 JPEG、PNG、WebP，单张不超过 8 MB，合计 20 MB。",
      );
    }
    try {
      const result = run(
        "INSERT INTO entries(author,title,content,tags,image,images,thumbnails,width,height,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        req.user.id,
        title,
        content,
        JSON.stringify(tags),
        images[0] || null,
        JSON.stringify(images),
        JSON.stringify(thumbnails),
        width,
        height,
        now(),
      );
      res
        .status(201)
        .json({ success: true, id: Number(result.lastInsertRowid) });
    } catch (e) {
      await clean();
      throw e;
    }
  });
  router.post("/posts/video", auth, videoUpload, async (req, res) => {
    if (!req.file) reject("请选择一个 MP4 视频", 400);
    if (!looksLikeMp4(req.file.buffer))
      reject("文件不是有效的 MP4 视频", 400);
    const { content, title, tags } = postFields(req.body);
    await mkdir(mediaRoot, { recursive: true, mode: 0o750 });
    const stem = randomUUID();
    const filename = stem + ".mp4";
    const pending = join(mediaRoot, stem + ".pending");
    const destination = join(mediaRoot, filename);
    const posterFilename = stem + ".jpg";
    const posterDestination = join(mediaRoot, posterFilename);
    let saved = false;
    try {
      await writeFile(pending, req.file.buffer, { flag: "wx", mode: 0o640 });
      let metadata;
      try {
        const { stdout } = await execFileAsync("ffprobe", [
          "-v", "error",
          "-show_streams",
          "-show_format",
          "-of", "json",
          pending,
        ], { timeout: 12000, maxBuffer: 262144 });
        metadata = validateVideoProbe(JSON.parse(stdout), mediaPolicy);
      } catch {
        reject("视频无法通过验证。请使用不超过 180 秒的 H.264 8 位 4:2:0 MP4（音频 AAC 或无音频）", 400);
      }
      await rename(pending, destination);
      // Native ffmpeg already ships with the validated ffprobe upload path.
      // Failure to decode a still must not prevent a playable video post.
      let posterCreated = false;
      try {
        await execFileAsync("ffmpeg", [
          "-nostdin", "-hide_banner", "-loglevel", "error",
          "-i", destination, "-map", "0:v:0", "-frames:v", "1",
          "-vf", "scale=640:640:force_original_aspect_ratio=decrease",
          "-q:v", "4", "-y", posterDestination,
        ], { timeout: 15000, maxBuffer: 65536 });
        posterCreated = true;
      } catch {
        await unlink(posterDestination).catch(() => {});
      }
      const result = run(
        "INSERT INTO entries(author,title,content,tags,images,thumbnails,video,width,height,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        req.user.id,
        title,
        content,
        JSON.stringify(tags),
        "[]",
        JSON.stringify(posterCreated ? ["/media/" + posterFilename] : []),
        "/media/" + filename,
        metadata.width,
        metadata.height,
        now(),
      );
      saved = true;
      res.status(201).json({ success: true, id: Number(result.lastInsertRowid) });
    } finally {
      await unlink(pending).catch(() => {});
      if (!saved) {
        await unlink(destination).catch(() => {});
        await unlink(posterDestination).catch(() => {});
      }
    }
  });
  router.get("/posts/:id/comments", (req, res) => {
    const entryId = id(req.params.id);
    const viewerId = req.user?.id || 0;
    entry(entryId, viewerId);
    const rows = all(
      `SELECT r.id, r.entry_id, r.author AS user_id, r.content, r.created_at,
              r.parent_id, r.reply_to_user_id, r.reply_to_comment_id,
              p.username, p.avatar,
              rp.username AS reply_to_username,
              (SELECT COUNT(*) FROM reply_reactions rr WHERE rr.reply_id = r.id AND rr.kind = 'like') AS likes,
              EXISTS(SELECT 1 FROM reply_reactions rr WHERE rr.reply_id = r.id AND rr.kind = 'like' AND rr.user_id = ?) AS is_liked
         FROM replies r
         JOIN people p ON p.id = r.author
         LEFT JOIN people rp ON rp.id = r.reply_to_user_id
        WHERE r.entry_id = ? AND r.visible = 1
        ORDER BY r.id
        LIMIT 500`,
      viewerId,
      entryId,
    )
      .filter((r) => !c.blocked(viewerId, r.user_id))
      .map((r) => ({ ...r, likes: Number(r.likes || 0), is_liked: Boolean(r.is_liked) }));
    res.json({ success: true, data: rows });
  });
  router.post("/posts/:id/comments", auth, (req, res) => {
    const entryId = id(req.params.id);
    entry(entryId, req.user.id);
    let rootId = null;
    let replyToUserId = null;
    let replyToCommentId = null;
    let replyToUsername = null;
    const rawTarget = req.body?.reply_to_comment_id ?? req.body?.parent_id;
    if (rawTarget !== undefined && rawTarget !== null && rawTarget !== "") {
      const targetId = id(rawTarget);
      const target = get(
        `SELECT r.id, r.author, r.parent_id, p.username
           FROM replies r JOIN people p ON p.id = r.author
          WHERE r.id = ? AND r.entry_id = ? AND r.visible = 1`,
        targetId,
        entryId,
      );
      if (!target) reject("要回复的评论不存在", 404);
      // Enforce strict 2-level Xiaohongshu threading: replying to a main floor OR any sub-floor attaches under the main floor root.
      rootId = target.parent_id ? Number(target.parent_id) : Number(target.id);
      replyToUserId = Number(target.author);
      replyToCommentId = Number(target.id);
      replyToUsername = target.username;
    }
    const result = run(
      "INSERT INTO replies(entry_id,author,content,created_at,parent_id,reply_to_user_id,reply_to_comment_id) VALUES(?,?,?,?,?,?,?)",
      entryId,
      req.user.id,
      text(req.body.content, 1000),
      now(),
      rootId,
      replyToUserId,
      replyToCommentId,
    );
    res.status(201).json({
      success: true,
      id: Number(result.lastInsertRowid),
      parent_id: rootId,
      reply_to_user_id: replyToUserId,
      reply_to_comment_id: replyToCommentId,
      reply_to_username: replyToUsername,
    });
  });
  for (const method of ["post", "delete"])
    router[method]("/posts/:id/comments/:commentId/like", auth, (req, res) => {
      const entryId = id(req.params.id);
      const commentId = id(req.params.commentId);
      entry(entryId, req.user.id);
      const reply = get(
        "SELECT id FROM replies WHERE id = ? AND entry_id = ? AND visible = 1",
        commentId,
        entryId,
      );
      if (!reply) reject("评论不存在", 404);
      if (method === "post") {
        run(
          "INSERT OR IGNORE INTO reply_reactions(user_id,reply_id,kind,created_at) VALUES(?,?,?,?)",
          req.user.id,
          commentId,
          "like",
          now(),
        );
      } else {
        run(
          "DELETE FROM reply_reactions WHERE user_id=? AND reply_id=? AND kind='like'",
          req.user.id,
          commentId,
        );
      }
      const likes = Number(
        get(
          "SELECT COUNT(*) AS n FROM reply_reactions WHERE reply_id=? AND kind='like'",
          commentId,
        )?.n || 0,
      );
      res.json({ success: true, likes, is_liked: method === "post" });
    });
  for (const kind of ["like", "save"])
    for (const method of ["post", "delete"])
      router[method]("/posts/:id/" + kind, auth, (req, res) => {
        entry(req.params.id, req.user.id);
        const params = [req.user.id, id(req.params.id), kind];
        if (method === "post")
          run(
            "INSERT OR IGNORE INTO reactions VALUES(?,?,?,?)",
            ...params,
            now(),
          );
        else
          run(
            "DELETE FROM reactions WHERE user_id=? AND entry_id=? AND kind=?",
            ...params,
          );
        res.json({ success: true });
      });
  router.delete("/posts/:id", auth, (req, res) => {
    const p = get("SELECT * FROM entries WHERE id=?", id(req.params.id));
    if (!p || p.author !== req.user.id) reject("仅作者可删除自己的帖子", 403);
    atomic(() => {
      run("UPDATE entries SET visible=0 WHERE id=?", p.id);
      c.audit(req.user.id, "entry.remove", p.id);
    });
    res.json({ success: true });
  });
  return { entry, serialize };
}
