// The main page's frames: each named button shows its own, the switch over the themes draws them in
// light or dark.
for (const list of document.querySelectorAll(".show [role=tablist]")) {
  const tabs = [...list.children];
  const show = (tab) => {
    for (const one of tabs) {
      const on = one === tab;
      one.setAttribute("aria-selected", String(on));
      one.tabIndex = on ? 0 : -1;
      const frame = document.getElementById(one.getAttribute("aria-controls"));
      frame.classList.toggle("on", on);
      if (on) frame.querySelector("tangram-theme-editor")?.removeAttribute("waiting");
    }
  };
  list.addEventListener("click", ({ target }) => {
    const tab = target.closest("[role=tab]");
    if (tab) show(tab);
  });
  list.addEventListener("keydown", (event) => {
    const step = getComputedStyle(list).direction === "rtl" ? -1 : 1;
    const now = tabs.indexOf(document.activeElement);
    const next = { ArrowRight: now + step, ArrowLeft: now - step, Home: 0, End: -1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = tabs.at(next % tabs.length);
    show(tab);
    tab.focus();
  });
}

const themes = document.querySelector(".show.themes");
const page = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
/** The mode picked here; until then, the page's. */
let picked;

function draw() {
  const mode = picked ?? page();
  for (const input of themes.querySelectorAll(".modes input")) input.checked = input.value === mode;
  for (const stage of themes.querySelectorAll(".stage")) stage.style.colorScheme = mode;
  for (const live of themes.querySelectorAll("tangram-live, tangram-theme-editor"))
    live.setAttribute("mode", mode);
}
themes.addEventListener("input", ({ target }) => {
  if (target.name !== "show-mode") return;
  picked = target.value;
  draw();
});
new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ["data-theme"] });
draw();
