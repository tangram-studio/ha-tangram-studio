# Proposal: themes of the library's own (S19), and the tangrams that ship

Status: **approved by Ido, 2026-12-04** (section 4, with the shipped themes changed). Asked for by Ido on 2026-12-04:
several themes shipped with the package, a global theme applied to everything and a local one per
card overriding it, and themes users make themselves, in the Studio as well as in YAML. His example:
a slider fills with its entity's colour (a light's yellow); he prefers a blue one. Decided the same
day: S19 is designed before the fix release 0.1.1, so the trial's theming gaps (T13 to T19 in
`trial-findings.md`) are fixed inside it; and which tangrams ship is decided now (section 3).

Evidence is labelled: **measured**, **documented** (source named), or **claim**.

## 1. What exists

- **Ours, today:** 43 `--tangram-*` variables (`docs/theming.md`), each falling back to Home
  Assistant's own theme variable. A Home Assistant theme sets them for every card; a button's
  `style` block sets some of them for one card. Measured in the trial: every Bubble Card value had a
  variable or a `style` key except T13 to T19.
- **Home Assistant (documented):**
  - Themes come from `frontend: themes:` in `configuration.yaml`, with `modes: {light, dark}`
    (home-assistant.io/integrations/frontend). Nothing documents a way for an integration to add
    themes; the frontend keeps them in `hass.data[DATA_THEMES]` (core, `frontend/__init__.py:554`),
    which is internal.
  - A view takes `theme:` ("Themes view and cards"), and many of its cards take `theme:` ("Override
    the used theme for this card with any loaded theme", the entities card). The card editors use a
    public `theme` selector.
  - The user's theme is applied to `document.documentElement` (frontend `app` bundle, measured by
    reading it), so it reaches everything below.
- **Bubble Card (documented, its README):** no themes in the package; a separate theme repo. Global
  `--bubble-*` variables in a Home Assistant theme. **Modules**: saved styles, made and edited in its
  card editor with a live preview, applied per card (`modules:`) or to all cards (an "All cards"
  switch), with a community Module Store. Stored as YAML files by a companion integration.
- **Mushroom (documented, its READMEs):** themes are a separate repo of Home Assistant themes
  installed by hand (`themes: !include_dir_merge_named`), with `--mush-*` variables. No per-card
  theme.

So neither ships themes inside the package, and only Bubble Card has global plus per-card styling,
made in a GUI. Shipping themes inside the integration has to be our own mechanism, because an
integration cannot add Home Assistant themes through any documented API.

## 2. The proposal

### 2.1 A tangram theme

A named set of values for the `--tangram-*` variables, with optional `light` and `dark` values like
a Home Assistant theme. Nothing else: no CSS, no JavaScript. The components do not change; they
already read only variables.

```yaml
# <config>/tangram/themes/blue.yaml
name: Blue
values:
  border-radius: 28px
  slider-color: "#2a7ad5"
modes:
  dark:
    sub-button-background: "rgba(255, 255, 255, 0.08)"
```

The trial's gaps become variables (and `style` keys where a single card needs them): title weight
(T13), icon colour while tinted (T15), the list title apart from its rows (T17), row height,
sub-button background and text size. T14, T16, T18 and T19 are options and behaviour, fixed in
0.1.1 beside this.

### 2.2 Where themes come from

Like tangrams, three places, listed together in the Studio:

- **Shipped** with the integration, read-only, and duplicated to change. **Default** (today's
  look, following Home Assistant), **Blue** (one blue accent for sliders, tints and the selected
  state, Ido's preference), **Slight rounding** (smaller radii). Names describe the look, not another
  product.
- **Made in the Studio**, kept in Home Assistant's storage beside the tangrams.
- **Files** in `<config>/tangram/themes/`, read like tangram files, with the same refusal of
  `!include` and the like as 0.1.1 brings to tangram files.

### 2.3 Global and local, and what wins

From weakest to strongest:

1. each variable's default (Home Assistant's own variables);
2. **the global tangram theme**: one setting for the whole Home Assistant, chosen in the Studio
   (admin only), applied as a style sheet on the page's root;
3. **a Home Assistant theme** that sets `--tangram-*` variables: the user's own, or a view's
   `theme:`. It is applied as inline values on the page root or the view, which beat the style sheet,
   so what users already do keeps working;
4. **the card's `theme:`**, naming a tangram theme, on any `custom:tangram-*` card (and on a
   tangram's use inside another);
5. **`style`** on the part.

A card's `theme:` names a tangram theme. Home Assistant's own cards use the same key for its themes;
a name that is not a tangram theme but is a Home Assistant theme is applied as Home Assistant
applies it, so neither meaning is lost (**claim**, to be built and measured).

Per user (each person picking their own tangram theme in their profile) is left out: Home Assistant
already does that with its own themes, which still apply at step 3.

### 2.4 In the Studio

A **Themes** page beside the tangrams: the list (shipped, own, files), and an editor grouped like
the Theming page (Card, Icon, Text, Sub-buttons, Slider, ...), with colour pickers, light and dark,
and a live preview against any tangrams with their variants. One switch sets the global theme. A
tangram's preview gets a theme picker, as it has Light and Dark today.

## 3. Which tangrams ship

The 20 `std_*` tangrams (`dev/config/tangram/standard/`, one per entity domain plus heading, room
and device group) ship inside the integration, read-only, under their names, so a dashboard can use
`tangram: std_light` with no copying. The Studio lists them as **Standard**, with **Duplicate** to
make one's own. Their variants with made-up states stay, as the Studio's previews. The worked
examples (sockets, curtains, radiator, ...) are for one house and stay on the site.

A user's tangram cannot take a `std_` name, so a later version of a shipped tangram reaches every
dashboard using it. Whether that is wanted, or shipped ones should be frozen per dashboard, is the
second decision below.

## 4. Ido's decisions, 2026-12-04

1. Themes are the library's own (2.1 to 2.2). Approved.
2. The order in 2.3, a Home Assistant theme beating the global tangram theme. Approved.
3. The shipped themes are **Default, Blue and Slight rounding** (in place of Square).
4. The 20 `std_*` tangrams ship read-only and update with the integration. Approved.
