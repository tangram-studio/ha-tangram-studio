import type { ComponentType } from "./components";

// What every option does, once: the text under its field in the editors, its description in the
// published schema, and its row in the documentation's tables. Its type comes from the schema.

export interface Help {
  /** One short sentence or two, plain but for `code`: what the editors show. */
  text: string;
  /** What it is when left out, for the documentation; none where that says nothing. */
  default?: string;
  /** What else the documentation says, in Markdown. */
  more?: string;
}
type Options = Record<string, Help>;

const o = (text: string, left?: string, more?: string): Help => ({
  text,
  ...(left !== undefined && { default: left }),
  ...(more !== undefined && { more }),
});

const HIDE_EMPTY = o(
  "Hides it while the repeats in it find nothing.",
  "`false`",
  "A heading, a spacer or a divider does not count, nor what a repeat's `empty` says",
);

const WHILE =
  "Set it in a [`when`](common.md#values-that-change-with-the-state), so that it moves only while there is something to say";

/** What every component takes. */
export const COMMON_HELP: Options = {
  visibility: o(
    "Shows it only while all of these conditions hold.",
    "always shown",
    "Not access control: hidden parts are still in the page",
  ),
  hidden: o("Hides it.", "`false`"),
  when: o(
    "Changes some of its options while conditions hold.",
    undefined,
    "`[{ if: <condition or list>, set: { option: value } }]`; later entries win",
  ),
  theme: o(
    "The look of this part and everything in it, in place of the dashboard's.",
    "the dashboard's",
    "One of this library's [themes](theming.md#themes), or else one of Home Assistant's by name. Or a list, each over those before it: `theme: [pill, small_corners]` ([looks and add-ons](theming.md#how-they-combine))",
  ),
  style: o(
    "Sizes and colours for this part and everything in it, over its theme's.",
    undefined,
    '[Theme variables](theme-variables.md), inline: the name less `--tangram-`, `_` for `-`, as `title_size: 16` or `background: amber`. A number is in px, an opacity\'s in %; `padding` takes up to four, as `"16 16 13"`; `title_style` and `subtitle_style` are `normal` or `italic`',
  ),
  animation: o(
    "Moves it all the time.",
    "`none`",
    `[What each does](common.md#movement). ${WHILE}`,
  ),
  change_animation: o(
    "What it does when the state of its entity changes.",
    "`none`",
    "`flash`, `bump` or `roll` ([Movement](common.md#movement)). Without an entity, of any named in it",
  ),
  appear_animation: o(
    "How it comes when it is shown, and goes when it is hidden.",
    "`none`",
    "`fade`, `slide` or `grow` ([Movement](common.md#movement))",
  ),
  css: o(
    "CSS of its own, for what no option reaches.",
    undefined,
    "`&`, or nothing, is the part itself; its pieces are `.title`, `.icon` and so on ([Custom CSS](common.md#custom-css))",
  ),
  grid_options: o(
    "How many columns and rows it takes in its section.",
    "the section's whole width",
    "Cards only. `columns` (1 to 12, or `full`) and `rows` (a number or `auto`), for Home Assistant's grid",
  ),
};

const DISABLED = o("Greyed out, and a press does nothing.", "`false`");
const ASK_CODE = o(
  "A press that locks, unlocks or opens a lock asks for its code first, if it takes one.",
  "`false`",
  "See [Actions](common.md#actions)",
);
const CONFIRMATION = o(
  "A lock's own buttons ask before they unlock it or open the door.",
  "`true`",
  'Or `{ text: "Is the dog inside?" }`. Where `ask_code` asks for the code, that is the question',
);
const ENTITY = o("The entity it shows and acts on.");
const NAME = o("A name in place of the entity's own.", "the entity's name");
const HAPTIC = o("Haptic feedback in the app.", "`true`");

