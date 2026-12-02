(function (root) {
  const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

  function fit(width, height, maxWidth, maxHeight) {
    const scale = Math.min(1, maxWidth > 0 ? maxWidth / width : 1, maxHeight > 0 ? maxHeight / height : 1);
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
  }

  function outputName(name, width, height, type) {
    return `${name.replace(/\.[^.]+$/, "")}-${width}x${height}.${EXTENSIONS[type]}`;
  }

  const api = { fit, outputName };
  if (typeof module !== "undefined") module.exports = api;
  else root.Resize = api;
})(this);
