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
