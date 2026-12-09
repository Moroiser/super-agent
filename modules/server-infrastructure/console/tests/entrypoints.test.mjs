import test from "node:test";
import assert from "node:assert/strict";
import { projectEntrypoints } from "../server/entrypoints.js";

test("projects explicit instance configuration without a fixed registry path", () => {
  const result = projectEntrypoints(
    { entries: [{id:"alpha", url:"https://example.test/"}, {id:"beta", available:false, url:"https://example.test/b"}, {id:"gamma"}] },
    { projects:[{id:"alpha", label:"Alpha"}] },
    "2026-12-08T00:00:00Z",
  );
  assert.deepEqual(result, {schema_version:1, generated_at:"2026-12-08T00:00:00Z", entries:[
    {id:"alpha", url:"https://example.test/", label:"Alpha", available:true},
    {id:"beta", url:"https://example.test/b", label:"beta", available:false},
    {id:"gamma", label:"gamma", available:false},
  ]});
});
test("handles an empty registry without inventing entries", () => {
  assert.deepEqual(projectEntrypoints({}, {}, "now").entries, []);
});
