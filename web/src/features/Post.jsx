import React, { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Link2,
  MessageCircle,
  Play,
  Send,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from "lucide-react";
import { api, date, mediaUrl, route } from "../lib/api";
import { useApp, useResource } from "../lib/state";
import {
  Avatar,
  Button,
  Empty,
  MediaBadge,
  Modal,
  Status,
} from "../components/ui";
import { ContentCard, ContentCardMeta, ContentCardTitle } from "../components/ContentCard.jsx";
import { site } from "../config/site";
import { swipeDirection } from "../lib/gallery-swipe.js";
import { captureCardOrigin, consumeCardOrigin, consumeVideoHandoff, setVideoHandoff } from "../lib/media-transition.js";

function emitPost(post) {
  window.dispatchEvent(
    new CustomEvent("super-agent-post-changed", {
      detail: { id: post.id, post },
    }),
  );
}
function cardCopyWithoutKeywords(value) {
  return String(value || "")
    .trim()
    .replace(/(?:^|\s)(?:#[^\s#]+(?:\s+|$))+$/u, "")
    .trim();
}
function Share({ post }) {
  const [open, setOpen] = useState(false);
  const { notify } = useApp();
  const url = `${location.origin}/post/${post.id}`;

  return (
    <>
      <button
        className="share-action"
        aria-label="分享动态"
        onClick={() => setOpen(true)}
      >
        <Share2 size={19} />
        <span>分享</span>
      </button>
      {open && (
        <Modal title="分享这条动态" onClose={() => setOpen(false)}>
          <div className="share-preview">
            <Link2 size={24} />
            <div>
              <strong>{post.title || "一条来自 " + site.brand + " 的分享"}</strong>
              <p>{post.username} · 公开动态</p>
            </div>
          </div>
          <label>
            动态链接
            <input
              aria-label="动态链接"
              readOnly
              value={url}
              onFocus={(event) => event.target.select()}
            />
          </label>
          <div className="share-choices">
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  notify("链接已复制，可以分享给朋友");
                  setOpen(false);
                } catch {
                  notify("请选中上方链接复制");
                }
              }}
            >
              <Copy size={17} />
              复制链接
            </Button>
            {typeof navigator.share === "function" && (
              <Button
                secondary
                onClick={() =>
                  navigator
                    .share({ title: post.title || site.brand + " 动态", url })
                    .catch(() => {})
                }
              >
                <Share2 size={17} />
                更多分享方式
              </Button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

function Actions({ post, onChange, detail = false }) {
  const { requireUser, notify } = useApp();
  const [busy, setBusy] = useState(false);

  async function toggle(kind, key) {
    if (busy) return;
    setBusy(true);
    try {
      await api(`/api/posts/${post.id}/${kind}`, {
        method: post[key] ? "DELETE" : "POST",
      });
      const next = {
        ...post,
        [key]: !post[key],
        likes:
          kind === "like"
            ? Number(post.likes) + (post[key] ? -1 : 1)
            : post.likes,
      };
      onChange(next);
      emitPost(next);
    } catch (requestError) {
      notify(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`post-actions${detail ? " detail-actions" : ""}`}>
      <button
        aria-label={post.isLiked ? "取消点赞" : "点赞"}
        aria-pressed={!!post.isLiked}
        className={post.isLiked ? "active" : ""}
        disabled={busy}
        onClick={() => requireUser(() => toggle("like", "isLiked"))}
      >
        <Heart className="action-glyph" size={19} />
        <span>{post.likes || 0}</span>
      </button>
      {detail && (
        <button
          aria-label="收藏"
          aria-pressed={!!post.isSaved}
          className={post.isSaved ? "active" : ""}
          disabled={busy}
          onClick={() => requireUser(() => toggle("save", "isSaved"))}
        >
          <Bookmark className="action-glyph" size={19} />
          <span>收藏</span>
        </button>
      )}
      <button
        aria-label="查看评论"
        onClick={() =>
          detail
            ? document.getElementById("post-comment-input")?.focus()
            : route(`/post/${post.id}`)
        }
      >
        <MessageCircle size={19} />
        <span>{post.comments_count || 0}</span>
      </button>
      <Share post={post} />
    </div>
  );
}

function DeferredVideo({
  postId,
  source,
  poster,
  title,
  priority = false,
  hovering = false,
  onRatio,
  onPreviewChange,
}) {
  const ref = useRef(null);
  const videoRef = useRef(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [progress, setProgress] = useState(0);
  const isReady = ready && !failed;

  useEffect(() => {
    const node = ref.current;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setNear(true),
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Hover-intent muted autoplay preview (~360ms dwell, like YouTube / Xiaohongshu)
  useEffect(() => {
    if (!hovering || failed) {
      setPreviewing(false);
      onPreviewChange?.(false);
      const vid = videoRef.current;
      if (vid) {
        vid.pause();
        try {
          vid.currentTime = 0;
        } catch {}
      }
      setProgress(0);
      return undefined;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setNear(true);
      setPreviewing(true);
      onPreviewChange?.(true);
    }, 360);
    return () => window.clearTimeout(timer);
  }, [hovering, failed]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!previewing || !vid || failed) return undefined;
    vid.muted = true;
    vid.loop = true;
    const attempt = vid.play();
    if (attempt && typeof attempt.catch === "function") {
      attempt.catch(() => {});
    }
    return undefined;
  }, [previewing, near, failed]);

  return (
    <span
      ref={ref}
      className={`feed-media-inner feed-video-inner${isReady ? " is-ready" : ""}${previewing ? " is-previewing" : ""}`}
    >
      {!isReady && (
        <span className="feed-video-placeholder" data-has-poster={poster ? "1" : undefined} aria-hidden="true">
          {poster && (
            <img
              className="feed-video-poster"
              src={poster}
              alt=""
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
              decoding="async"
            />
          )}
          <span className="feed-video-play-chip">
            <Play size={20} strokeWidth={1.8} />
            {!poster && <span>{failed ? "视频暂不可预览" : "点击查看视频"}</span>}
          </span>
        </span>
      )}
      {near && !failed && (
        <video
          ref={videoRef}
          muted
          loop
          playsInline
          preload={previewing ? "auto" : "metadata"}
          poster={poster || undefined}
          src={source}
          aria-label={title}
          onLoadedMetadata={(event) => {
            const { videoWidth, videoHeight } = event.currentTarget;
            if (videoWidth > 0 && videoHeight > 0) onRatio?.(videoWidth / videoHeight);
          }}
          onLoadedData={() => setReady(true)}
          onTimeUpdate={(event) => {
            const v = event.currentTarget;
            if (v.duration > 0) setProgress(Math.min(1, v.currentTime / v.duration));
            if (previewing && v.currentTime > 0.12) setVideoHandoff(postId, v.currentTime);
          }}
          onError={() => setFailed(true)}
        />
      )}
      {previewing && !failed && (
        <span className="feed-video-progress" aria-hidden="true">
          <i style={{ transform: `scaleX(${progress})` }} />
        </span>
      )}
    </span>
  );
}

function FeedImage({ post, priority, onRatio }) {
  const imgRef = useRef(null);
  const primary = post.thumbnails?.[0] || post.images[0];
  const fallback = post.images?.[0] && post.images[0] !== primary ? post.images[0] : null;
  const [source, setSource] = useState(primary);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSource(primary);
    const node = imgRef.current;
    if (node && node.complete && node.naturalWidth > 0) {
      onRatio?.(node.naturalWidth / node.naturalHeight);
      setReady(true);
    } else {
      setReady(false);
    }
  }, [primary]);

  return (
    <span className={`feed-media-inner${ready ? " is-ready" : ""}`}>
      <img
        ref={imgRef}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        src={mediaUrl(source)}
        alt={post.title || "动态配图"}
        width={post.media_width || 640}
        height={post.media_height || 640}
        onLoad={(event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          if (naturalWidth > 0 && naturalHeight > 0) onRatio?.(naturalWidth / naturalHeight);
          setReady(true);
        }}
        onError={() => {
          if (fallback && source !== fallback) {
            setSource(fallback);
          } else {
            setReady(true);
          }
        }}
      />
    </span>
  );
}

export function PostCard({ post, onChange, priority = false, variant = "default" }) {
  const { requireUser, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const storedRatio =
    Number(post.media_width) > 0 && Number(post.media_height) > 0
      ? Number(post.media_width) / Number(post.media_height)
      : null;
  const [naturalRatio, setNaturalRatio] = useState(null);
  const ratio = storedRatio || naturalRatio || 1;
  const hasMedia = post.images?.length || post.video;
  const explicitTitle = cardCopyWithoutKeywords(post.title);
  const cardContent = cardCopyWithoutKeywords(post.content);
  const cardTitle =
    explicitTitle ||
    cardContent.slice(0, 70) ||
    "分享了一条动态";
  const showCardTitle = Boolean(
    hasMedia || (explicitTitle && cardContent && explicitTitle !== cardContent),
  );

  async function toggleLike() {
    if (busy) return;
    setBusy(true);
    try {
      await api(`/api/posts/${post.id}/like`, {
        method: post.isLiked ? "DELETE" : "POST",
      });
      const next = {
        ...post,
        isLiked: !post.isLiked,
        likes: Number(post.likes) + (post.isLiked ? -1 : 1),
      };
      onChange(next);
      emitPost(next);
    } catch (requestError) {
      notify(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const openDetail = (event) => {
    const mediaEl = event?.currentTarget?.closest(".post-media") || event?.currentTarget;
    captureCardOrigin(post.id, mediaEl);
    route(`/post/${post.id}`);
  };
  const cardVariantClass = variant && variant !== "default" ? `post-variant-${variant}` : "";
  const mediaRatio = variant === "hero" ? 16 / 10 : variant === "spotlight" ? 16 / 10 : variant === "cinema" ? 4 / 3 : ratio;

  return (
    <ContentCard className={[cardVariantClass, hasMedia && "post-has-media"].filter(Boolean).join(" ")}>
      {hasMedia ? (
        <button
          className={`post-media${previewing ? " is-previewing" : ""}`}
          style={{ aspectRatio: mediaRatio }}
          onClick={openDetail}
          onPointerEnter={(event) => {
            if (post.video && event.pointerType !== "touch") setHovering(true);
          }}
          onPointerLeave={() => {
            if (post.video) setHovering(false);
          }}
          aria-label={`查看动态：${cardTitle}`}
        >
          {post.video ? (
            <DeferredVideo
              postId={post.id}
              source={mediaUrl(post.video)}
              poster={post.thumbnails?.[0] ? mediaUrl(post.thumbnails[0]) : null}
              title={cardTitle}
              priority={priority}
              hovering={hovering}
              onRatio={storedRatio ? undefined : setNaturalRatio}
              onPreviewChange={setPreviewing}
            />
          ) : (
            <FeedImage
              post={post}
              priority={priority}
              onRatio={storedRatio ? undefined : setNaturalRatio}
            />
          )}
          {/* 视频与多图共用同一个右上角徽标：图标接近正圆，数量变长后向左延展。 */}
          {post.video ? (
            previewing ? (
              <MediaBadge className="is-previewing" icon={VolumeX} iconFill="none" label="静音预览中">
                预览
              </MediaBadge>
            ) : (
              <MediaBadge icon={Play} label="视频" />
            )
          ) : post.images?.length > 1 ? (
            <MediaBadge label={`${post.images.length} 张图片`}>
              {post.images.length}
            </MediaBadge>
          ) : null}
        </button>
      ) : (
        <button
          className="text-cover"
          onClick={() => route(`/post/${post.id}`)}
        >
          {cardContent || cardTitle}
        </button>
      )}
      {showCardTitle && (
        <ContentCardTitle onClick={() => route(`/post/${post.id}`)}>
          {cardTitle}
        </ContentCardTitle>
      )}
      <ContentCardMeta
        identity={(
          <button className="author" onClick={() => route(`/people/${post.user_id}`)}>
            <Avatar user={post} size="xs" />
            <span>{post.username}</span>
          </button>
        )}
        actions={(
          <button
            className={post.isLiked ? "card-like active" : "card-like"}
            aria-label={post.isLiked ? "取消点赞" : "点赞"}
            aria-pressed={!!post.isLiked}
            disabled={busy}
            onClick={() => requireUser(toggleLike)}
          >
            <Heart className="action-glyph" size={16} />
            <span>{post.likes || 0}</span>
          </button>
        )}
      />
    </ContentCard>
  );
}

function DetailVideoPlayer({ postId, src, poster, title, onDoubleTap }) {
  const videoRef = useRef(null);
  const [mutedFallback, setMutedFallback] = useState(false);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return undefined;
    setMutedFallback(false);
    const resumeAt = consumeVideoHandoff(postId);
    const applyResume = () => {
      if (resumeAt > 0.12 && (!Number.isFinite(vid.duration) || resumeAt < vid.duration - 0.15)) {
        try {
          vid.currentTime = resumeAt;
        } catch {}
      }
    };
    if (vid.readyState >= 1) {
      applyResume();
    } else if (resumeAt > 0.12) {
      vid.addEventListener("loadedmetadata", applyResume, { once: true });
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return () => vid.removeEventListener("loadedmetadata", applyResume);
    }
    let cancelled = false;
    (async () => {
      try {
        vid.muted = false;
        await vid.play();
      } catch {
        if (cancelled) return;
        try {
          vid.muted = true;
          await vid.play();
          if (!cancelled) setMutedFallback(true);
        } catch {
          // Browser blocked playback completely; native controls remain ready.
        }
      }
    })();
    return () => {
      cancelled = true;
      vid.removeEventListener("loadedmetadata", applyResume);
      vid.pause();
    };
  }, [postId, src]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || event.target?.isContentEditable) return;
      const vid = videoRef.current;
      if (!vid) return;
      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        if (vid.paused) vid.play().catch(() => {});
        else vid.pause();
      } else if (event.key === "m" || event.key === "M") {
        vid.muted = !vid.muted;
        setMutedFallback(vid.muted);
      } else if (event.key === "ArrowLeft") {
        vid.currentTime = Math.max(0, vid.currentTime - 5);
      } else if (event.key === "ArrowRight") {
        vid.currentTime = Math.min(vid.duration || vid.currentTime + 5, vid.currentTime + 5);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="detail-video-stage" onDoubleClick={onDoubleTap}>
      <video
        ref={videoRef}
        controls
        autoPlay
        loop
        playsInline
        preload="auto"
        poster={poster}
        src={src}
        aria-label={title}
        onVolumeChange={(event) => {
          if (!event.currentTarget.muted) setMutedFallback(false);
        }}
      />
      {mutedFallback && (
        <button
          type="button"
          className="detail-unmute-pill"
          onClick={() => {
            const vid = videoRef.current;
            if (!vid) return;
            vid.muted = false;
            vid.volume = 1;
            setMutedFallback(false);
          }}
        >
          <Volume2 size={14} strokeWidth={2.2} aria-hidden="true" />
          <span>静音播放中 · 点击开启声音</span>
        </button>
      )}
    </div>
  );
}

export function PostDetail({ id, onClose }) {
  const { session, requireUser, notify } = useApp();
  const [version, setVersion] = useState(0);
  const [slide, setSlide] = useState(0);
  const [remove, setRemove] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [sending, setSending] = useState(false);
  const [heartBurst, setHeartBurst] = useState(0);
  const detailAnchorRef = useRef(null);
  const state = useResource(`/api/posts/${id}`, version);
  const comments = useResource(`/api/posts/${id}/comments`, version);
  const post = state.data;
  const touchStart = useRef(null);
  const imageCount = post?.images?.length || 0;
  function moveSlide(direction) {
    setSlide((current) => Math.max(0, Math.min(imageCount - 1, current + direction)));
  }
  function startSwipe(event) {
    if (event.touches.length !== 1) {
      touchStart.current = null;
      return;
    }
    const finger = event.touches[0];
    touchStart.current = { x:finger.clientX, y:finger.clientY, at:Date.now() };
  }
  function endSwipe(event) {
    const initial = touchStart.current;
    touchStart.current = null;
    if (imageCount < 2 || !initial || !event.changedTouches.length) return;
    const finger = event.changedTouches[0];
    const direction = swipeDirection(initial, { x:finger.clientX, y:finger.clientY, at:Date.now() });
    if (direction) moveSlide(direction);
  }
  function handleGalleryKeyDown(event) {
    if (imageCount < 2 || !["ArrowLeft","ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    moveSlide(event.key === "ArrowLeft" ? -1 : 1);
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    requireUser(async () => {
      if (sending) return;
      setSending(true);
      try {
        await api(`/api/posts/${id}/comments`, {
          method: "POST",
          body: { content: new FormData(form).get("content") },
        });
        form.reset();
        if (post)
          emitPost({
            ...post,
            comments_count: Number(post.comments_count) + 1,
          });
        setVersion((current) => current + 1);
      } catch (requestError) {
        notify(requestError.message);
      } finally {
        setSending(false);
      }
    });
  }

  // Natural FLIP expand transition from the clicked feed card into detail view
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return undefined;
    const origin = consumeCardOrigin(id);
    const modal = detailAnchorRef.current?.closest(".modal.post-view");
    if (!origin || !modal) return undefined;
    const target = modal.getBoundingClientRect();
    if (!target.width || !target.height) return undefined;
    const dx = origin.left + origin.width / 2 - (target.left + target.width / 2);
    const dy = origin.top + origin.height / 2 - (target.top + target.height / 2);
    const sx = Math.max(0.28, Math.min(0.92, origin.width / target.width));
    const sy = Math.max(0.28, Math.min(0.92, origin.height / target.height));
    const scale = Math.max(sx, sy);
    modal.style.transition = "none";
    modal.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    modal.style.opacity = "0.55";
    const raf = window.requestAnimationFrame(() => {
      modal.style.transition = "transform 380ms cubic-bezier(0.16, 1, 0.3, 1), opacity 280ms ease";
      modal.style.transform = "translate3d(0, 0, 0) scale(1)";
      modal.style.opacity = "1";
    });
    const cleanup = window.setTimeout(() => {
      modal.style.transition = "";
      modal.style.transform = "";
      modal.style.opacity = "";
    }, 420);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(cleanup);
    };
  }, [id]);

  useEffect(() => {
    setZoomScale(1);
  }, [slide, zoomed]);

  const close = onClose || (() => route("/"));
  return (
    <Modal
      title="动态详情"
      className="post-view"
      closeLabel="返回浏览"
      compactHeader
      onClose={close}
    >
      <span ref={detailAnchorRef} className="post-view-anchor" aria-hidden="true" />
      {!post ? (
        <div className="post-view-loading">
          <Status {...state} />
        </div>
      ) : (
        <div
          className={`post-view-grid${
            !post.video && !post.images?.length ? " text-only" : ""
          }`}
        >
          <section
            className={`post-gallery${!post.video && !post.images?.length ? " text-gallery" : ""}`}
            aria-label="动态媒体"
            tabIndex={post.images?.length > 1 ? 0 : undefined}
            onTouchStart={startSwipe}
            onTouchEnd={endSwipe}
            onKeyDown={handleGalleryKeyDown}
          >
            {post.video ? (
              <DetailVideoPlayer
                postId={post.id}
                src={mediaUrl(post.video)}
                poster={post.thumbnails?.[0] ? mediaUrl(post.thumbnails[0]) : undefined}
                title={post.title || "动态视频"}
                onDoubleTap={() => {
                  setHeartBurst((n) => n + 1);
                  if (session && !post.isLiked) {
                    api(`/api/posts/${post.id}/like`, { method: "POST" })
                      .then(() => {
                        const next = { ...post, isLiked: true, likes: Number(post.likes) + 1 };
                        emitPost(next);
                        setVersion((c) => c + 1);
                      })
                      .catch(() => {});
                  }
                }}
              />
            ) : post.images?.length ? (
              <button type="button" className="post-gallery-expand"
                aria-label="放大查看图片" onClick={() => setZoomed(true)}>
                <img
                  key={slide}
                  className="detail-slide-img"
                  src={mediaUrl(post.images[slide])}
                  alt={`配图 ${slide + 1}`}
                />
              </button>
            ) : (
              <div
                onDoubleClick={() => {
                  setHeartBurst((n) => n + 1);
                  if (session && !post.isLiked) {
                    api(`/api/posts/${post.id}/like`, { method: "POST" })
                      .then(() => {
                        const next = { ...post, isLiked: true, likes: Number(post.likes) + 1 };
                        emitPost(next);
                        setVersion((c) => c + 1);
                      })
                      .catch(() => {});
                  }
                }}
              >
                <span>随笔</span>
                <h2>{post.title || "此刻所想"}</h2>
                <p>{post.content}</p>
              </div>
            )}
            {heartBurst > 0 && (
              <span key={heartBurst} className="detail-heart-burst" aria-hidden="true">
                <Heart size={64} fill="currentColor" strokeWidth={1.5} />
              </span>
            )}
            {post.images?.length > 1 && (
              <div className="gallery-dots" role="tablist" aria-label="图片进度">
                {post.images.map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    role="tab"
                    aria-selected={index === slide}
                    aria-label={`切换到第 ${index + 1} 张图片`}
                    className={index === slide ? "is-active" : ""}
                    onClick={() => setSlide(index)}
                  />
                ))}
              </div>
            )}
            {post.images?.length > 1 && (
              <div className="gallery-controls">
                <button
                  aria-label="上一张"
                  disabled={slide === 0}
                  onClick={() => setSlide((current) => current - 1)}
                >
                  <ChevronLeft />
                </button>
                <span>
                  {slide + 1} / {post.images.length}
                </span>
                <button
                  aria-label="下一张"
                  disabled={slide === post.images.length - 1}
                  onClick={() => setSlide((current) => current + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </section>
          <section className="post-conversation">
            <header className="detail-author">
              <button
                className="author"
                onClick={() => route(`/people/${post.user_id}`)}
              >
                <Avatar user={post} size="md" />
                <span>
                  <strong>{post.username}</strong>
                  <small>{date(post.created_at)}</small>
                </span>
              </button>
              {session?.id != null && post.user_id != null &&
                String(session.id) === String(post.user_id) && (
                  <button
                    type="button"
                    className="post-delete-action"
                    aria-label="删除自己的动态"
                    title="删除动态"
                    onClick={() => setRemove(true)}
                  >
                    <Trash2 size={17} />
                    <span>删除</span>
                  </button>
                )}
            </header>
            <div className="post-discussion-scroll">
              <h1>{post.title}</h1>
              <p className="detail-copy">{post.content}</p>
              {!!post.tags?.length && (
                <div className="detail-tags">
                  {post.tags.map((tag) => {
                    const label = typeof tag === "string" ? tag : tag.label;
                    return (
                      <button
                        key={label}
                        onClick={() =>
                          route(`/?q=${encodeURIComponent(label)}`)
                        }
                      >
                        #{label}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="comments-heading">
                {comments.loading || comments.error ? "评论" : String(comments.data?.length || 0) + " 条评论"}
              </div>
              <Status {...comments} />
              {comments.data?.map((comment) => (
                <div className="comment" key={comment.id}>
                  <Avatar user={comment} size="md" />
                  <div>
                    <strong>{comment.username}</strong>
                    <p>{comment.content}</p>
                    <small>{date(comment.created_at)}</small>
                  </div>
                </div>
              ))}
              {!comments.loading && !comments.error && !comments.data?.length && (
                <Empty>还没有评论，来聊聊你的看法。</Empty>
              )}
            </div>
            <footer className="conversation-footer">
              <Actions
                detail
                post={post}
                onChange={() => setVersion((current) => current + 1)}
              />
              <form onSubmit={submit}>
                <input
                  id="post-comment-input"
                  aria-label="评论内容"
                  name="content"
                  required
                  maxLength={1000}
                  placeholder="说点什么…"
                />
                <button
                  className="comment-send"
                  aria-label="发表评论"
                  disabled={sending}
                >
                  <Send size={20} />
                </button>
              </form>
            </footer>
          </section>
        </div>
      )}
      {zoomed && !!post?.images?.length && (
        <Modal title="查看原图" className="post-photo-viewer"
          closeLabel="关闭图片预览" compactHeader onClose={() => setZoomed(false)}>
          <div className="post-photo-swipe" tabIndex={0} role="group"
            aria-label="原图预览，支持缩放、左右滑动或方向键切换"
            onTouchStart={startSwipe} onTouchEnd={endSwipe}
            onKeyDown={handleGalleryKeyDown}
            onWheel={(event) => {
              if (!event.ctrlKey && Math.abs(event.deltaY) < 4) return;
              setZoomScale((s) => Math.max(1, Math.min(3, Number((s + (event.deltaY < 0 ? 0.25 : -0.25)).toFixed(2)))));
            }}>
            <img
              className={`post-photo-zoom-img${zoomScale > 1 ? " is-zoomed" : ""}`}
              style={{ transform: `scale(${zoomScale})` }}
              onClick={() => setZoomScale((s) => (s > 1 ? 1 : 2))}
              src={mediaUrl(post.images[slide])}
              alt={"配图 " + (slide + 1) + "，原图预览"}
            />
            <div className="post-photo-toolbar">
              <div className="post-photo-zoom-bar" aria-label="图片缩放控制">
                <button type="button" aria-label="缩小" disabled={zoomScale <= 1}
                  onClick={() => setZoomScale((s) => Math.max(1, Number((s - 0.5).toFixed(2))))}>
                  <ZoomOut size={16} />
                </button>
                <span>{Math.round(zoomScale * 100)}%</span>
                <button type="button" aria-label="放大" disabled={zoomScale >= 3}
                  onClick={() => setZoomScale((s) => Math.min(3, Number((s + 0.5).toFixed(2))))}>
                  <ZoomIn size={16} />
                </button>
                {zoomScale > 1 && (
                  <button type="button" aria-label="重置缩放" onClick={() => setZoomScale(1)}>
                    <RotateCcw size={15} />
                  </button>
                )}
              </div>
              {imageCount > 1 && (
                <div className="post-photo-viewer-controls" aria-label="原图翻页">
                  <button type="button" aria-label="上一张" disabled={slide === 0}
                    onClick={() => moveSlide(-1)}><ChevronLeft size={20} /></button>
                  <span>{slide + 1} / {imageCount}</span>
                  <button type="button" aria-label="下一张" disabled={slide === imageCount - 1}
                    onClick={() => moveSlide(1)}><ChevronRight size={20} /></button>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
      {remove && (
        <Modal title="删除这条动态？" onClose={() => setRemove(false)}>
          <p>动态和评论将被删除。这个操作无法撤销。</p>
          <Button
            onClick={async () => {
              try {
                await api(`/api/posts/${id}`, { method: "DELETE" });
                notify("动态已删除");
                window.dispatchEvent(
                  new CustomEvent("super-agent-post-changed", {
                    detail: { id: Number(id), deleted: true },
                  }),
                );
                close();
              } catch (requestError) {
                notify(requestError.message);
              }
            }}
          >
            删除动态
          </Button>
        </Modal>
      )}
    </Modal>
  );
}
