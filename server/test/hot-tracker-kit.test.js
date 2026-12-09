import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const kitDir = path.resolve(import.meta.dirname, "../../shared/hot-tracker-kit");
const coreSrc = fs.readFileSync(path.join(kitDir, "core.ts"), "utf8");
const uiSrc = fs.readFileSync(path.join(kitDir, "web/ui.tsx"), "utf8");
const facesSrc = fs.readFileSync(path.join(kitDir, "web/SourceFaces.tsx"), "utf8");
const taxStd = fs.readFileSync(path.join(kitDir, "TAXONOMY-STANDARD.md"), "utf8");

test("hot-tracker-kit places all TSX components under web/ so Tailwind @source modules/*/{web.tsx,web/**} always scans them", () => {
  assert.equal(fs.existsSync(path.join(kitDir, "ui.tsx")), false, "ui.tsx must NOT sit outside web/");
  assert.equal(fs.existsSync(path.join(kitDir, "web/ui.tsx")), true);
  assert.equal(fs.existsSync(path.join(kitDir, "web/SourceFaces.tsx")), true);
});

test("hot-tracker-kit exports canonical 6-section primitives, SourceFaces, and SourceFace type", () => {
  for (const sym of [
    "export function TrackerHeader",
    "export function StageKpiGrid",
    "export function LandscapeStrip",
    "export function FilterPopover",
    "export function ProgressTrackBar",
    "export function ComplianceChipStrip",
    "export function TrackerFooter",
  ]) {
    assert.ok(uiSrc.includes(sym), `missing ${sym} in web/ui.tsx`);
  }
  assert.ok(uiSrc.includes("sm:grid-cols-4"), "StageKpiGrid must render 4 columns in 1 row on sm+");
  assert.ok(facesSrc.includes("export function SourceFaces"), "missing SourceFaces export");
  assert.ok(facesSrc.includes("size = 18"), "SourceFaces default size must be unified to 18px");
  assert.ok(coreSrc.includes("export type SourceFace"), "missing SourceFace type in core.ts");
  assert.ok(coreSrc.includes("export function rankSourceFaces"), "missing rankSourceFaces helper in core.ts");
});

test("TAXONOMY-STANDARD documents archival, faceted, and upstream AIHOT governance", () => {
  assert.ok(taxStd.includes("档案学"), "missing archival science grounding");
  assert.ok(taxStd.includes("上游 AIHOT"), "missing upstream AIHOT alignment");
});
