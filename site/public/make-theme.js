// The Themes page's own small theme editor: what is chosen is an add-on over a look, drawn on the
// cards at once, and kept as the YAML that the Studio's Import reads.
const box = document.querySelector(".make");
const live = box.querySelector("tangram-live");
const add = box.querySelector("tangram-add");
const shown = box.querySelector("pre code");
const themes = await (await fetch("/ha-tangram-studio/live/themes.json")).json();
const input = (name) => box.querySelector(`[name="${name}"]`);
const MODES = ["light", "dark"];
const mode = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
/** The card's colour of its own in each mode, once one is picked. */
const cards = {};
/** The controls that were used: the rest is left to the look. */
const used = new Set();

/** What is chosen, as an add-on that says only that. */
function mine() {
  const values = {};
  if (used.has("corners")) {
    const corners = Number(input("corners").value);
    values["border-radius"] = `${corners}px`;
    values["icon-radius"] = values["sub-radius"] = `${Math.max(0, corners - 4)}px`;
  }
  if (used.has("active")) {
    values["active-color"] = input("active").value;
    values["light-color"] = "var(--tangram-active-color)";
  }
  if (input("bold").checked) values["title-weight"] = "700";
  if (input("outline").checked) {
    values["border-width"] = "2px";
    values["border-color"] = "var(--primary-text-color)";
  }
  const modes = Object.fromEntries(
    Object.entries(cards).map(([one, background]) => [one, { background }]),
  );
  return { values, ...(Object.keys(modes).length && { modes }) };
}

/** Themes over each other, as a card has them: each goes over the ones before it in both modes. */
const over = (layers) =>
  layers.reduce(
    (made, { values, modes }) => ({
      values: { ...made.values, ...values },
      modes: Object.fromEntries(
        MODES.map((one) => [one, { ...made.modes[one], ...values, ...modes?.[one] }]),
      ),
    }),
    { values: {}, modes: {} },
  );

const said = (values, space) =>
  Object.entries(values)
    .map(([name, value]) => `${space}${name}: ${value.startsWith("#") ? `"${value}"` : value}\n`)
    .join("");
const written = ({ values, modes = {} }) =>
  `theme: my_add_on\nname: My add-on\nadd_on: true\n` +
  (Object.keys(values).length ? `values:\n${said(values, "  ")}` : "") +
  (Object.keys(modes).length
    ? `modes:\n${Object.entries(modes)
        .map(([one, own]) => `  ${one}:\n${said(own, "    ")}`)
        .join("")}`
    : "");

/** As site/scripts/gather.mjs packs the examples. */
async function packed(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

let turn = 0;
async function draw() {
  const look = box.querySelector("[data-look][aria-pressed=true]").dataset.look;
  const own = mine();
  const addOns = [...box.querySelectorAll("[data-add-on]:checked")].map((one) => one.dataset.addOn);
  const layers = [look, ...addOns].map((id) => themes[id].definition);
  live.setAttribute("look", JSON.stringify(over([...layers, own])));
  // A see-through look has something to show through.
  live.classList.toggle("over-picture", look === "glass");
  box.querySelector("[data-mode]").textContent = mode();
  input("card").value = cards[mode()] ?? (mode() === "dark" ? "#1c1c1c" : "#ffffff");
  const changed = Object.keys(own.values).length + Object.keys(own.modes ?? {}).length > 0;
  box.querySelector(".yours").toggleAttribute("inert", !changed);
  const text = written(own);
  shown.textContent = text;
  const now = ++turn;
  const yaml = await packed(text);
  if (now === turn) add.setAttribute("yaml", yaml);
}

box.addEventListener("click", ({ target }) => {
  const look = target.closest("[data-look]");
  if (look)
    for (const one of box.querySelectorAll("[data-look]"))
      one.setAttribute("aria-pressed", String(one === look));
  else if (target.closest("[data-reset]")) {
    used.clear();
    for (const one of MODES) delete cards[one];
    for (const one of box.querySelectorAll(".controls input"))
      if (one.type === "checkbox") one.checked = false;
      else one.value = one.defaultValue;
  } else return;
  void draw();
});
box.addEventListener("input", ({ target }) => {
  if (target.name === "card") cards[mode()] = target.value;
  else if (target.name) used.add(target.name);
  void draw();
});
// The card's colour is of the mode the page is in.
new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ["data-theme"] });
void draw();
