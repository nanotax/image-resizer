// Icons mode: turns the cropped picture into packs of standard icons.
const studio = (() => {
  const chosen = new Set(["web", "apple", "play"]);
  const options = () => ({
    mode: document.querySelector('input[name="placing"]:checked').value,
    margin: Number($("margin").value) / 100,
    transparent: $("transparent").checked,
    color: $("color").value,
  });

  function canvasOf(width, height) {
    return Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
  }

  // The cropped picture at its own resolution (capped), look applied, transparency kept.
  const master = (limit = 3000) => render(current, "image/png", Resize.fit(current.crop.width, current.crop.height, limit, limit));

  // Halve repeatedly before the final draw, so tiny icons stay crisp.
  function shrunk(source, width, height) {
    while (source.width > width * 2 && source.height > height * 2) {
      const half = canvasOf(source.width / 2, source.height / 2);
      const context = half.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(source, 0, 0, half.width, half.height);
      source = half;
    }
    return source;
  }

  function draw(spec, source, choice) {
    const size = spec.longest ? Resize.fit(source.width, source.height, spec.longest, spec.longest) : spec;
    const canvas = canvasOf(size.width, size.height);
    const context = canvas.getContext("2d");
    if (spec.opaque || (!choice.transparent && !spec.clear)) {
      context.fillStyle = choice.transparent ? "#ffffff" : choice.color;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    const content = spec.longest ? 1 : spec.content * (1 - 2 * choice.margin);
    const at = Icons.place(source.width, source.height, canvas.width, canvas.height, spec.mode || (spec.longest ? "fit" : choice.mode), content);
    context.beginPath();
    context.rect((canvas.width * (1 - content)) / 2, (canvas.height * (1 - content)) / 2, canvas.width * content, canvas.height * content);
    context.clip();
    context.imageSmoothingQuality = "high";
    context.drawImage(shrunk(source, at.width, at.height), at.x, at.y, at.width, at.height);
    return canvas;
  }

  async function bytesOf(spec, canvas) {
    if (spec.opaque && spec.path.endsWith(".png")) {
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      return Icons.rgbPng(data, canvas.width, canvas.height);
    }
    const type = spec.path.endsWith(".jpg") ? "image/jpeg" : "image/png";
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.92));
    if (!blob) throw new Error("This browser could not create the images.");
    const data = new Uint8Array(await blob.arrayBuffer());
    return spec.dpi ? Icons.withDpi(data, spec.dpi) : data;
  }

  // Logo sizes bigger than the picture would only be blurry copies, so leave them out.
  const wanted = (source) => Icons.plan([...chosen]).filter((spec) =>
    !spec.longest || spec.dpi || spec.longest <= 300 || spec.longest <= Math.max(source.width, source.height));

  async function pack() {
    const choice = options();
    const source = master();
    const files = [];
    for (const spec of wanted(source)) files.push({ name: spec.path, data: await bytesOf(spec, draw(spec, source, choice)) });
    if (chosen.has("web")) {
      const icons = [16, 32, 48].map((size) => ({ size, data: files.find((f) => f.name === `web/favicon-${size}x${size}.png`).data }));
      const text = (s) => new TextEncoder().encode(s);
      files.push({ name: "web/favicon.ico", data: Icons.ico(icons) }, { name: "web/site.webmanifest", data: text(Icons.manifest) }, { name: "web/snippet.html", data: text(Icons.snippet) });
    }
    return files;
  }

  async function download() {
    const button = $("make");
    button.disabled = true;
    $("icon-status").textContent = "Making your icons…";
    try {
      const name = `${current.name.replace(/\.[^.]+$/, "")}-icons.zip`;
      const files = await pack();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([Icons.zip(files)], { type: "application/zip" }));
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      const play = files.find((f) => f.name === "google-play/play-icon-512.png");
      $("icon-status").textContent = `${files.length} files saved in ${name}.` +
        (play && play.data.length > 1048576 ? " The Google Play icon is over its 1 MB limit; try a simpler picture." : "");
    } catch (error) {
      $("icon-status").textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  let timer;
  function preview() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const choice = options();
      const source = master(512);
      const show = (id, spec) => {
        const canvas = draw(spec, source, choice);
        const target = $(id);
        Object.assign(target, { width: canvas.width, height: canvas.height });
        target.getContext("2d").drawImage(canvas, 0, 0);
      };
      show("see-app", { width: 180, height: 180, content: 1, opaque: true });
      show("see-round", { width: 180, height: 180, content: 0.8 / Math.SQRT2, opaque: true });
      show("see-tab", { width: 32, height: 32, content: 1 });
      const longest = Math.round(Math.max(current.crop.width, current.crop.height));
      $("icon-warning").textContent = longest < 1024 ? `The cropped area is only ${longest} px, so large icons may look soft. 1024 px or more is best.` : "";
      const count = wanted(master()).length + (chosen.has("web") ? 3 : 0);
      $("make").textContent = count ? `Download ${count} files (.zip)` : "Pick at least one pack";
      $("make").disabled = !count;
    }, 250);
  }

  let saved;
  function setMode(mode) {
    if (document.body.dataset.mode === mode) return;
    if (mode === "icons") {
      saved = { sizeId: settings.sizeId, size: settings.size };
      Object.assign(settings, { sizeId: "crop", size: {} });
    } else if (saved) Object.assign(settings, saved);
    document.body.dataset.mode = mode;
    press("modes", mode);
    $("icon-status").textContent = "";
    refresh();
  }

  for (const [id, set] of Object.entries(Icons.SETS)) {
    const box = Object.assign(document.createElement("input"), { type: "checkbox", checked: chosen.has(id), value: id });
    const label = document.createElement("label");
    label.append(box, tag("b", set.name), tag("small", set.note));
    box.addEventListener("change", () => {
      chosen[box.checked ? "add" : "delete"](id);
      $("icon-status").textContent = "";
      preview();
    });
    $("packs").append(label);
  }
  for (const button of $("modes").children) button.addEventListener("click", () => setMode(button.dataset.value));
  for (const control of document.querySelectorAll("#icon-options input")) control.addEventListener("input", preview);
  $("color").addEventListener("input", () => {
    $("transparent").checked = false;
    preview();
  });
  $("make").addEventListener("click", download);
  document.body.dataset.mode = "resize";

  return { preview, pack };
})();
