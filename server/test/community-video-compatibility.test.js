import test from "node:test";
import assert from "node:assert/strict";
import { validateVideoProbe } from "../src/video-media.js";

const policy = { videoMaxSeconds: 180, videoMaxWidth: 3840, videoMaxHeight: 2160 };
const compatible = () => ({
  streams: [{
    codec_type: "video", codec_name: "h264", profile: "High",
    pix_fmt: "yuv420p", width: 1920, height: 1080,
    duration: "30",
  }],
  format: { format_name: "mov,mp4,m4a,3gp,3g2,mj2", duration: "30" },
});

test("accepts standard eight-bit 4:2:0 H.264 MP4 for browser playback", () => {
  assert.deepEqual(validateVideoProbe(compatible(), policy), { width: 1920, height: 1080 });
});

test("rejects H.264 pixel formats not broadly supported by browsers", () => {
  for (const pixelFormat of ["yuv444p", "yuv420p10le", "gbrp"]) {
    const probe = compatible();
    probe.streams[0].pix_fmt = pixelFormat;
    assert.throws(() => validateVideoProbe(probe, policy), /像素格式|4:2:0/, pixelFormat);
  }
});

test("rejects high bit-depth or chroma profiles despite H.264 codec label", () => {
  for (const profile of ["High 10", "High 4:2:2", "High 4:4:4 Predictive"]) {
    const probe = compatible();
    probe.streams[0].profile = profile;
    assert.throws(() => validateVideoProbe(probe, policy), /编码档次|Profile|兼容/, profile);
  }
});
