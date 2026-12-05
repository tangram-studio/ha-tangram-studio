// The live examples a page cannot draw without Home Assistant, drawn by it once instead: see
// dev/live-snapshot.mjs, which writes them, and site/scripts/gather.mjs, which publishes them.

/**
 * Whether a tangram needs Home Assistant itself: a template, one of its cards (a picture of an
 * entity is drawn by its picture-entity card), card features, a graph.
 */
export const needsHomeAssistant = (node) =>
  typeof node === "string"
    ? /\{\{|\{%/.test(node)
    : Array.isArray(node)
      ? node.some(needsHomeAssistant)
      : node !== null && typeof node === "object"
        ? node.type === "ha_card" ||
          (node.type === "picture" && node.entity !== undefined) ||
          (node.graph !== undefined && node.graph !== false) ||
          (Array.isArray(node.features) && node.features.length > 0) ||
          Object.values(node).some(needsHomeAssistant)
        : false;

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