/** An icon and what gives it its colour. */
const ICON: Options = {
  entity: ENTITY,
  icon: o("An icon in place of the entity's own.", "the entity's icon"),
  color: o(
    "The icon's colour in every state, faded while the entity is off.",
    "its state's colour",
    "A name such as `amber`, or any CSS colour ([Colours](common.md#colours))",
  ),
  picture: o(
    "Shows a picture in place of the icon: `true` for the entity's own, or an address.",
    "`false`",
    "Such as `/local/anna.jpg`",
  ),
  state_color: o(
    "Colours the icon by its entity's state.",
    "`true`",
    "`false`: without a `color`, it is `--state-icon-color`",
  ),
  use_light_color: o(
    "Draws a light that is on in the light's own colour.",
    "`true`",
    "`false`: Home Assistant's amber, or the theme's colour",
  ),
};
const SHOW_ICON = o("Off, only the text is shown.", "`true`");
const ICON_ANIMATION = o(
  "Moves the icon all the time.",
  "`none`",
  `[What each does](common.md#movement). ${WHILE}`,
);
const ICON_BADGE = o(
  "A small mark on the icon's corner.",
  undefined,
  "`{ icon, text, color, name }`, each optional; `name` says what it stands for to screen readers",
);

/** `tap` is what a tap and a long press do unless set; a double tap does nothing. */
const press = (of: string, tap: string): Options => ({
  tap_action: o(`What a tap ${of} does.`, tap),
  hold_action: o(`What a long press ${of} does.`, tap),
  double_tap_action: o(`What a double tap ${of} does.`, "nothing"),
});
const MORE_INFO = "opens more-info, with an entity";

const TITLE = o("The main line of text.", "the name");

/** Of a `slider:` block, and of the slider on its own. */
const SLIDER: Options = {
  control: o(
    "What it sets.",
    "the entity's first",
    "By the entity's kind ([the list](common.md#slider-options))",
  ),
  stops: o(
    "The only values it can be set to, evenly spaced.",
    "any value",
    "Such as `[1, 25, 60, 100]`, or with names: `{ value: 2700, name: Warm }` ([Slider stops](common.md#slider-stops))",
  ),
  free: o("With stops, a double tap frees it from them for a moment.", "`true`"),
  show_ticks: o(
    "With stops, small lines show where each begins. A colour slider's stops are blocks already.",
    "`false`",
  ),
  min: o(
    "The lowest value a drag can set.",
    "the entity's own",
    "A light's brightness still spans 0 to 100 % and fills to the brightness exactly",
  ),
  max: o("The highest value a drag can set.", "the entity's own"),
  step: o("How far apart its values are.", "the entity's own"),
  activation: o(
    "What starts it: a sideways swipe, holding first, or any tap.",
    "`swipe` on a button, else `tap`",
    "With `tap`, the part cannot also have a tap, hold or double-tap action, or a menu; with `hold`, no hold action. On an upright slider, `tap` also takes a touch that was meant to scroll the page",
  ),
  hold_time: o("With `hold`, how long to wait, in seconds.", "`0.2`"),
  direction: o(
    "Which way it fills.",
    "the way the text reads",
    "So `right`, and `left` in a right-to-left language",
  ),
  invert: o("Fills from the other end.", "`false`"),
  relative: o("Drags from the current value instead of jumping to the finger.", "`false`"),
  live: o("Sends values while dragging, not only on release.", "`false`"),
  show_value: o(
    "When its value is written out.",
    "`always` on a button, else `dragging`",
    "A light's or a fan's is not while it is off, `always` or not",
  ),
  value_position: o(
    "Where the value stands.",
    "`end`",
    "`start` or `end` of the text; in a button also `center`, over the middle",
  ),
  saturation: o(
    "With `control: hue`, the saturation set with every hue, in percent.",
    "the light's own",
    "Set it so that a white light takes the colour",
  ),
  transition: o("How long a light takes to get there, in seconds.", "the light's own"),
  haptic: HAPTIC,
  read_only: o("Shows the value; a drag sets nothing.", "`false`"),
};

/** Of a `stepper:` block, and of the stepper on its own. */
const STEPPER: Options = {
  control: o(
    "What it steps.",
    "the entity's first",
    "As a slider's ([the list](common.md#slider-options))",
  ),
  min: o("The lowest value it goes to.", "the entity's own"),
  max: o("The highest value it goes to.", "the entity's own"),
  step: o("How much one press changes it.", "the entity's own"),
  show_value: o("Whether the value stands between the buttons.", "`always`"),
  delay: o(
    "How long after the last press the value is sent, in seconds.",
    "`0.6`",
    "So that five presses send one value",
  ),
  icon_minus: o("The icon of the minus button.", "`mdi:minus`"),
  icon_plus: o("The icon of the plus button.", "`mdi:plus`"),
  haptic: HAPTIC,
};

