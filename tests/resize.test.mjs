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

const { oriented, coverScale, centeredCrop, dragCrop, turnCrop, flipCrop, outputSize, applyLook } =
  createRequire(import.meta.url)("../resize.js");

const bounds = { width: 1000, height: 800 };
const crop = { x: 100, y: 100, width: 400, height: 200 };

test("quarter turns swap the sides", () => {
  assert.deepEqual(oriented(400, 300, 0), { width: 400, height: 300 });
  assert.deepEqual(oriented(400, 300, 1), { width: 300, height: 400 });
  assert.deepEqual(oriented(400, 300, 3), { width: 300, height: 400 });
});
test("straightening zooms just enough to hide the corners", () => {
  assert.equal(coverScale(400, 300, 0), 1);
  assert.ok(Math.abs(coverScale(100, 100, 45) - Math.SQRT2) < 1e-9);
  assert.equal(coverScale(400, 300, -10), coverScale(400, 300, 10));
});
test("a shape preset takes the largest centered crop", () => {
  assert.deepEqual(centeredCrop(1000, 800, 1), { x: 100, y: 0, width: 800, height: 800 });
  assert.deepEqual(centeredCrop(1000, 800, 2), { x: 0, y: 150, width: 1000, height: 500 });
  assert.deepEqual(centeredCrop(1000, 800, 0), { x: 0, y: 0, width: 1000, height: 800 });
});
test("moving the crop stops at the edges", () => {
  assert.deepEqual(dragCrop(crop, "move", -500, 5000, bounds, 0), { x: 0, y: 600, width: 400, height: 200 });
});
test("a corner resizes freely and stays inside", () => {
  assert.deepEqual(dragCrop(crop, "se", 5000, 50, bounds, 0), { x: 100, y: 100, width: 900, height: 250 });
  assert.deepEqual(dragCrop(crop, "nw", 50, 50, bounds, 0), { x: 150, y: 150, width: 350, height: 150 });
});
test("a crop never collapses or flips over", () => {
  assert.deepEqual(dragCrop(crop, "e", -5000, 0, bounds, 0), { x: 100, y: 100, width: 16, height: 200 });
});
test("a locked shape holds from every handle, inside the picture", () => {
  for (const handle of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
    for (const [dx, dy] of [[5000, 5000], [-5000, -5000], [30, -20]]) {
      const c = dragCrop(crop, handle, dx, dy, bounds, 2);
      assert.ok(Math.abs(c.width / c.height - 2) < 1e-6, `${handle} shape`);
      assert.ok(c.x >= -1e-6 && c.y >= -1e-6 && c.x + c.width <= 1000.000001 && c.y + c.height <= 800.000001, `${handle} inside`);
      assert.ok(c.width >= 16 && c.height >= 8, `${handle} size`);
    }
  }
});
test("the crop follows the picture when turned or flipped", () => {
  assert.deepEqual(turnCrop(crop, bounds, 1), { x: 500, y: 100, width: 200, height: 400 });
  assert.deepEqual(turnCrop(turnCrop(crop, bounds, 1), { width: 800, height: 1000 }, -1), crop);
  assert.deepEqual(flipCrop(crop, bounds, "x"), { ...crop, x: 500 });
  assert.deepEqual(flipCrop(crop, bounds, "y"), { ...crop, y: 500 });
});
test("output size: exact, one side, longest side, or as cropped", () => {
  assert.deepEqual(outputSize(crop, { width: 1080, height: 540 }), { width: 1080, height: 540 });
  assert.deepEqual(outputSize(crop, { width: 200 }), { width: 200, height: 100 });
  assert.deepEqual(outputSize(crop, { height: 400 }), { width: 800, height: 400 });
  assert.deepEqual(outputSize(crop, { longest: 100 }), { width: 100, height: 50 });
  assert.deepEqual(outputSize(crop, { longest: 5000 }), { width: 400, height: 200 });
  assert.deepEqual(outputSize(crop, {}), { width: 400, height: 200 });
});
test("looks recolor pixels and leave transparency alone", () => {
  const pixels = new Uint8ClampedArray([200, 100, 50, 128]);
  applyLook(pixels, "original");
  assert.deepEqual([...pixels], [200, 100, 50, 128]);
  applyLook(pixels, "mono");
  assert.equal(pixels[0], pixels[1]);
  assert.equal(pixels[1], pixels[2]);
  assert.equal(pixels[3], 128);
});
