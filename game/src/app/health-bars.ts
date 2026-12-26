import type { Game } from "./game.ts";

/** Shows the health of the hero at the lower edge, and small bars over enemies that were hit. */
export class HealthBars {
  private readonly layer: HTMLElement;
  private readonly hero: HTMLProgressElement;
  private readonly message: HTMLElement;
  private readonly enemies = new Map<string, HTMLElement>();

  constructor(layer: HTMLElement, healthLabel: string, fallenMessage: string) {
    this.layer = layer;
    this.hero = layer.querySelector("progress")!;
    this.hero.setAttribute("aria-label", healthLabel);
    this.message = layer.querySelector("p")!;
    this.message.textContent = fallenMessage;
    layer.hidden = false;
  }

  show(game: Game, aspect: number): void {
    this.hero.value = game.heroHealth;
    this.message.hidden = game.heroHealth > 0;
    const shown = new Set<string>();
    for (const { id, health, point: [x, y] } of game.enemyHealth(aspect)) {
      shown.add(id);
      let bar = this.enemies.get(id);
      if (!bar) {
        bar = document.createElement("div");
        bar.className = "enemy-health";
        this.layer.append(bar);
        this.enemies.set(id, bar);
      }
      bar.style.setProperty("--health", String(health));
      bar.style.transform = `translate(${(x + 1) * 50}vw, ${(1 - y) * 50}vh)`;
    }
    for (const [id, bar] of this.enemies) {
      if (shown.has(id)) continue;
      bar.remove();
      this.enemies.delete(id);
    }
  }
}
