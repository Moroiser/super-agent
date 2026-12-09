import Database from "better-sqlite3";
import sharp from "sharp";
import { existsSync } from "node:fs";
import { mkdir, rename, unlink } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { mediaPolicy } from "../src/config.js";

const apply = process.argv.includes("--apply");
const dataRoot = resolve(process.env.SUPER_AGENT_DATA_DIR || "data");
const databasePath = join(dataRoot, "community.sqlite");
const mediaRoot = join(dataRoot, "media");

if (!existsSync(databasePath)) throw new Error(`Database not found: ${databasePath}`);
const db = new Database(databasePath, { readonly: !apply });
const columns = new Set(db.prepare("PRAGMA table_info(entries)").all().map(column => column.name));
if (!columns.has("thumbnails")) {
  db.close();
  throw new Error("Run the application database migration before backfilling thumbnails");
}

const candidates = db.prepare(
  "SELECT id,images,image,thumbnails,width,height FROM entries WHERE visible=1 AND (thumbnails IS NULL OR thumbnails='' OR thumbnails='[]')",
).all();
const update = apply
  ? db.prepare("UPDATE entries SET thumbnails=?,width=COALESCE(width,?),height=COALESCE(height,?) WHERE id=?")
  : null;
let planned = 0;
let updated = 0;
let skipped = 0;

for (const entry of candidates) {
  const images = JSON.parse(entry.images || "[]");
  if (!images.length && entry.image) images.push(entry.image);
  if (!images.length) continue;
  planned += images.length;
  if (!apply) continue;

  const thumbnails = [];
  let firstMetadata = null;
  try {
    for (const url of images) {
      const sourceName = basename(String(url));
      const sourcePath = resolve(mediaRoot, sourceName);
      if (dirname(sourcePath) !== resolve(mediaRoot) || !existsSync(sourcePath))
        throw new Error(`Missing local media: ${sourceName}`);
      const extension = extname(sourceName);
      const thumbnailName = `${sourceName.slice(0, -extension.length)}.thumb.webp`;
      const thumbnailPath = join(mediaRoot, thumbnailName);
      if (!existsSync(thumbnailPath)) {
        const temporary = `${thumbnailPath}.tmp-${process.pid}`;
        await mkdir(mediaRoot, { recursive: true, mode: 0o750 });
        try {
          await sharp(sourcePath, { limitInputPixels: mediaPolicy.imageMaxPixels })
            .rotate()
            .resize({
              width: mediaPolicy.thumbnailMaxEdge,
              height: mediaPolicy.thumbnailMaxEdge,
              fit: "inside",
              withoutEnlargement: true,
            })
            .webp({ quality: mediaPolicy.thumbnailQuality })
            .toFile(temporary);
          await rename(temporary, thumbnailPath);
        } catch (error) {
          await unlink(temporary).catch(() => {});
          throw error;
        }
      }
      firstMetadata ||= await sharp(sourcePath, { limitInputPixels: mediaPolicy.imageMaxPixels }).metadata();
      thumbnails.push(`/media/${thumbnailName}`);
    }
    update.run(JSON.stringify(thumbnails), firstMetadata?.width || null, firstMetadata?.height || null, entry.id);
    updated += 1;
  } catch (error) {
    skipped += 1;
    console.error(JSON.stringify({ entry: entry.id, skipped: error.message }));
  }
}

db.close();
console.log(JSON.stringify({ mode: apply ? "apply" : "plan", entries: candidates.length, images: planned, updated, skipped }));
