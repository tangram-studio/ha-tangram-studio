// The main page's one card, used three times: each button changes the card, and all three follow.
const box = document.querySelector(".once");
const cards = [...box.querySelectorAll("tangram-live")];
const plain = cards.map((card) => JSON.parse(card.getAttribute("component")));
const CHANGES = {
  round: (card) => ({ ...card, style: { border_radius: 28, icon_radius: 28 } }),
  value: (card) => ({ ...card, slider: { show_value: "always" } }),
  timer: (card) => ({
    ...card,
    sub_buttons: [{ icon: "mdi:timer-outline", tap_action: { action: "more-info" } }],
  }),
};
box.addEventListener("click", (event) => {
  const button = event.target.closest("[data-change]");
  if (!button) return;
  button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
  const on = [...box.querySelectorAll("[aria-pressed=true]")].map((one) => one.dataset.change);
  cards.forEach((card, index) =>
    card.setAttribute(
      "component",
      JSON.stringify(on.reduce((made, change) => CHANGES[change](made), plain[index])),
    ),
  );
});
