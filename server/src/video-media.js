/**
 * Constrained community video acceptance. No transcoding or executable media.
 * MIME and extension checks are preliminary: ffprobe verifies the actual streams.
 */
export function looksLikeMp4(buffer) {
  return Buffer.isBuffer(buffer) &&
    buffer.length >= 12 &&
    buffer.toString("ascii", 4, 8) === "ftyp";
}

export function validateVideoProbe(probe, policy) {
  const formats = String(probe?.format?.format_name || "").split(",");
  if (!formats.includes("mp4"))
    throw new Error("仅支持 MP4 容器");

  const videos = (probe?.streams || []).filter(
    (item) => item.codec_type === "video" && !item.disposition?.attached_pic,
  );
  if (videos.length !== 1)
    throw new Error("视频文件必须包含且仅包含一个有效视频流");

  const stream = videos[0];
  if (stream.codec_name !== "h264")
    throw new Error("仅支持 H.264 编码的 MP4 视频");
  // H.264 also includes high-bit-depth and 4:4:4 profiles that many
  // browser/platform decoders cannot play even inside an MP4 container.
  if (
    !["Constrained Baseline", "Baseline", "Main", "High"].includes(stream.profile) ||
    !["yuv420p", "yuvj420p"].includes(stream.pix_fmt)
  ) throw new Error("视频编码档次或像素格式不兼容浏览器，请使用 H.264 8 位 4:2:0");
  if (probe.streams.some(
    (item) => item.codec_type === "audio" && item.codec_name !== "aac",
  )) throw new Error("MP4 视频仅支持 AAC 音频或无音频");

  const width = Number(stream.width);
  const height = Number(stream.height);
  if (
    !Number.isInteger(width) || !Number.isInteger(height) ||
    width < 1 || height < 1 ||
    width > policy.videoMaxWidth || height > policy.videoMaxHeight
  ) throw new Error("视频分辨率超出允许范围");

  // Check both stream and container duration; a short container header must
  // never mask a video stream that exceeds the upload policy.
  const reportedDurations = [probe.format.duration, stream.duration]
    .filter((value) => value !== undefined && value !== null && value !== "")
    .map(Number)
    .filter((value) => Number.isFinite(value) && value > 0);
  if (!reportedDurations.length || reportedDurations.some(
    (duration) => duration > policy.videoMaxSeconds,
  )) throw new Error(`视频时长不能超过 ${policy.videoMaxSeconds} 秒`);
  return { width, height };
}
