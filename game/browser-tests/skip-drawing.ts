import type { Page } from "@playwright/test";

/**
 * Without a graphics card, one picture can take seconds, and a fight needs dozens. Tests of the controls leave the
 * drawing out, also in pages that they open. The tests with pictures cover it.
 */
export const skipDrawing = (page: Page) => page.context().addInitScript(() => {
  const nothing = () => undefined;
  Object.assign(WebGL2RenderingContext.prototype, {
    drawArrays: nothing, drawArraysInstanced: nothing, drawElements: nothing, drawElementsInstanced: nothing,
  });
});

/**
 * Lists what the game asks the graphics card. An answer from a busy card takes several frames, and finishing a shader
 * even longer, so the game has to ask everything before it starts.
 */
export async function watchQuestions(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const card = WebGL2RenderingContext.prototype, asked: string[] = Object.assign(window, { asked: [] }).asked;
    for (const question of ["getParameter", "getProgramParameter", "checkFramebufferStatus", "getError", "finish"] as const) {
      const ask = card[question] as (...given: unknown[]) => unknown;
      Object.assign(card, { [question](this: WebGL2RenderingContext, ...given: unknown[]) {
        asked.push(question);
        return ask.apply(this, given);
      } });
    }
  });
  return () => page.evaluate(() => (window as unknown as { asked: string[] }).asked);
}
