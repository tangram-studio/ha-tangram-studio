// What is made in the theme editor on the Themes page, as the YAML that the Studio's Import reads.
const box = document.querySelector(".make");
const editor = box.querySelector("tangram-theme-editor");
const add = box.querySelector("tangram-add");
const shown = box.querySelector("pre code");

const said = (values, space) =>
  Object.entries(values)
    .map(([name, value]) => `${space}${name}: ${JSON.stringify(value)}\n`)
    .join("");
const written = ({ values = {}, modes = {} }) =>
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
async function made({ detail }) {
  const text = written(detail);
  box.querySelector(".yours").toggleAttribute("inert", !detail.values && !detail.modes);
  shown.textContent = text;
  const now = ++turn;
  const yaml = await packed(text);
  if (now === turn) add.setAttribute("yaml", yaml);
}
editor.addEventListener("theme-made", made);

box.addEventListener("click", ({ target }) => {
  const look = target.closest("[data-look]");
  if (!look) return;
  for (const one of box.querySelectorAll("[data-look]"))
    one.setAttribute("aria-pressed", String(one === look));
  editor.setAttribute("look", look.dataset.look);
});
