import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Columns3, GalleryHorizontalEnd, Image as ImageIcon, LayoutGrid, Send, Sparkles, Video as VideoIcon } from "lucide-react";
import Masonry from "../components/Masonry";
import { api, route } from "../lib/api";
import { useApp } from "../lib/state";
import { Button, Empty, Modal, PageNav, PageShell, Status } from "../components/ui";
import { site } from "../config/site";
import SiteFeed from "./SiteFeed";
import { PostCard } from "./Post";

export { PostCard, PostDetail } from "./Post";

const sorts = [
  ["latest", "最新"],
  ["hot", "热门"],
  ["following", "关注"],
];

function FeedSkeleton() {
  return (
    <div className="feed-skeleton" aria-hidden="true">
      {Array.from({ length: 10 }, (_, index) => (
        <div className="skeleton-card" key={index}>
          <span style={{ aspectRatio: index % 3 === 0 ? "4 / 5" : "1 / 1" }} />
          <i />
          <b />
        </div>
      ))}
    </div>
  );
}
export default function Feed({ query = "", requestedSort = "latest" }) {
  const { session } = useApp();
  const sort = sorts.some(([id]) => id === requestedSort) ? requestedSort : "latest";
  const [posts, setPosts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useState(() => {
    try {
      const saved = localStorage.getItem("sa_feed_view");
      return saved === "masonry" || saved === "cinema" || saved === "showcase" ? saved : "showcase";
    } catch {
      return "showcase";
    }
  });
  const cinemaRef = useRef(null);
  const generation = useRef(0);

  const selectViewMode = (mode) => {
    setViewMode(mode);
    try {
      localStorage.setItem("sa_feed_view", mode);
    } catch {}
  };

  const updatePost = (next) =>
    setPosts((current) => current.map((item) => (item.id === next.id ? next : item)));

  useEffect(() => {
    const changed = ({ detail }) =>
      setPosts((current) =>
        detail.deleted
          ? current.filter((post) => post.id !== detail.id)
          : current.map((post) =>
              post.id === detail.id ? { ...post, ...detail.post } : post,
            ),
      );
    window.addEventListener("super-agent-post-changed", changed);
    return () => window.removeEventListener("super-agent-post-changed", changed);
  }, []);

  async function load(more = false) {
    const token = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ sort, limit: "24", q: query });
      if (more && meta?.page?.nextCursor) params.set("cursor", meta.page.nextCursor);
      const response = await api(`/api/feed?${params}`);
      if (token !== generation.current) return;
      setPosts((current) =>
        more
          ? [...current, ...response.data.filter((post) => !current.some((item) => item.id === post.id))]
          : response.data,
      );
      setMeta(response.meta);
    } catch (requestError) {
      if (token === generation.current) setError(requestError.message);
    } finally {
      if (token === generation.current) setLoading(false);
    }
  }

  useEffect(() => {
    setPosts([]);
    load();
    return () => {
      generation.current += 1;
    };
  }, [sort, query, session?.id]);

  return (
    <PageShell
      title="社区动态"
      description="站内公开动态与关注内容。"
      className="feed-page"
      ariaLabel="社区动态"
      showHead={false}
    >
      {query && <PageNav className="feed-page-nav">
        <button className="feed-query" onClick={() => route("/")}>
          #{query}<span>清除</span>
        </button>
      </PageNav>}

      {meta?.site_feed_enabled && sort === "latest" && !query && <SiteFeed />}
      {!loading && posts.length > 0 && (
        <div className="feed-stage-bar" role="toolbar" aria-label="内容展示视图">
          <div className="feed-stage-meta">
            <span className="feed-stage-dot" aria-hidden="true" />
            <span>{query ? `#${query}` : sort === "hot" ? "热门精选" : sort === "following" ? "关注动态" : "社区精选"}</span>
            <small>{posts.length} 条动态</small>
          </div>
          <div className="feed-view-switcher">
            {[
              ["showcase", "焦点画廊", LayoutGrid],
              ["masonry", "瀑布流", Columns3],
              ["cinema", "影院横览", GalleryHorizontalEnd],
            ].map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                className={`feed-view-btn${viewMode === id ? " is-active" : ""}`}
                aria-pressed={viewMode === id}
                onClick={() => selectViewMode(id)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && !posts.length ? (
        <FeedSkeleton />
      ) : viewMode === "cinema" && posts.length > 0 ? (
        <section className="feed-cinema-shell" aria-label="影院横览">
          <button
            type="button"
            className="feed-cinema-arrow is-prev"
            aria-label="向左滑动"
            onClick={() => cinemaRef.current?.scrollBy({ left: -460, behavior: "smooth" })}
          >
            <ChevronLeft size={20} />
          </button>
          <div className="feed-cinema-track" ref={cinemaRef}>
            {posts.map((post, index) => (
              <div className="feed-cinema-slide" key={post.id}>
                <PostCard post={post} priority={index < 4} variant="cinema" onChange={updatePost} />
              </div>
            ))}
          </div>
          <button
            type="button"
            className="feed-cinema-arrow is-next"
            aria-label="向右滑动"
            onClick={() => cinemaRef.current?.scrollBy({ left: 460, behavior: "smooth" })}
          >
            <ChevronRight size={20} />
          </button>
        </section>
      ) : viewMode === "showcase" && !query && posts.length >= 3 ? (
        <>
          <section className="feed-hero-bento" aria-label="焦点舞台">
            <div className="feed-hero-lead">
              <PostCard post={posts[0]} priority variant="hero" onChange={updatePost} />
            </div>
            <div className="feed-hero-side">
              <PostCard post={posts[1]} priority variant="spotlight" onChange={updatePost} />
              <PostCard post={posts[2]} priority variant="spotlight" onChange={updatePost} />
            </div>
          </section>
          {posts.length > 3 && (
            <>
              <div className="feed-stream-divider">
                <Sparkles size={13} aria-hidden="true" />
                <span>探索更多动态</span>
              </div>
              <Masonry>
                {posts.slice(3).map((post, index) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    priority={index < 5}
                    onChange={updatePost}
                  />
                ))}
              </Masonry>
            </>
          )}
        </>
      ) : (
        <Masonry>
          {posts.map((post, index) => (
            <PostCard
              key={post.id}
              post={post}
              priority={index < 8}
              onChange={updatePost}
            />
          ))}
        </Masonry>
      )}

      <Status loading={loading && !!posts.length} error={error} />
      {!loading && !error && !posts.length && (
        <Empty>
          {sort === "following"
            ? "关注感兴趣的人，他们的新内容会出现在这里。"
            : query ? "没有找到匹配的动态，请尝试其他关键词。" : "还没有公开动态。可以分享你的第一个想法。"}
        </Empty>
      )}
      {error && <Button secondary onClick={() => load()}>重新加载</Button>}
      {meta?.page?.hasMore && !loading && (
        <div className="feed-more"><Button secondary onClick={() => load(true)}>继续浏览</Button></div>
      )}
    </PageShell>
  );
}

export function Compose() {
  const { compose, setCompose, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState("");
  const policy = site.media;
  useEffect(() => {
    if (!selectedVideo) {
      setVideoPreviewUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(selectedVideo);
    setVideoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedVideo]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const video = form.get("video");
      form.delete("video");
      const hasVideo = Boolean(video?.size);
      const photos = form.getAll("media").filter((file) => file?.size);
      if (hasVideo && photos.length)
        throw new Error("图片与视频请分开发布");
      if (hasVideo) {
        if (video.size > policy.videoFileMegabytes * 1024 * 1024)
          throw new Error(`视频不能超过 ${policy.videoFileMegabytes} MB`);
        form.delete("media");
        form.append("media", video);
      } else if (!photos.length) {
        form.delete("media");
      }
      const response = await api(hasVideo ? "/api/posts/video" : "/api/posts", {
        method: "POST", body: form,
        signal: hasVideo ? AbortSignal.timeout(policy.videoUploadTimeoutMilliseconds) : undefined,
      });
      setCompose(null);
      route(`/post/${response.id}`);
      notify("已发布");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal wide title="分享见解" onClose={() => setCompose(null)}>
      <form onSubmit={submit}>
        <label>
          标题
          <input name="title" maxLength="80" defaultValue={compose?.title || ""} placeholder="给内容一个准确的标题" />
        </label>
        <label>
          正文
          <textarea name="content" rows="8" maxLength="5000" required defaultValue={compose?.content || ""} placeholder="记录发现，提出问题，或分享一个有用的工具。" />
        </label>
        <label>
          话题
          <input name="tags" placeholder="#核数据 #辐射测量" />
        </label>
        <label className="file-input">
          <ImageIcon size={18} />
          配图（最多 {policy.imageCount} 张，单张 {policy.imageFileMegabytes} MB，合计 {policy.imageTotalMegabytes} MB）
          <input name="media" type="file" multiple accept="image/jpeg,image/png,image/webp" />
        </label>
        <label className="file-input">
          <VideoIcon size={18} />
          视频（MP4 / H.264 8 位 4:2:0，AAC 音频或无声，最多 {policy.videoFileMegabytes} MB、{policy.videoMaxSeconds} 秒）
          <input name="video" type="file" accept="video/mp4,.mp4"
            onChange={(event) => setSelectedVideo(event.currentTarget.files?.[0] || null)} />
        </label>
        {videoPreviewUrl && (
          <div className="compose-video-preview" role="region" aria-label="待发布视频预览">
            <video src={videoPreviewUrl} controls playsInline preload="metadata"
              aria-label="本地视频预览" />
            <small>本地预览 · 尚未发布</small>
          </div>
        )}
        <p className="muted">图片和视频请分别发布。图片自动压缩，视频须符合上述格式；发布内容向站点访客公开。</p>
        {error && <p className="error">{error}</p>}
        <Button disabled={busy}><Send size={16} />{busy ? "正在发布…" : "发布"}</Button>
      </form>
    </Modal>
  );
}
