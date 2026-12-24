import type { SoundPlayer } from "../engine/sound-player.ts";
import type { TextKey } from "./text.ts";

const STORED = "sound"; // the name under which the browser remembers the player's choice

function readChoice(): boolean {
  try {
    return localStorage.getItem(STORED) !== "off";
  } catch {
    return true; // some private windows refuse storage
  }
}

function storeChoice(wanted: boolean): void {
  try {
    localStorage.setItem(STORED, wanted ? "on" : "off");
  } catch {
    // The choice then lasts until the page closes.
  }
}

/** Lets the player turn sound on and off with a button or the M key, and pauses it while the page is hidden. */
export function addSoundSwitch(
  button: HTMLButtonElement, player: SoundPlayer, label: (key: TextKey) => string,
): void {
  let wanted = readChoice();
  let playing = false; // stays false until the first click or key, because browsers do not allow sound before it

  const update = () => {
    const change = playing && !document.hidden ? player.resume() : player.pause();
    change.catch((error: unknown) => console.warn("Sound is not available", error));
    button.setAttribute("aria-pressed", String(playing));
    button.title = label(playing ? "turnSoundOff" : "turnSoundOn");
  };
  const toggle = () => {
    wanted = playing = !playing;
    storeChoice(wanted);
    update();
  };

  button.setAttribute("aria-label", label("sound"));
  button.addEventListener("click", toggle);
  addEventListener("click", ({ target }) => {
    if (!wanted || playing || button.contains(target as Node)) return;
    playing = true;
    update();
  });
  addEventListener("keydown", ({ key, repeat, ctrlKey, altKey, metaKey }) => {
    if (key.toLowerCase() === "m" && !repeat && !ctrlKey && !altKey && !metaKey) toggle();
  });
  document.addEventListener("visibilitychange", update);
  update();
  button.hidden = false;
}
