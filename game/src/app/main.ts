import street from "../../content/scenes/test-street.json";
import { GraphicsUnavailableError, Renderer } from "../engine/renderer.ts";
import type { Scene } from "../engine/scene.ts";
import { chooseLanguage, text } from "./text.ts";

const language = chooseLanguage(navigator.languages);
document.documentElement.lang = language;

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const message = document.querySelector<HTMLElement>("#message")!;

try {
  const renderer = new Renderer(canvas);
  new ResizeObserver(() => renderer.draw(street as unknown as Scene)).observe(canvas);
} catch (error) {
  if (!(error instanceof GraphicsUnavailableError)) throw error;
  canvas.hidden = true;
  message.textContent = text(language, "graphicsUnavailable");
  message.hidden = false;
}
