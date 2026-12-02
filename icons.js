// Icon pack recipes and the small file writers they need (PNG, ICO, ZIP).
(function (root) {
  const CRC = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(bytes) {
    let c = 0xffffffff;
    for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function join(parts) {
    const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }

  // fields: [byteCount, value] pairs.
  function record(fields, littleEndian = true) {
    const out = new Uint8Array(fields.reduce((sum, [n]) => sum + n, 0));
    const view = new DataView(out.buffer);
    let at = 0;
    for (const [n, value] of fields) {
      if (n === 1) view.setUint8(at, value);
      else if (n === 2) view.setUint16(at, value, littleEndian);
      else view.setUint32(at, value, littleEndian);
      at += n;
    }
    return out;
  }

  const ascii = (s) => new TextEncoder().encode(s);

  // Uncompressed ZIP: PNG and JPEG are already compressed.
  function zip(files) {
    const body = [];
    const directory = [];
    let offset = 0;
    for (const { name, data } of files) {
      const label = ascii(name);
      const shared = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc32(data)], [4, data.length], [4, data.length], [2, label.length], [2, 0]];
      const local = join([record([[4, 0x04034b50], ...shared]), label, data]);
      directory.push(join([record([[4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), label]));
      body.push(local);
      offset += local.length;
    }
    const index = join(directory);
    const end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, index.length], [4, offset], [2, 0]]);
    return join([...body, index, end]);
  }

  // ICO container holding PNG images.
  function ico(images) {
    let offset = 6 + 16 * images.length;
    const entries = images.map(({ size, data }) => {
      const entry = record([[1, size % 256], [1, size % 256], [1, 0], [1, 0], [2, 1], [2, 32], [4, data.length], [4, offset]]);
      offset += data.length;
      return entry;
    });
    return join([record([[2, 0], [2, 1], [2, images.length]]), ...entries, ...images.map((i) => i.data)]);
  }

  function chunk(type, data) {
    const body = join([ascii(type), data]);
    return join([record([[4, data.length]], false), body, record([[4, crc32(body)]], false)]);
  }

  // PNG without an alpha channel; canvas can only write PNGs that have one.
  async function rgbPng(rgba, width, height) {
    const rows = new Uint8Array((width * 3 + 1) * height);
    for (let y = 0, from = 0, to = 0; y < height; y++) {
      rows[to++] = 0;
      for (let x = 0; x < width; x++, from += 4) {
        rows[to++] = rgba[from];
        rows[to++] = rgba[from + 1];
        rows[to++] = rgba[from + 2];
      }
    }
    const stream = new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"));
    const packed = new Uint8Array(await new Response(stream).arrayBuffer());
    const header = record([[4, width], [4, height], [1, 8], [1, 2], [1, 0], [1, 0], [1, 0]], false);
    return join([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", packed), chunk("IEND", new Uint8Array(0))]);
  }

  function withDpi(png, dpi) {
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    const perMeter = Math.round(dpi / 0.0254);
    const parts = [png.subarray(0, 8)];
    for (let at = 8; at < png.length; ) {
      const end = at + 12 + view.getUint32(at);
      const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
      if (type !== "pHYs") parts.push(png.subarray(at, end));
      if (type === "IHDR") parts.push(chunk("pHYs", record([[4, perMeter], [4, perMeter], [1, 1]], false)));
      at = end;
    }
    return join(parts);
  }

  // Where a source picture lands on a target; content < 1 leaves a margin.
  function place(sourceWidth, sourceHeight, width, height, mode, content) {
    const pick = mode === "fill" ? Math.max : Math.min;
    const scale = pick((width * content) / sourceWidth, (height * content) / sourceHeight);
    const w = sourceWidth * scale;
    const h = sourceHeight * scale;
    return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
  }

  const square = (path, size, extra = {}) => ({ path, width: size, height: size, opaque: false, content: 1, ...extra });
  const SETS = {
    apple: {
      name: "Apple", note: "App Store and iOS",
      files: () => [1024, 180, 167, 152, 120, 87, 80, 60, 58, 40].map((s) => square(`apple/AppIcon-${s}.png`, s, { opaque: true })),
    },
    play: {
      name: "Google Play", note: "Store icon and feature graphic",
      files: () => [
        square("google-play/play-icon-512.png", 512),
        { path: "google-play/feature-graphic-1024x500.jpg", width: 1024, height: 500, opaque: true, content: 0.8, mode: "fit" },
      ],
    },
    android: {
      name: "Android app", note: "Launcher and adaptive layer",
      files: () => [
        ...Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }).map(([d, s]) => square(`android/mipmap-${d}/ic_launcher.png`, s)),
        square("android/ic_launcher_foreground-432.png", 432, { content: 66 / 108, clear: true }),
      ],
    },
    web: {
      name: "Website", note: "Favicon, touch and app icons",
      files: () => [
        ...[16, 32, 48].map((s) => square(`web/favicon-${s}x${s}.png`, s)),
        square("web/apple-touch-icon.png", 180, { opaque: true }),
        square("web/icon-192.png", 192),
        square("web/icon-512.png", 512),
        square("web/icon-maskable-512.png", 512, { opaque: true, content: 0.8 / Math.SQRT2 }),
      ],
    },
    chrome: {
      name: "Chrome extension", note: "16 to 128 px",
      files: () => [16, 32, 48, 128].map((s) => square(`chrome/icon${s}.png`, s)),
    },
    logos: {
      name: "Logos", note: "Web, social, email, print",
      files: () => [
        ...[2048, 1024, 512, 256].map((s) => ({ path: `logos/logo-${s}.png`, longest: s, opaque: false })),
        { path: "logos/logo-email-300.png", longest: 300, opaque: false },
        { path: "logos/logo-print-300dpi.png", longest: 3000, opaque: false, dpi: 300 },
        square("logos/social-avatar-800.png", 800, { opaque: true, content: 0.8 }),
      ],
    },
  };
  const plan = (ids) => ids.flatMap((id) => SETS[id].files());

  const manifest = JSON.stringify({
    icons: [
      { src: "icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, null, 2);
  const snippet = `<!-- Paste inside <head>. Put these files at the root of your site. -->
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon-32x32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
`;

  const api = { zip, ico, rgbPng, withDpi, place, plan, SETS, manifest, snippet };
  if (typeof module !== "undefined") module.exports = api;
  else root.Icons = api;
})(this);