const enabled = (what: string) =>
  o(`Whether the ${what} is there.`, "`true`", "`false` switches off one that a tangram turned on");

/** The blocks of options that several components take. */
export const BLOCK_HELP: Record<"slider" | "menu" | "stepper" | "commands" | "place", Options> = {
  place: {
    at: o("The corner, edge or middle that it is pinned to.", "`center`"),
    x: o(
      "How far in from the left or right side it is pinned to, in pixels or percent of the width.",
      "`0`",
      "A negative number goes out past the side. From the middle, it is how far to the right, or to the left if negative",
    ),
    y: o(
      "How far in from the top or bottom, in pixels or percent of the height.",
      "`0`",
      "A negative number goes out past the edge. From the middle, it is how far down, or up if negative",
    ),
    width: o(
      "How wide it is, in pixels or percent.",
      "as wide as what it shows; for a button, a slider, a row or a whole card, the whole width",
    ),
    height: o("How tall it is, in pixels or percent.", "as tall as what it shows"),
  },
  slider: {
    enabled: enabled("slider"),
    ...SLIDER,
    entity: o(
      "Whose value it shows and sets, such as a sensor that says how far a washing machine is.",
      "the part's own",
    ),
  },
  menu: {
    enabled: enabled("menu"),
    list: o("Which of the entity's lists to pick from.", "the entity's first"),
    options: o("Offers only these values, in this order.", "all of the list"),
    labels: o("Other names for some values.", undefined, "Such as `{ heat: Warm }`"),
    icons: o("Icons for some values.", undefined, "Such as `{ heat: mdi:fire }`"),
    items: o(
      "Entries of your own instead of a list.",
      undefined,
      "Each `{ name, icon, action }`; the menu then needs no entity",
    ),
    show_arrow: o(
      "Shows a small ▾ beside it.",
      "`true` where there is text",
      "On a badge, only when `true`",
    ),
  },
  stepper: {
    enabled: enabled("stepper"),
    position: o(
      "Beside the text, after the sub-buttons, or on a line of its own.",
      "beside the text while there is room",
      "Left out, it moves to a line below where the card is too narrow for it; `side` never does, and is before the sub-buttons, `end` after them, `bottom` always below",
    ),
    ...STEPPER,
  },
  commands: {
    enabled: o(
      "Whether the command buttons are there.",
      "`true`",
      "`false` switches off those that a tangram turned on",
    ),
    buttons: o(
      "Which buttons, in this order.",
      "every one the entity supports",
      "[The names, by entity](common.md#command-options)",
    ),
    icons: o("Other icons for some buttons.", undefined, "Such as `{ open: mdi:arrow-up }`"),
    position: o(
      "Beside the text, or in a row below it.",
      "beside the text while there is room",
      "Left out, they move below as `sub_position` says; `side` never does, nor do the sub-buttons with them, `bottom` always",
    ),
  },
};

/** Of any part on a canvas or over a picture. */
const PLACE = o(
  "Where it stands on what holds it.",
  "the middle",
  "A corner, an edge or the middle, such as `top_right`; or that with an offset and a size, `{ at: top_right, x: 8 }`",
);
const SLIDER_BLOCK = o("A slider: drag on it to set a value.", "none", "`{}` for the defaults");
const MENU_BLOCK = o("A list to pick from, opened by a press.", "none", "`{}` for the defaults");

const HIGHLIGHT = (left: string) =>
  o(
    "Marks the badge whose view or pop-up is open.",
    left,
    "`current` goes by the page's address, view or `#hash`; `none` marks nothing",
  );
const SORT = o(
  "Puts the badges whose entity changed last first.",
  "as written",
  "As with a motion sensor per room. Spacers keep their places",
);

const BULLET = '`true` for a disc, another character such as `"–"`, or an icon such as `mdi:check`';

