import { define } from "../define";
import { css, html, nothing } from "lit";
import { edgesOf, placeOf } from "../components/place";
import { isNode, type Node } from "../schema/check";
import { PLACES } from "../schema/components";
import { helpFor, helpText } from "../schema/help";
import { isGiven } from "../studio/draft";
import { SPOT } from "./component-form";
import { FormElement } from "./form-element";
import { PLACE_SIZES, isPlain, sizeFrom, sizeName, withPlace, type PlaceSize } from "./place-model";
import { choiceControl, optionRow, textControl } from "./rows";
import { optionLine } from "./values";

const words = (at: string): string =>
  at === "center" ? "Middle" : at.replace("_", " ").replace(/^./, (first) => first.toUpperCase());

/** Whether a part says where it stands. */
export const hasPlace = (node: unknown): boolean => isNode(node) && node.place !== undefined;

/**
 * Where a part stands on a canvas or over a picture: pinned to one of nine points, how far from it,
 * and its size. `value` is the part itself.
 */
class PlaceEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    over: { attribute: false },
    typing: { state: true },
  };
  /** It stands over a picture, which also has a band along its bottom. */
  declare over: boolean | undefined;
  /** What is being typed, as it is typed: "1." is not a number yet. */
  declare typing: { name: PlaceSize; text: string } | undefined;

  static override styles = [
    ...FormElement.styles,
    css`
      .pinned {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .points {
        display: grid;
        flex: none;
        grid-template-columns: repeat(3, 24px);
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        overflow: hidden;
      }
      .points > button {
        display: grid;
        place-items: center;
        width: 24px;
        height: 24px;
        min-height: 0;
        padding: 0;
        border: none;
        border-radius: 0;
        background: none;
      }
      .points > button::before {
        content: "";
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: var(--secondary-text-color);
      }
      .points > button:hover {
        background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
      }
      .points > button[aria-checked="true"]::before {
        width: 12px;
        height: 12px;
        border-radius: 4px;
        background: var(--primary-color);
      }
      .points > button:focus-visible {
        outline-offset: -2px;
      }
      @media (pointer: coarse) {
        .points {
          grid-template-columns: repeat(3, 40px);
        }
        .points > button {
          width: 40px;
          height: 40px;
        }
      }
      @media (forced-colors: active) {
        .points > button::before {
          background: ButtonText;
          forced-color-adjust: none;
        }
        .points > button[aria-checked="true"]::before {
          background: Highlight;
        }
      }
    `,
  ];

  constructor() {
    super();
    this.addEventListener("focusout", () => (this.typing = undefined));
  }

  protected override reset(): void {
    this.typing = undefined;
  }

  private readonly key = (event: KeyboardEvent): void => {
    const points = event.currentTarget as HTMLElement;
    const rtl = this.turned;
    const by = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
      ArrowDown: 3,
      ArrowUp: -3,
    }[event.key];
    if (!by) return;
    event.preventDefault();
    const now = PLACES.indexOf(placeOf(this.node.place).at);
    const next = now + by;
    // Not from the end of one line to the start of the next.
    const inLine = Math.abs(by) === 3 || Math.floor(now / 3) === Math.floor(next / 3);
    if (!PLACES[next] || !inLine) return;
    points.querySelectorAll<HTMLElement>("button")[next]?.focus();
    this.pin(PLACES[next]);
  };

  /** Right to left the sides of a canvas change over, and so do its points; a picture's do not. */
  private get turned(): boolean {
    return !this.over && getComputedStyle(this).direction === "rtl";
  }

  private get node(): Node {
    return isNode(this.value) ? this.value : {};
  }

  /** Pinned elsewhere, it stands right there: an offset from another edge means nothing here. */
  private pin(at: string): void {
    const now = placeOf(this.node.place);
    const [a, b] = [edgesOf(now.at), edgesOf(at)];
    this.emit(
      withPlace(this.node, {
        at,
        ...((a.x === "center") !== (b.x === "center") && { x: undefined }),
        ...((a.y === "center") !== (b.y === "center") && { y: undefined }),
      }),
    );
  }

  private points(at: string) {
    return html`<div class="pinned">
      <div
        class="points"
        role="radiogroup"
        aria-label="Pinned to"
        dir=${this.over ? "ltr" : nothing}
        @keydown=${this.key}
      >
        ${PLACES.map(
          (one) =>
            html`<button
              type="button"
              role="radio"
              aria-checked=${one === at ? "true" : "false"}
              aria-label=${words(one)}
              title=${words(one)}
              tabindex=${one === at ? 0 : -1}
              @click=${() => this.pin(one)}
            ></button>`,
        )}
      </div>
      <span aria-hidden="true">${words(at)}</span>
    </div>`;
  }

  private size(name: PlaceSize, at: string, raw: unknown) {
    const title = sizeName(name, at);
    const about = helpText("canvas", name, "place");
    const set = (value: unknown) => this.emit(withPlace(this.node, { [name]: value }));
    const classes = raw === undefined ? "" : "set";
    if (typeof raw === "object" && raw !== null)
      return optionLine(
        { hass: this.hass, links: this.links, path: [...this.path, "place", name] },
        { field: { name, title, selector: { text: {} } }, raw, value: raw, set, about, classes },
      );
    const { typing } = this;
    const text = typing?.name === name ? typing.text : raw === undefined ? "" : String(raw);
    const left = name === "width" || name === "height" ? "Its own" : "0";
    return optionRow({
      name: title,
      about,
      classes,
      control: textControl(
        title,
        /\d$/.test(text) && typing?.name !== name ? `${text} px` : text,
        (typed) => {
          this.typing = { name, text: typed };
          const next = sizeFrom(name, typed);
          if (next) set(next.value);
        },
        left,
      ),
    });
  }

  override render() {
    const { place } = this.node;
    if (!isPlain(place))
      return this.links && isGiven(place)
        ? optionRow({ name: SPOT.title, control: this.links.bound(place, SPOT.title) })
        : optionLine(
            { hass: this.hass, links: this.links, path: [...this.path, "place"] },
            {
              field: { name: "place", title: SPOT.title, selector: { object: {} } },
              raw: place,
              value: place,
              set: (next) => this.emit({ ...this.node, place: next }),
              about: helpText("canvas", "place"),
            },
          );
    const band = this.over && place === "band";
    const now = placeOf(place);
    return html`${
      this.over
        ? optionRow({
            name: "Stands",
            about: helpText("picture", "elements"),
            classes: band ? "set" : "",
            control: choiceControl(
              "Stands",
              [
                { value: "own", label: "In a place" },
                { value: "band", label: "In the band" },
              ],
              band ? "band" : undefined,
              (to) =>
                this.emit(
                  to === "band"
                    ? { ...this.node, place: "band" }
                    : withPlace({ ...this.node, place: undefined }, {}),
                ),
              { words: "In a place", value: "own" },
            ),
          })
        : nothing
    }
    ${
      band
        ? nothing
        : html`${optionRow({
            name: "Pinned to",
            about: helpFor("canvas", "at", "place")?.text.replaceAll("`", ""),
            control: this.points(now.at),
            classes: now.at === "center" ? "" : "set",
          })}
          ${PLACE_SIZES.map((name) => this.size(name, now.at, now[name]))}`
    }`;
  }
}
define("tgs-place-editor", PlaceEditor);
