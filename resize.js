// Pure geometry and pixel math, shared by the editor and the tests.
(function (root) {
  const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const MIN = 16;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function fit(width, height, maxWidth, maxHeight) {
    const scale = Math.min(1, maxWidth > 0 ? maxWidth / width : 1, maxHeight > 0 ? maxHeight / height : 1);
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
  }

  function outputName(name, width, height, type) {
    return `${name.replace(/\.[^.]+$/, "")}-${width}x${height}.${EXTENSIONS[type]}`;
  }

  function oriented(width, height, turns) {
    return turns % 2 ? { width: height, height: width } : { width, height };
  }

  // Zoom needed so a picture tilted by `degrees` still fills its own frame.
  function coverScale(width, height, degrees) {
    const angle = Math.abs((degrees * Math.PI) / 180);
    return Math.cos(angle) + Math.sin(angle) * Math.max(width / height, height / width);
  }

  // Largest centered crop with the given width/height ratio (0 = whole picture).
  function centeredCrop(width, height, ratio) {
    const w = ratio ? Math.min(width, height * ratio) : width;
    const h = ratio ? w / ratio : height;
    return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
  }

  // handle: "move", or any combination of n/s and e/w.
  function dragCrop(crop, handle, dx, dy, bounds, ratio) {
    if (handle === "move") {
      return { ...crop, x: clamp(crop.x + dx, 0, bounds.width - crop.width), y: clamp(crop.y + dy, 0, bounds.height - crop.height) };
    }
    const [n, s, e, w] = ["n", "s", "e", "w"].map((side) => handle.includes(side));
    const right = crop.x + crop.width;
    const bottom = crop.y + crop.height;
    if (!ratio) {
      const left = w ? clamp(crop.x + dx, 0, right - MIN) : crop.x;
      const top = n ? clamp(crop.y + dy, 0, bottom - MIN) : crop.y;
      const newRight = e ? clamp(right + dx, crop.x + MIN, bounds.width) : right;
      const newBottom = s ? clamp(bottom + dy, crop.y + MIN, bounds.height) : bottom;
      return { x: left, y: top, width: newRight - left, height: newBottom - top };
    }
    // Locked shape: the opposite side (or the center line) stays put.
    const centerX = crop.x + crop.width / 2;
    const centerY = crop.y + crop.height / 2;
    const fromX = e ? crop.width + dx : w ? crop.width - dx : null;
    const fromY = s ? (crop.height + dy) * ratio : n ? (crop.height - dy) * ratio : null;
    let wanted = fromX ?? fromY;
    if (fromX !== null && fromY !== null && Math.abs(fromY - crop.width) > Math.abs(fromX - crop.width)) wanted = fromY;
    const roomX = e ? bounds.width - crop.x : w ? right : 2 * Math.min(centerX, bounds.width - centerX);
    const roomY = s ? bounds.height - crop.y : n ? bottom : 2 * Math.min(centerY, bounds.height - centerY);
    const most = Math.min(roomX, roomY * ratio);
    const width = clamp(wanted, Math.min(MIN * Math.max(1, ratio), most), most);
    const height = width / ratio;
    return {
      x: e ? crop.x : w ? right - width : centerX - width / 2,
      y: s ? crop.y : n ? bottom - height : centerY - height / 2,
      width,
      height,
    };
  }

  // direction: 1 clockwise, -1 counterclockwise. bounds are those before the turn.
  function turnCrop(crop, bounds, direction) {
    const size = { width: crop.height, height: crop.width };
    return direction > 0
      ? { x: bounds.height - crop.y - crop.height, y: crop.x, ...size }
      : { x: crop.y, y: bounds.width - crop.x - crop.width, ...size };
  }

  function flipCrop(crop, bounds, axis) {
    return axis === "x" ? { ...crop, x: bounds.width - crop.x - crop.width } : { ...crop, y: bounds.height - crop.y - crop.height };
  }

  // size: {width,height} exact, one of them proportional, {longest} shrink only, {} as cropped.
  function outputSize(crop, size) {
    const round = (value) => Math.max(1, Math.round(value));
    if (size.longest) return fit(crop.width, crop.height, size.longest, size.longest);
    if (size.width && size.height) return { width: round(size.width), height: round(size.height) };
    const scale = size.width ? size.width / crop.width : size.height ? size.height / crop.height : 1;
    return { width: round(crop.width * scale), height: round(crop.height * scale) };
  }

  const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
  const LOOKS = {
    original: null,
    punchy: (r, g, b) => {
      const gray = luma(r, g, b);
      return [r, g, b].map((v) => (gray + (v - gray) * 1.35 - 128) * 1.12 + 128);
    },
    mono: (r, g, b) => Array(3).fill(luma(r, g, b)),
    vintage: (r, g, b) => [0.9 * r + 0.18 * g + 22, 0.82 * g + 0.12 * r + 18, 0.68 * b + 0.12 * g + 20],
    warm: (r, g, b) => [r * 1.1 + 6, g * 1.02, b * 0.88],
    cool: (r, g, b) => [r * 0.9, g * 1.01, b * 1.12 + 6],
  };

  function applyLook(data, name) {
    const look = LOOKS[name];
    if (!look) return;
    for (let i = 0; i < data.length; i += 4) [data[i], data[i + 1], data[i + 2]] = look(data[i], data[i + 1], data[i + 2]);
  }

  const api = { fit, outputName, oriented, coverScale, centeredCrop, dragCrop, turnCrop, flipCrop, outputSize, applyLook, LOOKS };
  if (typeof module !== "undefined") module.exports = api;
  else root.Resize = api;
})(this);
