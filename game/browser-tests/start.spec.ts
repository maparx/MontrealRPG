import { expect, test } from "@playwright/test";

test("the game starts without errors and draws the street", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  await expect(page.locator("#view")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const picture = await page.screenshot({ path: "test-results/start.png" });

  // A blank or broken picture has only one or two colours.
  const colours = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(64, 36).getContext("2d")!;
    context.drawImage(image, 0, 0, 64, 36);
    const pixels = context.getImageData(0, 0, 64, 36).data;
    const seen = new Set<string>();
    for (let i = 0; i < pixels.length; i += 4) seen.add(pixels.slice(i, i + 3).map((value) => value >> 4).join());
    return seen.size;
  }, picture.toString("base64"));
  expect(colours).toBeGreaterThan(6);
  expect(errors).toEqual([]);
});

test.describe("without WebGL 2", () => {
  test.use({ locale: "fr-CA" });

  test("the game explains the problem in the player's language", async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto("/");
    await expect(page.getByRole("alert")).toContainText("Ce jeu a besoin de WebGL 2");
  });
});
