const $ = (id) => document.getElementById(id);

const SIZES = [
  { id: "crop", name: "As cropped", note: "full detail", size: {} },
  { id: "square", name: "Square post", note: "1080×1080", size: { width: 1080, height: 1080 } },
  { id: "portrait", name: "Portrait post", note: "1080×1350", size: { width: 1080, height: 1350 } },
  { id: "story", name: "Story / Reel", note: "1080×1920", size: { width: 1080, height: 1920 } },
  { id: "thumb", name: "Video cover", note: "1280×720", size: { width: 1280, height: 720 } },
  { id: "hd", name: "Wallpaper", note: "1920×1080", size: { width: 1920, height: 1080 } },
  { id: "banner", name: "Banner", note: "1500×500", size: { width: 1500, height: 500 } },
  { id: "avatar", name: "Avatar", note: "400×400", size: { width: 400, height: 400 } },
  { id: "web", name: "Web page", note: "1600 long side", size: { longest: 1600 } },
  { id: "email", name: "Email", note: "800 long side", size: { longest: 800 } },
];
const SHAPES = [["Free", 0], ["Original", "original"], ["1:1", 1], ["4:5", 4 / 5], ["3:2", 3 / 2], ["16:9", 16 / 9], ["9:16", 9 / 16]];

const items = [];
let current = null;
const settings = { sizeId: "crop", size: {}, shape: 0, look: "original" };

const bounds = (item) => Resize.oriented(item.bitmap.width, item.bitmap.height, item.turns);
function lockFor(item) {
  if (settings.size.width && settings.size.height) return settings.size.width / settings.size.height;
  if (settings.shape === "original") return bounds(item).width / bounds(item).height;
  return settings.shape;
}

// Re-center the crop when it no longer matches the locked shape.
function conform(item) {
  const ratio = lockFor(item);
  if (ratio && Math.abs(item.crop.width / item.crop.height - ratio) > 0.001) {
    const { width, height } = bounds(item);
    item.crop = Resize.centeredCrop(width, height, ratio);
  }
}

// Draw the turned, flipped and straightened picture in "oriented" coordinates.
function paint(context, item) {
  const { width, height } = bounds(item);
  const zoom = Resize.coverScale(width, height, item.angle);
  context.translate(width / 2, height / 2);
  context.rotate((item.angle * Math.PI) / 180);
  context.scale(zoom * (item.flipX ? -1 : 1), zoom * (item.flipY ? -1 : 1));
  context.rotate((item.turns * Math.PI) / 2);
  context.drawImage(item.bitmap, -item.bitmap.width / 2, -item.bitmap.height / 2);
}

function recolor(context, width, height, look) {
  if (look === "original") return;
  const pixels = context.getImageData(0, 0, width, height);
  Resize.applyLook(pixels.data, look);
  context.putImageData(pixels, 0, 0);
}

