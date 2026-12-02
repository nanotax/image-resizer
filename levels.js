// Beginner, Power and Expert: how many controls to show. Settings a level hides go back to defaults.
(() => {
  const PURPOSES = [
    { id: "crop", name: "Full size", note: "Just crop or turn" },
    { id: "web", name: "Smaller file", note: "For a website" },
    { id: "email", name: "Email", note: "Quick to send" },
    { id: "square", name: "Square post", note: "Instagram, Facebook" },
    { id: "story", name: "Story", note: "Full phone screen" },
    { id: "avatar", name: "Profile picture", note: "Small square" },
    { id: "icons", name: "App and website icons", note: "A ready-made ZIP of every size" },
  ];
  const click = (selector) => document.querySelector(selector).click();
  const chosen = () => (document.body.dataset.mode === "icons" ? "icons" : settings.sizeId);

  function choose(id) {
    if (id === "icons") return click('#modes [data-value="icons"]');
    click('#modes [data-value="resize"]');
    click(`#sizes [data-value="${id}"]`);
  }

  function hideExpert() {
    if (settings.sizeId === "custom") click('#sizes [data-value="crop"]');
    $("quality").value = $("quality-value").textContent = 85;
    $("margin").value = 0;
    $("transparent").checked = true;
  }

  function hidePower() {
    $("format").value = "image/jpeg";
    Object.assign(settings, { shape: 0, look: "original" });
    for (const box of document.querySelectorAll('#icon-options input[name="placing"]')) box.checked = box.value === "fit";
    if (!PURPOSES.some((p) => p.id === chosen())) choose("crop");
  }

  function setLevel(level) {
    if (level !== "expert") hideExpert();
    if (level === "beginner") hidePower();
    document.body.dataset.level = level;
    press("levels", level);
    try {
      localStorage.setItem("resizer-level", level);
    } catch {}
    refresh();
    sync();
  }

  function sync() {
    press("purposes", chosen());
  }

  for (const purpose of PURPOSES) {
    chip("purposes", purpose.id, () => {
      choose(purpose.id);
      sync();
    }, tag("b", purpose.name), tag("small", purpose.note));
  }
  for (const button of $("levels").children) button.addEventListener("click", () => setLevel(button.dataset.value));
  document.addEventListener("click", (event) => event.target.closest("#modes, #sizes") && sync());

  let saved = "beginner";
  try {
    saved = localStorage.getItem("resizer-level") || saved;
  } catch {}
  setLevel(["beginner", "power", "expert"].includes(saved) ? saved : "beginner");
})();
