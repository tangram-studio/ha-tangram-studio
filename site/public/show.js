// The main page's frames: each named button shows its own, the switch over the themes draws them in
// light or dark, and the values of one can be changed.
for (const list of document.querySelectorAll(".show [role=tablist]")) {
  const tabs = [...list.children];
  const show = (tab) => {
    for (const one of tabs) {
      const on = one === tab;
      one.setAttribute("aria-selected", String(on));
      one.tabIndex = on ? 0 : -1;
      document.getElementById(one.getAttribute("aria-controls")).classList.toggle("on", on);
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
const values = themes.querySelector(".values");
const example = themes.querySelector(".stage.value tangram-live");
const page = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
/** The mode picked here; until then, the page's. */
let picked;
/** The values that were changed; a card's colour for each mode. */
const used = new Set();
const cards = {};

function draw() {
  const mode = picked ?? page();
  for (const input of themes.querySelectorAll(".modes input")) input.checked = input.value === mode;
  for (const stage of themes.querySelectorAll(".stage")) stage.style.colorScheme = mode;
  for (const live of themes.querySelectorAll("tangram-live")) live.setAttribute("mode", mode);
  const at = (name) => values.elements[name].value;
  values.elements.card.value = cards[mode] ?? (mode === "dark" ? "#1c1c1c" : "#ffffff");
  for (const input of values.elements)
    if (input.name)
      input.closest("label").querySelector("output").textContent =
        input.type === "range" ? `${input.value}px` : input.value;
  const made = {
    ...(used.has("corners") && { "border-radius": `${at("corners")}px` }),
    ...(used.has("icon") && {
      "icon-radius": `${at("icon")}px`,
      "sub-radius": `${at("icon")}px`,
    }),
    ...(used.has("active") && {
      "active-color": at("active"),
      "light-color": "var(--tangram-active-color)",
    }),
    ...(used.has("border") && { "border-width": `${at("border")}px` }),
  };
  example.setAttribute(
    "look",
    JSON.stringify({
      values: made,
      modes: Object.fromEntries(
        Object.entries(cards).map(([one, background]) => [one, { background }]),
      ),
    }),
  );
}
themes.addEventListener("input", ({ target }) => {
  if (target.name === "show-mode") picked = target.value;
  else if (target.name === "card") cards[picked ?? page()] = target.value;
  else used.add(target.name);
  draw();
});
new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ["data-theme"] });
draw();