function drawStage() {
  const { width, height } = bounds(current);
  const scale = Math.min(1, 1100 / Math.max(width, height));
  const canvas = $("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.save();
  context.scale(canvas.width / width, canvas.height / height);
  paint(context, current);
  context.restore();
  recolor(context, canvas.width, canvas.height, settings.look);
}

function drawCrop() {
  const { width, height } = bounds(current);
  const { x, y, width: w, height: h } = current.crop;
  Object.assign($("crop").style, {
    left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%`,
    width: `${(w / width) * 100}%`, height: `${(h / height) * 100}%`,
  });
  describe();
}

function render(item, type, size = Resize.outputSize(item.crop, settings.size)) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, size);
  const context = canvas.getContext("2d", { willReadFrequently: settings.look !== "original" });
  if (type === "image/jpeg") {
    context.fillStyle = "#fff"; // JPEG has no transparency
    context.fillRect(0, 0, size.width, size.height);
  }
  context.imageSmoothingQuality = "high";
  context.save();
  context.scale(size.width / item.crop.width, size.height / item.crop.height);
  context.translate(-item.crop.x, -item.crop.y);
  paint(context, item);
  context.restore();
  recolor(context, size.width, size.height, settings.look);
  return canvas;
}

async function encode(item) {
  const type = $("format").value;
  const canvas = render(item, type);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, Number($("quality").value) / 100));
  if (!blob || blob.type !== type) throw new Error("This browser cannot save that format or size.");
  return { blob, name: Resize.outputName(item.name, canvas.width, canvas.height, type) };
}

const bytes = (n) => (n < 1048576 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
let timer;
let estimate = 0;
function describe() {
  if (document.body.dataset.mode === "icons") return studio.preview();
  const item = current;
  const size = Resize.outputSize(item.crop, settings.size);
  const enlarged = size.width > item.crop.width * 1.01 || size.height > item.crop.height * 1.01;
  const text = `${size.width} × ${size.height}`;
  $("result").textContent = text;
  $("warning").textContent = enlarged ? "Larger than the cropped area, so it may look soft." : "";
  clearTimeout(timer);
  const ticket = ++estimate;
  timer = setTimeout(async () => {
    try {
      const { blob } = await encode(item);
      if (ticket === estimate) $("result").textContent = `${text} · ${bytes(blob.size)}`;
    } catch (error) {
      if (ticket === estimate) $("warning").textContent = error.message;
    }
  }, 300);
}

function press(container, value) {
  for (const button of $(container).children) button.setAttribute("aria-pressed", String(button.dataset.value === String(value)));
}

function refresh() {
  if (!current) return;
  conform(current);
  press("sizes", settings.sizeId);
  press("shapes", settings.size.width && settings.size.height ? "none" : settings.shape);
  press("looks", settings.look);
  $("angle").value = current.angle;
  $("angle-value").textContent = `${current.angle}°`;
  drawStage();
  drawCrop();
}

function select(item) {
  current = item;
  for (const entry of items) entry.button.setAttribute("aria-pressed", String(entry === item));
  refresh();
}

async function add(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    $("problem").textContent = `Could not open ${file.name}. Try a JPEG, PNG or WebP picture.`;
    return;
  }
  const item = { name: file.name, bitmap };
  reset(item);
  const preview = document.createElement("canvas");
  Object.assign(preview, Resize.fit(bitmap.width, bitmap.height, 96, 96));
  preview.getContext("2d").drawImage(bitmap, 0, 0, preview.width, preview.height);
  item.button = document.createElement("button");
  item.button.type = "button";
  item.button.title = file.name;
  item.button.append(preview);
  item.button.addEventListener("click", () => select(item));
  items.push(item);
  $("strip").insertBefore(item.button, $("more"));
  document.body.classList.add("editing");
  $("download-all").hidden = items.length < 2;
  return item;
}

async function open(files) {
  $("problem").textContent = "";
  let first;
  for (const file of files) {
    const item = await add(file);
    first ??= item;
  }
  if (first) select(first);
}

function reset(item) {
  Object.assign(item, { turns: 0, flipX: false, flipY: false, angle: 0 });
  item.crop = Resize.centeredCrop(item.bitmap.width, item.bitmap.height, 0);
}

function turn(direction) {
  current.crop = Resize.turnCrop(current.crop, bounds(current), direction);
  current.turns = (current.turns + direction + 4) % 4;
  [current.flipX, current.flipY] = [current.flipY, current.flipX];
  refresh();
}

function flip(axis) {
  current.crop = Resize.flipCrop(current.crop, bounds(current), axis);
  const key = axis === "x" ? "flipX" : "flipY";
  current[key] = !current[key];
  current.angle = -current.angle;
  refresh();
}

async function save(item) {
  try {
    const { blob, name } = await encode(item);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  } catch (error) {
    $("warning").textContent = error.message;
  }
}

function chip(container, value, onClick, ...children) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.value = value;
  button.append(...children);
  button.addEventListener("click", onClick);
  $(container).append(button);
}
const tag = (name, text, className = "") => Object.assign(document.createElement(name), { textContent: text, className });

function customSize() {
  const width = Math.min(12000, Number($("width").value) || 0);
  const height = Math.min(12000, Number($("height").value) || 0);
  settings.sizeId = width || height ? "custom" : "crop";
  settings.size = { ...(width && { width }), ...(height && { height }) };
  refresh();
}

for (const preset of SIZES) {
  const shape = tag("i", "");
  const { width = 4, height = 3 } = preset.size;
  shape.style.aspectRatio = `${width} / ${height}`;
  chip("sizes", preset.id, () => {
    Object.assign(settings, { sizeId: preset.id, size: preset.size });
    $("width").value = $("height").value = "";
    refresh();
  }, shape, tag("b", preset.name), tag("small", preset.note));
}
for (const [name, ratio] of SHAPES) {
  chip("shapes", ratio, () => {
    if (settings.size.width || settings.size.height) {
      Object.assign(settings, { sizeId: "crop", size: {} });
      $("width").value = $("height").value = "";
    }
    settings.shape = ratio;
    const { width, height } = bounds(current);
    current.crop = Resize.centeredCrop(width, height, lockFor(current));
    refresh();
  }, name);
}
for (const look of Object.keys(Resize.LOOKS)) {
  chip("looks", look, () => {
    settings.look = look;
    refresh();
  }, look[0].toUpperCase() + look.slice(1));
}

$("width").addEventListener("change", customSize);
$("height").addEventListener("change", customSize);
$("left").addEventListener("click", () => turn(-1));
$("right").addEventListener("click", () => turn(1));
$("mirror").addEventListener("click", () => flip("x"));
$("upside").addEventListener("click", () => flip("y"));
$("reset").addEventListener("click", () => {
  reset(current);
  Object.assign(settings, { sizeId: "crop", size: {}, shape: 0, look: "original" });
  $("width").value = $("height").value = "";
  refresh();
});
$("angle").addEventListener("input", () => {
  current.angle = Number($("angle").value);
  $("angle-value").textContent = `${current.angle}°`;
  drawStage();
  describe();
});
$("angle").addEventListener("dblclick", () => {
  current.angle = 0;
  refresh();
});
$("format").addEventListener("change", describe);
$("quality").addEventListener("input", () => {
  $("quality-value").textContent = $("quality").value;
  describe();
});
$("download").addEventListener("click", () => save(current));
$("download-all").addEventListener("click", async () => {
  for (const item of items) {
    conform(item);
    await save(item);
  }
});

let drag = null;
$("crop").addEventListener("pointerdown", (event) => {
  drag = { x: event.clientX, y: event.clientY, crop: current.crop, handle: event.target.dataset.handle || "move" };
  $("crop").setPointerCapture(event.pointerId);
  event.preventDefault();
});
$("crop").addEventListener("pointermove", (event) => {
  if (!drag) return;
  const size = bounds(current);
  const scale = size.width / $("canvas").clientWidth;
  current.crop = Resize.dragCrop(drag.crop, drag.handle, (event.clientX - drag.x) * scale, (event.clientY - drag.y) * scale, size, lockFor(current));
  drawCrop();
});
for (const name of ["pointerup", "pointercancel"]) $("crop").addEventListener(name, () => (drag = null));
$("crop").addEventListener("keydown", (event) => {
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!move) return;
  event.preventDefault();
  const size = bounds(current);
  const step = Math.max(size.width, size.height) * (event.shiftKey ? 0.05 : 0.005);
  current.crop = Resize.dragCrop(current.crop, "move", move[0] * step, move[1] * step, size, 0);
  drawCrop();
});

for (const id of ["files", "add-files"]) {
  $(id).addEventListener("change", (event) => {
    open([...event.target.files]);
    event.target.value = "";
  });
}
for (const name of ["dragover", "drop"]) {
  document.addEventListener(name, (event) => {
    event.preventDefault();
    if (name === "drop" && event.dataTransfer.files.length) open([...event.dataTransfer.files]);
  });
}
document.addEventListener("paste", (event) => {
  if (event.clipboardData.files.length) open([...event.clipboardData.files]);
});
$("sample").addEventListener("click", () => {
  const canvas = Object.assign(document.createElement("canvas"), { width: 2400, height: 1600 });
  const context = canvas.getContext("2d");
  const sky = context.createLinearGradient(0, 0, 0, 1600);
  sky.addColorStop(0, "#1f3a5f");
  sky.addColorStop(1, "#f2b880");
  context.fillStyle = sky;
  context.fillRect(0, 0, 2400, 1600);
  for (const [x, y, r, color] of [[1700, 520, 260, "#f6e3b4"], [500, 1750, 900, "#2f5d50"], [1800, 1900, 1000, "#c8341c"], [1100, 2050, 850, "#1d1b18"]]) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }
  canvas.toBlob((blob) => open([new File([blob], "sample.png", { type: "image/png" })]));
});
