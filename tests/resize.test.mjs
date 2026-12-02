import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { fit, outputName } = createRequire(import.meta.url)("../resize.js");

test("shrinks to fit the box, keeping proportions", () => {
  assert.deepEqual(fit(4000, 3000, 1000, 1000), { width: 1000, height: 750 });
  assert.deepEqual(fit(3000, 4000, 1000, 1000), { width: 750, height: 1000 });
});
test("never enlarges", () => {
  assert.deepEqual(fit(200, 100, 1000, 1000), { width: 200, height: 100 });
});
test("a blank limit means no limit", () => {
  assert.deepEqual(fit(4000, 3000, 2000, 0), { width: 2000, height: 1500 });
  assert.deepEqual(fit(4000, 3000, 0, 0), { width: 4000, height: 3000 });
});
test("never rounds down to zero", () => {
  assert.deepEqual(fit(10000, 1, 100, 100), { width: 100, height: 1 });
});
test("names the output after size and format", () => {
  assert.equal(outputName("My.photo.HEIC", 800, 600, "image/jpeg"), "My.photo-800x600.jpg");
  assert.equal(outputName("scan", 10, 20, "image/webp"), "scan-10x20.webp");
});