/** The options of each component that are not every component's. */
export const COMPONENT_HELP: Record<ComponentType, Options> = {
  icon: {
    ...ICON,
    animation: ICON_ANIMATION,
    badge: ICON_BADGE,
    ...press("on it", MORE_INFO),
  },
  text: {
    entity: o("The entity its lines read."),
    name: NAME,
    title: TITLE,
    subtitle: o("A smaller line under it.", "none"),
  },
  shape: {
    entity: o("The entity its conditions are about."),
    name: o("What it is called in the Studio's list of parts.", "what it draws"),
    shape: o("What it draws.", "`circle`"),
    path: o(
      "A drawing of your own, copied from an SVG file. Required for a path.",
      undefined,
      'What stands in `d="..."` there, in one colour. It may begin many times, as the lines of rain',
    ),
    color: o("Its colour.", "its `entity`'s, or the primary colour"),
    opacity: o("How solid it is, in percent.", "`100`"),
    size: o(
      "How wide it is, or how long a line is, in pixels.",
      "`48`",
      "A line that is not turned takes all the width there is",
    ),
    thickness: o(
      "How thick a ring or a line is, in pixels.",
      "`4`",
      "A blob or a path with one is drawn as an outline, not filled",
    ),
    dash: o(
      "Draws a ring, a line or an outline in dashes this long, in pixels; dots, if no longer than thick.",
      "none",
      "With `animation: flow` they run along it, and are `8` long unless set. `0` for none",
    ),
    variation: o("Another blob for each number.", "`1`"),
    rotate: o(
      "Turns a line, a blob or a path, in degrees.",
      "`0`",
      "Its dashes run the way it is turned: `180` is from right to left",
    ),
  },
  slider: {
    entity: o("The entity it sets. Required."),
    name: NAME,
    color: o("The colour of its fill.", "its state's colour"),
    disabled: DISABLED,
    ...SLIDER,
    activation: o("What starts it: a sideways swipe, holding first, or any tap.", "`tap`"),
    value_position: o("Where the value stands.", "`end`", "`center` is for a button's only"),
    frame: o(
      "In a stack or on a canvas, draws it as a card of its own, apart from the others.",
      "`false`",
      "Where every part has one, the stack draws none",
    ),
  },
  stepper: {
    entity: o("The entity it steps. Required."),
    name: NAME,
    disabled: DISABLED,
    ...STEPPER,
  },
  sub_button: {
    ...ICON,
    name: NAME,
    title: o("Text beside the icon.", "none", "A select's menu shows its state"),
    show_icon: SHOW_ICON,
    icon_animation: ICON_ANIMATION,
    icon_position: o("Where the icon goes beside the text.", "`left`"),
    slider: SLIDER_BLOCK,
    menu: MENU_BLOCK,
    tint: o("Colours its background while the entity is on.", "`false`"),
    background: o("Its background colour.", "the theme's", "`transparent` for none"),
    width: o(
      "How wide it is.",
      "as wide as it needs",
      "In pixels, or `fill`: the room left in its row, shared with others that do. Its height is the theme's; another one is `style: { sub_height: 48 }`",
    ),
    with_parent: o("Hides it while its button's entity is unavailable or missing.", "`false`"),
    disabled: DISABLED,
    ask_code: ASK_CODE,
    ...press("on it", MORE_INFO),
  },
  button: {
    entity: ENTITY,
    area: o(
      "An area: its name and icon where none are given, and what the card features are about.",
      undefined,
      "An area's id, such as `kitchen`. It brings Home Assistant's area controls to the `features` (`type: area-controls`)",
    ),
    ...Object.fromEntries(
      Object.entries({ name: NAME, ...ICON }).filter(([key]) => key !== "entity"),
    ),
    show_icon: SHOW_ICON,
    icon_animation: ICON_ANIMATION,
    icon_badge: ICON_BADGE,
    title: TITLE,
    subtitle: o(
      "The smaller line under the title.",
      "the state",
      "Left out, it is not there where a number's slider (`show_value: always`) or stepper already shows the state",
    ),
    subtitle_animation: o("Makes the subtitle pulse or blink.", "`none`"),
    overflow: o(
      "What long text does: goes on to the next line, or slides back and forth.",
      "cut",
      "With `wrap` the button grows with its text; `scroll` stands still with reduced motion",
    ),
    heading_level: o(
      "Makes the title a heading of this level for screen readers.",
      "no heading",
      "While the button has no tap action; screen readers can then move from one to the next. Drawn at `--tangram-heading-title-size` and `-weight`",
    ),
    layout: o(
      "The icon beside the text, above it, or alone.",
      "`horizontal`",
      "`vertical` is above, `icon` the icon alone",
    ),
    tint: o(
      "Colours the whole card while the entity is on.",
      "`true` for a light, switch, fan, thermostat, humidifier, water heater, valve, vacuum, lawn mower, timer, siren or toggle helper, else `false`",
      "As strongly as the [theme](theming.md) says: not at all in the default look",
    ),
    contrast: o(
      "The text over the tint is dark or light, whichever reads better.",
      "`auto`: only where the theme's colour would not read",
      "`always`, or `never`, which keeps the theme's",
    ),
    artwork: o(
      "The entity's picture, such as an album cover, blurred behind the card.",
      "`false`",
      "`--tangram-artwork-blur` and `--tangram-artwork-opacity` set how much",
    ),
    slider: SLIDER_BLOCK,
    menu: MENU_BLOCK,
    stepper: o("Minus and plus buttons with the value between.", "none", "`{}` for the defaults"),
    commands: o(
      "A button for each thing the entity can be told to do, such as open, stop and close.",
      "none",
      "`{}` for the defaults",
    ),
    features: o(
      "Home Assistant's own card features, as on a tile card.",
      "none",
      "Written as a tile card takes them, and edited in its features editor",
    ),
    features_position: o(
      "The features below the text, or the first of them beside it.",
      "`bottom`",
      "`inline` puts the first beside the text and the rest below",
    ),
    sub_buttons: o(
      "Small buttons beside the text.",
      "none",
      "[Sub-buttons](#sub-button), with [dividers](#divider) between them if wanted, and [other cards](#a-card-inside-a-button-or-a-row)",
    ),
    sub_rows: o("How many rows the sub-buttons beside the text take.", "`1`"),
    sub_position: o(
      "Keeps the sub-buttons beside the text, or puts them in the row below.",
      "beside it while there is room",
      "Left out, they move below when the text would get under `--tangram-text-min-width`; `side` never does, `bottom` always",
    ),
    bottom: o("Small buttons in a row below the text.", "none", "As `sub_buttons`"),
    disabled: DISABLED,
    ask_code: ASK_CODE,
    confirm_unlock: CONFIRMATION,
    ...press("on it", MORE_INFO),
    icon_tap_action: o(
      "What a tap on the icon does, as a button of its own.",
      "nothing of its own",
      "With any of the three, the icon is a button of its own, with the [defaults](common.md#actions) of any other for the ones left out",
    ),
    icon_hold_action: o("What a long press on the icon does.", "nothing of its own"),
    icon_double_tap_action: o("What a double tap on the icon does.", "nothing of its own"),
    frame: o(
      "In a stack or on a canvas, draws it as a card of its own, apart from the others.",
      "`false`",
      "Where every part has one, the stack draws none",
    ),
  },
  row: {
    ...ICON,
    state_color: o("Colours the icon by its entity's state.", "`false`"),
    show_icon: SHOW_ICON,
    icon_animation: ICON_ANIMATION,
    name: NAME,
    title: TITLE,
    subtitle: o("A smaller line under it.", "none"),
    value: o("The value at the row's end.", "the state"),
    value_color: o("The value's colour.", "the text's"),
    bullet: o("A bullet before the row, as in a list.", "none", BULLET),
    bullet_color: o("The bullet's colour.", "the text's"),
    input: o(
      "A box to type in, or a Press button, for an entity that takes one.",
      "`true`",
      "`false` shows the value of a text, number or button instead ([below](#rows-to-type-in-or-press))",
    ),
    confirmation: o(
      "Asks before the Press button presses.",
      "`false`",
      '`true`, or `{ text: "Restart the router?" }`',
    ),
    overflow: o(
      "What long text does: goes on to the next line, or slides back and forth.",
      "cut",
      "With `wrap` the row grows with its text; `scroll` stands still with reduced motion",
    ),
    sub_buttons: o("Small buttons at the row's end.", "none", "As a button's `sub_buttons`"),
    disabled: DISABLED,
    ...press("on it", MORE_INFO),
  },
  list: {
    rows: o(
      "Its rows.",
      "none",
      "[Rows](#row), whose `type: row` can be left out, and [other cards](#a-card-inside-a-button-or-a-row)",
    ),
    visible_rows: o(
      "How many rows show before the rest scroll.",
      "all of them",
      "With `5`, the list is as tall as its first five",
    ),
    bullet: o("A bullet before every row.", "none", `${BULLET}. A row's own wins`),
    bullet_color: o("The bullets' colour.", "the text's", "A row's own wins"),
    disabled: DISABLED,
    frame: o(
      "In a stack or on a canvas, draws it as a card of its own, apart from the others.",
      "`false`",
      "Where every part has one, the stack draws none",
    ),
    hide_empty: HIDE_EMPTY,
  },
  badge: {
    ...ICON,
    show_icon: SHOW_ICON,
    icon_animation: ICON_ANIMATION,
    name: NAME,
    title: o("The main line.", "the state", "With neither line it is only its icon, round"),
    subtitle: o("A smaller line above the title.", "none"),
    menu: MENU_BLOCK,
    background: o("Its background colour.", "the theme's"),
    tint: o("Colours its background while the entity is on.", "`false`"),
    disabled: DISABLED,
    ...press("on it", MORE_INFO),
  },
  badges: {
    badges: o(
      "The badges in it.",
      "none",
      "[Badges](#badge) (`type: badge` can be left out) and [spacers](#spacer)",
    ),
    align: o("How the badges share the row.", "`start`"),
    bar: o(
      "Draws them on a rounded bar, as the nav bar's.",
      "`false`",
      "The bar is one line, which scrolls sideways when the badges do not fit",
    ),
    highlight: HIGHLIGHT("`none`"),
    sort: SORT,
    hide_empty: HIDE_EMPTY,
  },
  heading: {
    title: o("The heading's text.", "the name"),
    icon: o("An icon before it.", "none"),
    entity: o(
      "What its text and its taps are about; not needed for a plain title.",
      "none",
      "The title can show its name, state or attributes, and an action such as `more-info` or `toggle` acts on it. Without a `title`, the heading says its name",
    ),
    area: o(
      "An area, whose name and icon it has where none are given.",
      "none",
      "An area's id, such as `kitchen`",
    ),
    name: NAME,
    heading_style: o(
      "How large it is: a title, a smaller subtitle, or a card's own header.",
      "`title`",
      "`title` is 16px and `subtitle` 14px, as Home Assistant's heading card. `card`, first in a [stack](#stack) or [group](#group), is as Home Assistant's cards draw their `title`: 24px, 20px down, 16px in (a stack's or group's `style` sets `header_size`, `header_weight` and `header_padding`)",
    ),
    line: o("A line after it, to its sub-buttons or its edge.", "`false`"),
    sub_buttons: o(
      "Small buttons at its end.",
      "none",
      "As a button's `sub_buttons`. They move below the text when it would get under `--tangram-text-min-width`",
    ),
    ...press("on it", "nothing"),
  },
  ha_card: {
    card: o("The card, as on a dashboard. Required.", undefined, "With its own `type`"),
    width: o(
      "How wide it is among sub-buttons, in pixels.",
      "`110`; in `bottom`, or with `sub_position: bottom`, all the room there is",
    ),
  },
  picture: {
    entity: o(
      "The entity whose picture it shows: a camera's image, or a media player's artwork.",
      undefined,
      "Drawn by Home Assistant's own picture-entity card, which keeps it fresh",
    ),
    image: o("An address, in place of the entity's picture."),
    camera_view: o(
      "A camera's still image, or its live stream.",
      "`auto`",
      "`auto` is the still image",
    ),
    aspect_ratio: o(
      "Its shape, such as 16:9.",
      "the picture's own",
      "Also `16x9`, `1.78` or `50%`. Beside a taller card it grows to that card's height",
    ),
    fit_mode: o(
      "How the picture fills a space of another shape.",
      "`cover`",
      "As CSS `object-fit`: `cover` cuts the edges, `contain` shows the whole picture with the card's background around it, `fill` stretches it",
    ),
    state_filter: o(
      "A CSS filter for each of the entity's states.",
      "none",
      'Such as `{ "off": "grayscale(100%)" }`, as on Home Assistant\'s picture cards. It needs an `entity`',
    ),
    filter_entity: o(
      "The entity whose state picks the filter.",
      "the picture's own",
      "A camera's sleep sensor, say",
    ),
    progress: o(
      "A media player's progress through what it plays, along the bottom edge.",
      "`false`",
    ),
    elements: o(
      "Parts over the picture.",
      "none",
      "Icons, texts, [shapes](#shape), badges, sub-buttons and [buttons](#button), or tangrams that draw one, each with a [`place`](#where-a-part-stands)",
    ),
    ...press("on the picture", MORE_INFO),
    frame: o(
      "In a stack or on a canvas, draws it as a card of its own, apart from the others.",
      "`false`",
      "Where every part has one, the stack draws none",
    ),
  },
  group: {
    cards: o("The cards in it.", "none", "What a section takes, except pop-ups and nav bars"),
    columns: o(
      "How many cards stand side by side, 1 to 4.",
      "`1`",
      "Headings, and cards with a width of their own in `grid_options`, keep theirs; the only card under a heading takes the row",
    ),
    min_width: o(
      "The least width of a card, in pixels: where there is less room, fewer stand side by side.",
      "none",
      "`columns` is then the most there are",
    ),
    hide_empty: HIDE_EMPTY,
  },
  stack: {
    parts: o(
      "The parts in it, in order. Required.",
      undefined,
      "Buttons, lists, rows, texts, icons, sliders, steppers, sub-buttons, badges, headings, pictures, graphs, forecasts, [dividers](#divider), [groups](#group), [tabs](#tabs), Home Assistant's own cards, other stacks, and instances of tangrams that make one of these",
    ),
    direction: o(
      "One under another, or side by side.",
      "`vertical`",
      "Side by side, in equal widths",
    ),
    gap: o("The space between the parts, in pixels.", "`0`"),
    align: o("Where the parts stand across the stack.", "`stretch`"),
    frame: o(
      "In a stack or on a canvas, draws it as a card of its own, apart from the others.",
      "`false`",
      "Where every part has one, the stack draws none",
    ),
    hide_empty: HIDE_EMPTY,
  },
  canvas: {
    ...press("beside its parts", MORE_INFO),
    entity: o("The entity that a press beside its parts is for."),
    name: o(
      "What a screen reader calls the card, where a press on it does something.",
      "the entity's name",
    ),
    elements: o(
      "The parts on it, each over those before it. Required.",
      undefined,
      "What a [stack](#stack) takes, but dividers and spacers, each with a [`place`](#where-a-part-stands)",
    ),
    min_height: o(
      "How tall it is at least, in pixels.",
      "as tall as its tallest part",
      "A part that needs more room makes it taller",
    ),
    aspect_ratio: o(
      "Its shape, such as 16:9.",
      "none",
      "Also `16x9`, `1.78` or `50%`. A part that needs more room makes it taller",
    ),
    frame: o(
      "In a stack or on a canvas, draws it as a card of its own, apart from the others.",
      "`false`",
      "Where every part has one, the stack draws none",
    ),
    hide_empty: HIDE_EMPTY,
  },
  divider: {},
  spacer: {},
  graph: {
    entity: o("The entity whose history it draws. Required."),
    hours_to_show: o("How many hours back it goes.", "`24`"),
    detail: o("How fine the line is: 1 is a point an hour, 2 more.", "`1`"),
    color: o("The line's colour.", "the accent colour"),
    limits: o("The ends of its scale.", "the values' own", "`{ min, max }`, each optional"),
  },
  forecast: {
    entity: o("The weather entity it shows. Required."),
    forecast_type: o("Which forecast: by the day, the hour or the half day.", "the entity's first"),
    forecast_slots: o(
      "How many days or hours fit in its width.",
      "`5`",
      "Up to what the entity forecasts; scroll for more",
    ),
    ...press("on it", MORE_INFO),
  },
  popup: {
    hash: o(
      "The name that opens it: a link or action to #name.",
      undefined,
      "Letters, digits, `-` and `_`. The pop-up is open while the address ends in `#hash`",
    ),
    header: o(
      "Parts in its header, before the close button.",
      "only the close button",
      "Side by side, as in a horizontal [stack](#stack): such as a [button](#button) with sub-buttons. Its first title or entity names the pop-up for screen readers",
    ),
    show_header: o("Whether it has a header.", "`true`"),
    show_close: o("Whether the header has a close button.", "`true`"),
    cards: o(
      "The cards in it. Required.",
      undefined,
      "What a section takes, except another pop-up",
    ),
    open_when: o("Opens it when these conditions come to hold.", "none"),
    stay_open: o("Stays open when the conditions of `open_when` stop holding.", "`false`"),
    close_when: o("Closes it when these conditions come to hold.", "none"),
    close_after: o("Closes it after this many seconds without a touch or a key.", "never"),
    close_inside: o("Closes it after any press on its cards.", "`false`"),
    close_outside: o("Closes it on a press outside it.", "`true`"),
    open_action: o("What else happens as it opens.", "nothing"),
    close_action: o("What else happens as it closes.", "nothing"),
  },
  nav_bar: {
    badges: o(
      "The badges in it, each with its own actions. Required.",
      undefined,
      "[Badges](#badge)",
    ),
    highlight: HIGHLIGHT("`current`"),
    sort: SORT,
  },
  tabs: {
    tabs: o(
      "The tabs, in order. Required.",
      undefined,
      "Each with the options below; its `type` can be left out",
    ),
    default: o("The tab shown first, by its `id` or its name.", "the first that shows"),
    remember: o(
      "Where the tab last picked is kept: in each browser, or in the page's address.",
      "not kept",
      "`browser`: each browser keeps it, on that view. `url`: it is in the address, `#climate` for Climate, so a link, a bookmark or a [`navigate` action](common.md#actions) to `#climate` opens it",
    ),
    swipe: o(
      "On a touch screen, swiping sideways goes to the next tab.",
      "`false`",
      "Off unless set, so that it never takes a drag meant for a slider or a map",
    ),
    position: o("The bar above the cards, or under them.", "`top`"),
    tabs_style: o(
      "A row of buttons, or tabs with a line under the one picked.",
      "`segmented`",
      "`segmented` is Home Assistant's segmented control, as under a tile card; `underline` its tab bar, as in its dialogs",
    ),
  },
  tab: {
    name: o("What its button says. Required.", undefined),
    id: o("What `default` and the address call it, so that its name can change.", "its name"),
    icon: o("An icon before the name.", "none"),
    color: o("Its colour while it is picked.", "the accent colour"),
    icon_badge: ICON_BADGE,
    cards: o("The cards it shows.", "none", "What a section takes, except pop-ups and nav bars"),
  },
  section: {
    cards: o(
      "The cards in it. Required.",
      undefined,
      "Buttons, sliders, lists, badges, groups, tabs, stacks, pop-ups, nav bars, other cards and instances of card-level tangrams, each placed with its `grid_options`",
    ),
  },
};

/** What an option of a component does, or one of a block in it. */
export function helpFor(type: string, option: string, block?: string): Help | undefined {
  const own: Record<string, Options | undefined> = COMPONENT_HELP;
  const blocks: Record<string, Options | undefined> = BLOCK_HELP;
  const from = block ? blocks[block] : own[type];
  if (from && Object.hasOwn(from, option)) return from[option];
  if (!block && option === "place") return PLACE;
  return !block && Object.hasOwn(COMMON_HELP, option) ? COMMON_HELP[option] : undefined;
}

/** The same as the text alone, without the marks of Markdown, as a form shows it. */
export const helpText = (type: string, option: string, block?: string): string | undefined =>
  helpFor(type, option, block)?.text.replaceAll("`", "");
