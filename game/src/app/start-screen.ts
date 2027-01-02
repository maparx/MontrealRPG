import { isPressed } from "./controls.ts";
import type { TextKey } from "./text.ts";

/** Waits for the player to start the chapter, or to go on. The first press also allows sound. Returns whether to go on from the save. */
export function askToStart(hasSave: boolean, label: (key: TextKey) => string): Promise<boolean> {
  const screen = document.querySelector<HTMLDialogElement>("#start")!;
  screen.querySelector("h1")!.textContent = document.title = label("title");
  screen.querySelector("p")!.textContent = label("savedByItself");
  const [goOn, begin] = screen.querySelectorAll("button") as unknown as [HTMLButtonElement, HTMLButtonElement];
  goOn.textContent = label("continueGame");
  begin.textContent = label(hasSave ? "newGame" : "startGame");
  goOn.hidden = !hasSave;
  screen.addEventListener("cancel", (event) => event.preventDefault()); // Escape has nothing to go back to.
  screen.showModal();
  (hasSave ? goOn : begin).focus();
  return new Promise((resolve) => {
    let isOpen = true;
    const choose = (isGoingOn: boolean) => {
      isOpen = false;
      screen.close();
      resolve(isGoingOn);
    };
    goOn.addEventListener("click", () => choose(true));
    begin.addEventListener("click", () => choose(false));
    // A gamepad presses the button that has the focus, and the stick or cross changes it.
    let wasPressed = true, wasMoved = true;
    const look = () => {
      if (!isOpen) return;
      const press = isPressed(0), move = isPressed(12) || isPressed(13);
      if (move && !wasMoved && hasSave) (document.activeElement === goOn ? begin : goOn).focus();
      if (press && !wasPressed) (document.activeElement === begin ? begin : hasSave ? goOn : begin).click();
      [wasPressed, wasMoved] = [press, move];
      requestAnimationFrame(look);
    };
    look();
  });
}
