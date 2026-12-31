// Finding things by what people call them: each word typed is looked for at the start of a word, as it
// is or as one of the words it stands for here.

type Meaning = Readonly<Record<string, readonly string[]>>;

/** What is typed for an option, and the words the options use. */
export const OPTION_WORDS: Meaning = {
  dim: ["brightness", "slider"],
  hide: ["hidden", "show"],
  visible: ["show", "hidden"],
  press: ["tap", "hold"],
  click: ["tap"],
  long: ["hold"],
  round: ["radius", "corner"],
  rounded: ["radius", "corner"],
  corner: ["radius"],
  corners: ["radius"],
  rounding: ["radius"],
  shadow: ["elevation", "glow"],
  transparent: ["opacity"],
  transparency: ["opacity"],
  spacing: ["gap", "padding"],
  space: ["gap", "padding"],
  outline: ["border"],
  bold: ["weight"],
  colour: ["color", "tint"],
  photo: ["picture", "image"],
  image: ["picture"],
  background: ["artwork", "tint"],
  label: ["name", "title"],
  text: ["title", "subtitle", "name"],
  font: ["size", "weight", "text"],
  big: ["size", "height"],
  wide: ["width", "columns"],
  dropdown: ["menu"],
  select: ["menu"],
  volume: ["slider"],
  grey: ["disabled", "greyed"],
  gray: ["disabled", "greyed"],
  confirm: ["ask", "confirmation"],
  popup: ["pop"],
  spin: ["animation"],
  move: ["animation"],
  motion: ["animation"],
  movement: ["animation"],
  flash: ["animation"],
  glow: ["animation"],
  fade: ["animation"],
  plus: ["stepper"],
  minus: ["stepper"],
  loop: ["repeat"],
  each: ["repeat"],
};

/** What is typed for a tangram, and the kinds of entity it is about. */
export const KIND_WORDS: Meaning = {
  lamp: ["light"],
  bulb: ["light"],
  dim: ["light", "brightness"],
  brightness: ["light"],
  temperature: ["climate", "sensor", "weather", "heater"],
  heating: ["climate", "heater"],
  thermostat: ["climate"],
  radiator: ["climate"],
  ac: ["climate"],
  blind: ["cover"],
  blinds: ["cover"],
  curtain: ["cover"],
  shutter: ["cover"],
  garage: ["cover"],
  door: ["lock", "cover"],
  music: ["media"],
  tv: ["media"],
  speaker: ["media"],
  volume: ["media"],
  plug: ["switch"],
  socket: ["switch"],
  outlet: ["switch"],
  robot: ["vacuum"],
  hoover: ["vacuum"],
  who: ["people", "person"],
  mower: ["lawn_mower"],
  countdown: ["timer"],
  forecast: ["weather"],
  security: ["alarm", "lock"],
  history: ["graph"],
  chart: ["graph"],
  scene: ["scenes", "run"],
  script: ["run", "scenes"],
  everything: ["all"],
  turn: ["switch", "toggle"],
};

/** The words people type that mean an option of this name. */
export const alsoCalled = (name: string): string[] =>
  Object.keys(OPTION_WORDS).filter(
    (word) => !wordsOf(name).includes(word) && finds(word, name.replaceAll("_", " "), OPTION_WORDS),
  );

/** Words that say nothing about what is looked for. */
const EMPTY = new Set(["a", "an", "the", "of", "for", "to", "my", "when", "if", "on", "off", "it"]);

export const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** The words of what is typed that say something, or all of them where none does. */
export const askedIn = (typed: string): string[] => {
  const asked = wordsOf(typed);
  const some = asked.filter((word) => !EMPTY.has(word));
  return some.length ? some : asked;
};

/** What a word typed stands for, beside itself. */
export const meantBy = (word: string, meaning: Meaning): readonly string[] =>
  Object.hasOwn(meaning, word) ? meaning[word]! : [];

/** Whether a text has every word typed, or what it stands for. The last may not be typed out yet. */
export function finds(typed: string, text: string, meaning: Meaning): boolean {
  const words = wordsOf(text);
  return askedIn(typed).every((word) =>
    [word, ...meantBy(word, meaning)].some((one) => words.some((there) => there.startsWith(one))),
  );
}
