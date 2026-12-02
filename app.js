const $ = (id) => document.getElementById(id);
const urls = [];
let files = [];
let run = 0;

const size = (bytes) => (bytes < 1048576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

async function convert(file, options) {
  const bitmap = await createImageBitmap(file);
  const { width, height } = Resize.fit(bitmap.width, bitmap.height, options.maxWidth, options.maxHeight);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (options.type === "image/jpeg") {
    context.fillStyle = "#fff"; // JPEG has no transparency
    context.fillRect(0, 0, width, height);
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, options.type, options.quality));
  if (!blob || blob.type !== options.type) throw new Error("This browser cannot save that format.");
  return { blob, width, height };
}

async function render() {
  const current = ++run;
  urls.splice(0).forEach(URL.revokeObjectURL);
  $("results").replaceChildren();
  const options = {
    maxWidth: Number($("max-width").value),
    maxHeight: Number($("max-height").value),
    type: $("format").value,
    quality: Number($("quality").value) / 100,
  };
  for (const file of files) {
    const item = document.createElement("li");
    try {
      const { blob, width, height } = await convert(file, options);
      if (current !== run) return;
      const url = URL.createObjectURL(blob);
      urls.push(url);
      const image = new Image();
      image.src = url;
      image.alt = "";
      const text = document.createElement("p");
      text.textContent = `${file.name}: ${size(file.size)} → ${width}×${height}, ${size(blob.size)}`;
      const link = document.createElement("a");
      link.href = url;
      link.download = Resize.outputName(file.name, width, height, options.type);
      link.textContent = "Download";
      item.append(image, text, link);
    } catch (error) {
      if (current !== run) return;
      item.className = "failed";
      item.textContent = `${file.name}: could not convert. ${error.message}`;
    }
    $("results").append(item);
  }
}

function choose(list) {
  files = [...list];
  render();
}

$("files").addEventListener("change", (event) => choose(event.target.files));
for (const id of ["max-width", "max-height", "format", "quality"]) $(id).addEventListener("change", render);
$("quality").addEventListener("input", () => ($("quality-value").textContent = $("quality").value));
for (const name of ["dragover", "drop"]) {
  document.addEventListener(name, (event) => {
    event.preventDefault();
    if (name === "drop" && event.dataTransfer.files.length) choose(event.dataTransfer.files);
  });
}
