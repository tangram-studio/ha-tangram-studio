// The live examples a page cannot draw without Home Assistant, drawn by it once instead: see
// dev/live-snapshot.mjs, which writes them, and site/scripts/gather.mjs, which publishes them.

// What the site clones of Home Assistant's: as src/live/clones-model.ts says.
const CLONED_FEATURES = new Set(["light-brightness", "area-controls"]);
const TILE_OPTIONS = new Set(["type", "entity", "name", "icon", "features", "features_position"]);
const clonedFeatures = (features) =>
  features.every(
    (feature) =>
      feature !== null &&
      typeof feature === "object" &&
      Object.keys(feature).every((key) => key === "type") &&
      CLONED_FEATURES.has(String(feature.type)),
  );
const clonedCard = (card) =>
  card !== null &&
  typeof card === "object" &&
  card.type === "tile" &&
  card.entity !== undefined &&
  Object.keys(card).every((key) => TILE_OPTIONS.has(key)) &&
  (card.features_position === undefined || card.features_position === "bottom") &&
  (card.features === undefined || (Array.isArray(card.features) && clonedFeatures(card.features)));

/**
 * Whether a tangram needs Home Assistant itself: a template, one of its cards or card features the
 * site does not clone, a camera's live stream. As src/live/model.ts says.
 */
export const needsHomeAssistant = (node) =>
  typeof node === "string"
    ? /\{\{|\{%/.test(node)
    : Array.isArray(node)
      ? node.some(needsHomeAssistant)
      : node !== null && typeof node === "object"
        ? (node.type === "ha_card" && !clonedCard(node.card)) ||
          (node.type === "picture" && node.camera_view === "live") ||
          (Array.isArray(node.features) && !clonedFeatures(node.features)) ||
          Object.values(node).some(needsHomeAssistant)
        : false;

/**
 * An example's YAML in the documentation as the live examples draw it: a card by its component's
 * name (`custom:tangram-nav-bar` is `nav_bar`), and `custom:tangram-card`, or a section's strategy,
 * as the tangram it uses.
 */
export const exampleConfig = (config) => {
  if (config.strategy) return { ...config.strategy, type: "tangram" };
  const type = String(config.type)
    .replace(/^custom:tangram-/, "")
    .replaceAll("-", "_");
  return { ...config, type: type === "card" ? "tangram" : type };
};

/** A variant's file name, as dev/screens.mjs names its picture. */
export const fileOf = (variant) => `${variant.replace(/[^\p{L}\p{N}_-]+/gu, "_")}.html`;

/**
 * Runs in the page: an element as Home Assistant drew it, as HTML. Its shadow roots become
 * declarative ones with their constructed stylesheets written out, and every custom element is
 * renamed `frozen-…` (in the styles too), so that no element on the site takes it over.
 */
export function serialize(root) {
  const tags = new Set();
  const text = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const quoted = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const empty = new Set(["area", "br", "col", "embed", "hr", "img", "input", "source", "wbr"]);
  const sheets = (shadow) =>
    (shadow.adoptedStyleSheets ?? []).map((sheet) =>
      [...sheet.cssRules].map((rule) => rule.cssText).join("\n"),
    );
  const children = (node) => [...node.childNodes].map(html).join("");
  function html(node) {
    if (node.nodeType === 3)
      return node.parentNode?.localName === "style" ? node.data : text(node.data);
    if (node.nodeType !== 1 || node.localName === "script") return "";
    let tag = node.localName;
    if (tag.includes("-")) {
      tags.add(tag);
      tag = `frozen-${tag}`;
    }
    const attributes = [...node.attributes].map((a) => ` ${a.name}="${quoted(a.value)}"`).join("");
    if (empty.has(tag)) return `<${tag}${attributes}>`;
    const shadow = node.shadowRoot
      ? `<template shadowrootmode="open">${sheets(node.shadowRoot)
          .map((css) => `<style>${css}</style>`)
          .join("")}${children(node.shadowRoot)}</template>`
      : "";
    return `<${tag}${attributes}>${shadow}${children(node)}</${tag}>`;
  }
  const out = html(root);
  const longest = [...tags].sort((a, b) => b.length - a.length);
  return out.replace(/<style>([\s\S]*?)<\/style>/g, (_, css) => {
    for (const tag of longest)
      css = css.replace(new RegExp(`(?<![\\w.#-])${tag}(?![\\w-])`, "g"), `frozen-${tag}`);
    return `<style>${css}</style>`;
  });
}
