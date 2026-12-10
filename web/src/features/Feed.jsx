import React, { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Video as VideoIcon, Send } from "lucide-react";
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
  const generation = useRef(0);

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
      {loading && !posts.length ? (
        <FeedSkeleton />
      ) : (
        <Masonry>
          {posts.map((post, index) => (
            <PostCard
              key={post.id}
              post={post}
              priority={index < 8}
              onChange={(next) =>
                setPosts((current) =>
                  current.map((item) => (item.id === next.id ? next : item)),
                )
              }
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
