export const mediaPolicy = Object.freeze({
  imageCount: 6,
  videoFileBytes: 20 * 1024 * 1024,
  videoMaxSeconds: 180,
  videoMaxWidth: 3840,
  videoMaxHeight: 2160,
  imageFileBytes: 8 * 1024 * 1024,
  imageTotalBytes: 20 * 1024 * 1024,
  imageMaxPixels: 28_000_000,
  imageMaxEdge: 1920,
  imageQuality: 82,
  thumbnailMaxEdge: 640,
  thumbnailQuality: 74,
});

// Deployers declare optional native application policies in config/native-projects.json.
import nativePolicyData from "../../config/native-projects.json" with { type: "json" };
export const nativeProjectPolicy = Object.freeze(
  nativePolicyData && typeof nativePolicyData === "object" ? nativePolicyData : {},
);

export const nativeLeaseMilliseconds = 120_000;
