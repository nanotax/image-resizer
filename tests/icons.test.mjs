import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync, crc32 as nodeCrc } from "node:zlib";
const I = createRequire(import.meta.url)("../icons.js");

const text = (s) => new TextEncoder().encode(s);
const view = (bytes) => Buffer.from(bytes);
function chunks(png) {
  const b = view(png), list = [];
  for (let at = 8; at < b.length; ) {
    const length = b.readUInt32BE(at);
    const type = b.toString("ascii", at + 4, at + 8);
    assert.equal(b.readUInt32BE(at + 8 + length), nodeCrc(b.subarray(at + 4, at + 8 + length)), `${type} checksum`);
    list.push({ type, data: b.subarray(at + 8, at + 8 + length) });
    at += 12 + length;
  }
  return list;
}

test("the ZIP opens with the system unzip tool", () => {
  const dir = mkdtempSync(join(tmpdir(), "zip-"));
  try {
    const file = join(dir, "a.zip");
    writeFileSync(file, I.zip([{ name: "web/a.txt", data: text("hello") }, { name: "b.bin", data: new Uint8Array(70000).fill(7) }]));
    execFileSync("unzip", ["-tqq", file]);
    assert.equal(execFileSync("unzip", ["-p", file, "web/a.txt"]).toString(), "hello");
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("favicon.ico lists each size and points at its image", () => {
  const b = view(I.ico([{ size: 16, data: text("one") }, { size: 256, data: text("three") }]));
  assert.deepEqual([b.readUInt16LE(2), b.readUInt16LE(4), b[6], b[22]], [1, 2, 16, 0]);
  assert.equal(b.toString("ascii", b.readUInt32LE(18), b.readUInt32LE(18) + 3), "one");
  assert.equal(b.toString("ascii", b.readUInt32LE(34), b.readUInt32LE(34) + b.readUInt32LE(30)), "three");
});
test("opaque PNGs carry no alpha channel and keep their pixels", async () => {
  const png = await I.rgbPng(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]), 2, 1);
  const [header, data] = chunks(png);
  assert.deepEqual([header.data.readUInt32BE(0), header.data.readUInt32BE(4), header.data[8], header.data[9]], [2, 1, 8, 2]);
  assert.deepEqual([...inflateSync(data.data)], [0, 1, 2, 3, 4, 5, 6]);
});
test("print resolution is written once, as pixels per meter", async () => {
  const png = await I.rgbPng(new Uint8ClampedArray([1, 2, 3, 255]), 1, 1);
  const list = chunks(I.withDpi(I.withDpi(png, 72), 300));
  assert.deepEqual(list.map((c) => c.type), ["IHDR", "pHYs", "IDAT", "IEND"]);
  assert.deepEqual([list[1].data.readUInt32BE(0), list[1].data[8]], [11811, 1]);
});
test("fit keeps the whole picture, fill covers the square, margin shrinks", () => {
  assert.deepEqual(I.place(200, 100, 100, 100, "fit", 1), { x: 0, y: 25, width: 100, height: 50 });
  assert.deepEqual(I.place(200, 100, 100, 100, "fill", 1), { x: -50, y: 0, width: 200, height: 100 });
  assert.deepEqual(I.place(100, 100, 100, 100, "fit", 0.5), { x: 25, y: 25, width: 50, height: 50 });
});
test("each pack holds the required files", () => {
  const files = I.plan(["apple", "play", "android", "web", "chrome", "logos"]);
  const find = (path) => files.find((f) => f.path === path);
  assert.equal(new Set(files.map((f) => f.path)).size, files.length);
  assert.partialDeepStrictEqual(find("apple/AppIcon-1024.png"), { width: 1024, height: 1024, opaque: true });
  assert.partialDeepStrictEqual(find("google-play/play-icon-512.png"), { width: 512, opaque: false });
  assert.partialDeepStrictEqual(find("google-play/feature-graphic-1024x500.jpg"), { width: 1024, height: 500, opaque: true });
  assert.equal(find("android/ic_launcher_foreground-432.png").content, 66 / 108);
  assert.equal(find("android/mipmap-xxxhdpi/ic_launcher.png").width, 192);
  assert.ok(find("web/icon-maskable-512.png").content <= 0.8 / Math.SQRT2 + 1e-9);
  assert.equal(find("chrome/icon128.png").width, 128);
  assert.equal(find("logos/logo-print-300dpi.png").dpi, 300);
  assert.deepEqual(I.plan([]), []);
});
