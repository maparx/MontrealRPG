import type { Power } from "./game.ts";
import type { TextKey } from "./text.ts";

/** Shows how soon the ground can be turned again, and names the key until the player has used it. Pressing the button counts as the key. */
export class PowerButton {
  private readonly button: HTMLButtonElement;
  private readonly hint: HTMLElement;
  private readonly label: (key: TextKey) => string;

  constructor(button: HTMLButtonElement, hint: HTMLElement, label: (key: TextKey) => string, press: () => void) {
    this.button = button;
    this.hint = hint;
    this.label = label;
    button.title = label("turnGround");
    button.setAttribute("aria-label", button.title);
    button.addEventListener("click", press);
    button.addEventListener("mousedown", (event) => event.preventDefault()); // Else the button keeps the focus, and the space bar presses it.
  }

  show(power: Power | undefined): void {
    const { button, hint } = this;
    button.hidden = power === undefined;
    button.style.setProperty("--share", String(power?.share ?? 0));
    button.classList.toggle("ready", power?.share === 1);
    const text = power?.hint === undefined ? "" : this.label(power.hint === "turn" ? "hintTurn" : "hintDrain");
    hint.hidden = text === "";
    if (hint.textContent !== text) hint.textContent = text;
  }
}
