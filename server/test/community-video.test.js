import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { looksLikeMp4, validateVideoProbe } from "../src/video-media.js";

const policy = { videoMaxSeconds: 180, videoMaxWidth: 3840, videoMaxHeight: 2160 };
const valid = () => ({
  streams: [{ codec_type: "video", codec_name: "h264", profile: "High", pix_fmt: "yuv420p", width: 1080, height: 1920 }],
  format: { format_name: "mov,mp4,m4a,3gp,3g2,mj2", duration: "23.2" },
});

test("accepts real MP4 file brand signature, not an extension alone", () => {
  const header = Buffer.from("000000186674797069736f6d", "hex");
  assert.equal(looksLikeMp4(header), true);
  assert.equal(looksLikeMp4(Buffer.from("not mp4")), false);
});

test("reads bounds from an H.264 MP4 video stream", () => {
  assert.deepEqual(validateVideoProbe(valid(), policy), { width: 1080, height: 1920 });
});

test("rejects unsupported video codec, excessive duration and oversized resolution", () => {
  const hevc = valid();
  hevc.streams[0].codec_name = "hevc";
  assert.throws(() => validateVideoProbe(hevc, policy), /H\.264/);
  const long = valid();
  long.format.duration = "190";
  assert.throws(() => validateVideoProbe(long, policy), /180/);
  const huge = valid();
  huge.streams[0].width = 7680;
  assert.throws(() => validateVideoProbe(huge, policy), /分辨率/);
});

test("rejects invalid or unprobed media", () => {
  assert.throws(() => validateVideoProbe({ format: { format_name: "mov,mp4,m4a,3gp,3g2,mj2" }, streams: [] }, policy), /视频流/);
  const noDuration = valid();
  noDuration.format.duration = "n/a";
  assert.throws(() => validateVideoProbe(noDuration, policy), /时长/);
});

test("video posting uses a dedicated bounded endpoint without changing image upload", () => {
  const root = readFileSync(new URL("../src/community.js", import.meta.url), "utf8");
  const ui = readFileSync(new URL("../../web/src/features/Feed.jsx", import.meta.url), "utf8");
  assert.match(root, /router\.post\("\/posts\/video", auth, videoUpload/);
  assert.match(root, /fileSize: mediaPolicy\.videoFileBytes/);
  assert.match(root, /INSERT INTO entries\(author,title,content,tags,images,thumbnails,video,width,height,created_at\)/);
  assert.match(root, /await unlink\(pending\)/);
  assert.match(ui, /name="video"/);
  assert.match(ui, /\/api\/posts\/video/);
  assert.match(ui, /signal: hasVideo \? AbortSignal\.timeout\(policy\.videoUploadTimeoutMilliseconds\) : undefined/);
});

test("rejects a different container even when it contains H.264", () => {
  const otherContainer = valid();
  otherContainer.format.format_name = "matroska,webm";
  assert.throws(() => validateVideoProbe(otherContainer, policy), /MP4/);
});

test("checks stream duration as well as container duration", () => {
  const mismatched = valid();
  mismatched.format.duration = "20";
  mismatched.streams[0].duration = "181";
  assert.throws(() => validateVideoProbe(mismatched, policy), /180/);
});

test("requires AAC for audio tracks while allowing video without audio", () => {
  const withAudio = valid();
  withAudio.streams.push({ codec_type: "audio", codec_name: "aac" });
  assert.deepEqual(validateVideoProbe(withAudio, policy), { width: 1080, height: 1920 });

  const incompatible = valid();
  incompatible.streams.push({ codec_type: "audio", codec_name: "opus" });
  assert.throws(() => validateVideoProbe(incompatible, policy), /AAC/);
});

test("rejects multiple video streams instead of silently using the first", () => {
  const multiple = valid();
  multiple.streams.push({
    codec_type: "video",
    codec_name: "hevc",
    width: 1920,
    height: 1080,
  });
  assert.throws(() => validateVideoProbe(multiple, policy), /视频流/);
});

test("accepted MP4 creates a bounded preview thumbnail and persists it with the video",()=>{
 const source = readFileSync(new URL("../src/community.js",import.meta.url),"utf8");
 assert.match(source,/execFileAsync\("ffmpeg"/);
 assert.match(source,/posterFilename/);
 assert.match(source,/posterCreated \? \["\/media\/"/);
 assert.match(source,/if \(!saved\) \{/);
 assert.match(source,/await unlink\(posterDestination\)\.catch/);
});
