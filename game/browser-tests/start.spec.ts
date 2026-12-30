import { expect, test } from "@playwright/test";
import { PATH_LENGTH, onPath } from "../src/tools/make-first-look.ts";
import { skipDrawing } from "./skip-drawing.ts";

// Budgets from docs/plans/custom-engine.md.
const MOST_DRAW_CALLS = 500;
const MOST_FIRST_DOWNLOAD = 15_000_000;

test("the game starts without errors, draws the street and stays within its budgets", { tag: "@picture" }, async ({ page }) => {
  const downloads: Promise<number>[] = [];
  page.on("response", (response) => downloads.push(response.body().then(({ length }) => length)));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  // At this moment the stand-in figure walks back past the fire and has left prints in the snow.
  await page.goto("/?time=14.5");
  const view = page.locator("#view");
  await expect(view).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 90_000 });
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
  expect(Number(await view.getAttribute("data-draw-calls"))).toBeLessThan(MOST_DRAW_CALLS);
  const downloaded = (await Promise.all(downloads)).reduce((sum, length) => sum + length, 0);
  expect(downloaded).toBeGreaterThan(1_000_000);
  expect(downloaded).toBeLessThan(MOST_FIRST_DOWNLOAD);
  await expect(page).toHaveScreenshot("street-corner.png");
});

test("the Montreal street looks as approved", { tag: "@picture" }, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?place=montreal-street&time=5");
  const view = page.locator("#view");
  await expect(view).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 90_000 });
  expect(errors).toEqual([]);
  expect(Number(await view.getAttribute("data-draw-calls"))).toBeLessThan(MOST_DRAW_CALLS);
  await expect(page).toHaveScreenshot("montreal-street.png");
});

test("the ground reaches the horizon when the camera looks along it", { tag: "@picture" }, async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 450 });
  await page.goto("/?place=plateau-block&low&time=5");
  await expect(page.locator("#view")).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 90_000 });
  await expect(page).toHaveScreenshot("horizon.png");
});

test("the player can walk with the keyboard and the mouse", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  await page.goto("/?peaceful");
  const view = page.locator("#view");
  await expect(view).toHaveAttribute("data-hero", /,/, { timeout: 60_000 });
  const path: string[] = [];
  const place = async (): Promise<[number, number]> => {
    const hero = (await view.getAttribute("data-hero"))!;
    if (path.at(-1) !== hero) path.push(hero);
    return hero.split(",").map(Number) as [number, number];
  };
  const waitUntil = (check: (x: number, y: number) => boolean) =>
    expect.poll(async () => check(...await place()), { intervals: [250], timeout: 40_000 }).toBe(true);
  const [startX, startY] = await place();
  try {
    // Right on the screen is towards lower x and higher y on the map.
    await page.keyboard.down("d");
    await waitUntil((x, y) => x < startX - 0.5 && y > startY + 0.5);
    await page.keyboard.up("d");
    // The lower edge of the picture is nearer to the camera, where x and y are higher.
    const [, turnY] = await place();
    await page.mouse.move(160, 165);
    await page.mouse.down();
    await waitUntil((x, y) => x > startX && y > turnY + 1.5);
    await page.mouse.up();
  } finally {
    await info.attach("path", { body: path.join("\n") });
    console.log(`The hero went ${path.join(" ")}`);
  }
});

test("enemies come, and holding the strike key makes them fall", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  await page.goto("/");
  const view = page.locator("#view");
  await expect(view).toHaveAttribute("data-enemies", "20", { timeout: 60_000 });
  await expect(page.getByRole("progressbar", { name: "Health" })).toBeVisible();
  await page.keyboard.down("Space");
  await expect(page.locator(".enemy-health").first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(async () => Number(await view.getAttribute("data-enemies")), { timeout: 60_000 }).toBeLessThan(20);
  await page.keyboard.up("Space");
  expect(errors).toEqual([]);
});

test("a house opens when the hero walks behind it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  await page.goto("/?peaceful");
  const view = page.locator("#view");
  await expect(view).toHaveAttribute("data-opening", "false", { timeout: 60_000 });
  // Around the corner and up the lane, then along the edge of the map.
  for (const [key, x, y] of [["a", 20, 3], ["w", 13.5, 2]] as const) {
    await page.keyboard.down(key);
    await expect.poll(async () => {
      const [heroX, heroY] = (await view.getAttribute("data-hero"))!.split(",").map(Number) as [number, number];
      return (key === "a" ? heroX > x : heroX < x) && heroY < y;
    }, { intervals: [100], timeout: 60_000 }).toBe(true);
    await page.keyboard.up(key);
  }
  await expect(view).toHaveAttribute("data-opening", "true");
  expect(errors).toEqual([]);
});

for (const [name, spot] of [["first-look", "mausoleum"], ["first-look-envers", "overlook"]] as const) {
  test(`${name} looks as approved at the ${spot}`, { tag: "@picture" }, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`/?place=${name}&time=5&at=${(spot === "overlook" ? onPath(PATH_LENGTH) : onPath(27)).join()}`);
    await expect(page.locator("#view")).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 90_000 });
    expect(Number(await page.locator("#view").getAttribute("data-draw-calls"))).toBeLessThan(MOST_DRAW_CALLS);
    await expect(page).toHaveScreenshot(`${name}.png`);
    expect(errors).toEqual([]);
  });
}

for (const [name, metres] of [["test-area", 40], ["plateau-block", 15], ["plateau-block&season=summer", 15]] as const) test(`${name} loads as the hero walks`, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  // An answer from a busy graphics card takes several frames, so the game asks its questions before it starts.
  await page.addInitScript(() => {
    const card = WebGL2RenderingContext.prototype, asked: string[] = Object.assign(window, { asked: [] }).asked;
    for (const question of ["getParameter", "checkFramebufferStatus", "getError", "finish"] as const) {
      const ask = card[question] as (...given: unknown[]) => unknown;
      Object.assign(card, { [question](this: WebGL2RenderingContext, ...given: unknown[]) {
        asked.push(question);
        return ask.apply(this, given);
      } });
    }
  });
  const questions = () => page.evaluate(() => (window as unknown as { asked: string[] }).asked);
  await page.goto(`/?place=${name}&peaceful`);
  const view = page.locator("#view");
  await expect(view).toHaveAttribute("data-hero", /,/, { timeout: 60_000 });
  const place = async () => Number((await view.getAttribute("data-hero"))!.split(",")[0]);
  const start = await place(), before = await questions();
  await page.keyboard.down("s");
  await page.keyboard.down("a");
  await expect.poll(place, { timeout: 90_000 }).toBeGreaterThan(start + metres);
  expect((await questions()).slice(before.length)).toEqual([]);
  expect(errors).toEqual([]);
});

test("the player can turn the sound on and off, and the game remembers it", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Sound is not available")) problems.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  await page.goto("/");
  const button = page.getByRole("button", { name: "Sound" });
  await expect(button).toHaveAttribute("aria-pressed", "false", { timeout: 60_000 });
  // The first click anywhere starts the sound.
  await page.locator("#view").click({ position: { x: 20, y: 20 } });
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("m");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(button).toBeVisible({ timeout: 60_000 });
  await page.locator("#view").click({ position: { x: 20, y: 20 } });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(problems).toEqual([]);
});

test("the game explains a failed download", async ({ page }) => {
  await page.route("**/models/*", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("could not load");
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
