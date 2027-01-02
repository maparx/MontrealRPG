import { expect, test } from "@playwright/test";
import corner from "../content/places/street-corner.json" with { type: "json" };
import type { PlaceFile } from "../src/core/place.ts";
import { PATH_LENGTH, makeFirstLook, onPath } from "../src/tools/make-first-look.ts";
import { skipDrawing, watchQuestions } from "./skip-drawing.ts";

// Budgets from docs/plans/custom-engine.md.
const ENVERS = makeFirstLook(corner.scatter as unknown as PlaceFile["scatter"], "envers");
const CROSSING = makeFirstLook(corner.scatter as unknown as PlaceFile["scatter"], "montreal").crossing!;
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
  await page.goto("/?place=street-corner&time=14.5");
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
  await page.goto("/?place=street-corner&peaceful");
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
  const questions = await watchQuestions(page);
  await page.goto("/?place=street-corner");
  const view = page.locator("#view");
  await expect(view).toHaveAttribute("data-enemies", "20", { timeout: 60_000 });
  const before = await questions();
  await expect(page.getByRole("progressbar", { name: "Health" })).toBeVisible();
  await page.keyboard.down("Space");
  await expect(page.locator(".enemy-health").first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(async () => Number(await view.getAttribute("data-enemies")), { timeout: 60_000 }).toBeLessThan(20);
  await page.keyboard.up("Space");
  expect((await questions()).slice(before.length)).toEqual([]);
  expect(errors).toEqual([]);
});

test("a house opens when the hero walks behind it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  const questions = await watchQuestions(page);
  await page.goto("/?place=street-corner&peaceful");
  const view = page.locator("#view");
  await expect(view).toHaveAttribute("data-opening", "false", { timeout: 60_000 });
  const before = await questions();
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
  expect((await questions()).slice(before.length)).toEqual([]);
  expect(errors).toEqual([]);
});

test("the hero crosses into the other world at the mausoleum, and back", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  await page.goto("/?place=first-look");
  const view = page.locator("#view"), hero = () => view.getAttribute("data-hero");
  const crossings = (count: number) => expect(view).toHaveAttribute("data-crossings", String(count), { timeout: 60_000 });
  await crossings(0);
  // The door is straight up from the start of the path. The hero stops there, and goes on after the crossing.
  await page.keyboard.down("w");
  await crossings(1);
  await page.keyboard.up("w");
  await expect(view).toHaveAttribute("data-other-world-ready", "true");
  const [x, y] = (await hero())!.split(",").map(Number) as [number, number], { at, reach } = CROSSING;
  expect(Math.hypot(x - at[0], y - at[1])).toBeLessThan(reach + 0.8);
  // Away from the door and back, with the mouse alone.
  await page.mouse.move(160, 170);
  await page.mouse.down();
  await expect.poll(async () => Number((await hero())!.split(",")[1]), { intervals: [100], timeout: 60_000 }).toBeGreaterThan(at[1] + 3.5);
  await page.mouse.move(160, 20);
  await crossings(2);
  await page.mouse.up();
  expect(errors).toEqual([]);
});

test("the hero dashes over the gap and back, and the zoom stays after loading again", async ({ page }) => {
  const errors: string[] = [], [near, far] = ENVERS.gaps![0]!.sides;
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  await page.goto(`/?place=first-look-envers&at=${near.join()}`);
  const view = page.locator("#view");
  const reaches = (spot: readonly [number, number]) => expect.poll(async () => {
    const [x, y] = ((await view.getAttribute("data-hero")) ?? "0,0").split(",").map(Number) as [number, number];
    return Math.hypot(x - spot[0], y - spot[1]);
  }, { intervals: [100], timeout: 60_000 }).toBeLessThan(0.8);
  await reaches(near);
  // The other side is straight up on the screen. The keyboard alone goes there, and the mouse alone comes back.
  await page.keyboard.down("w");
  await page.keyboard.press("Space");
  await page.keyboard.up("w");
  await reaches(far);
  await page.waitForTimeout(3000);
  await page.mouse.click(160, 160, { button: "right" });
  await reaches(near);
  const zoom = () => view.getAttribute("data-zoom"), before = await zoom();
  await page.mouse.wheel(0, -300);
  await expect.poll(zoom, { timeout: 30_000 }).not.toBe(before);
  const chosen = await zoom();
  await page.reload();
  await expect(view).toHaveAttribute("data-zoom", chosen!, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test("the hero turns the ground to pass the hedge, and a lamp makes the power ready again", async ({ page }) => {
  const errors: string[] = [], [pathX, pathY] = onPath(40.5), start = [pathX - 0.6, pathY + 0.6] as const; // beside the lamp
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  await page.goto(`/?place=first-look-envers&at=${start.join()}`);
  const view = page.locator("#view"), hint = page.locator("#hint"), power = async () => Number(await view.getAttribute("data-power"));
  // How far the hero has come along the path, which leads straight up on the screen.
  const along = async () => {
    const [x, y] = ((await view.getAttribute("data-hero")) ?? start.join()).split(",").map(Number) as [number, number];
    return 40.5 + (start[0] - x + start[1] - y) * Math.SQRT1_2;
  };
  const holdUntil = async (key: string, reached: () => Promise<boolean>) => {
    await page.keyboard.down(key);
    await expect.poll(reached, { intervals: [100], timeout: 60_000 }).toBe(true);
    await page.keyboard.up(key);
  };
  await expect(hint).toContainText("turn the ground", { timeout: 60_000 });
  // Use the power up, and drain the lamp beside the path.
  await page.keyboard.press("e");
  await expect(view).toHaveAttribute("data-circle", "4.5", { timeout: 30_000 });
  await expect(hint).toContainText("drain the lamp");
  expect(await power()).toBeLessThan(1);
  await page.keyboard.press("e");
  await expect.poll(power).toBe(1);
  await expect(hint).toBeHidden();
  // The hedge stops the hero until the ground is turned, here with the button for the mouse.
  await holdUntil("w", async () => (await along()) > 47.5);
  await page.keyboard.down("w");
  await page.waitForTimeout(1500);
  expect(await along()).toBeLessThan(50);
  await page.getByRole("button", { name: "Turn the ground (E)" }).click();
  await expect.poll(along, { intervals: [100], timeout: 60_000 }).toBeGreaterThan(52);
  await page.keyboard.up("w");
  expect(errors).toEqual([]);
});

test("a way leads to the next map, and the hero can turn the ground only after standing on both sides", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  await page.goto("/?place=underground-envers&at=105,12");
  const view = page.locator("#view"), attribute = (name: string, value: string) => expect(view).toHaveAttribute(name, value, { timeout: 60_000 });
  await attribute("data-maps", "0");
  await page.keyboard.down("w");
  await page.keyboard.down("a"); // left and up on the screen is straight up the stairs
  await attribute("data-maps", "1");
  await page.keyboard.up("a");
  await attribute("data-power", "");
  // The door of the mausoleum is straight up from where the hero arrives.
  await attribute("data-crossings", "1");
  await page.keyboard.up("w");
  await page.keyboard.down("s");
  await page.waitForTimeout(3000);
  await page.keyboard.up("s");
  await page.keyboard.down("w");
  await attribute("data-crossings", "2");
  await page.keyboard.up("w");
  await attribute("data-power", "1.00");
  expect(errors).toEqual([]);
});

test("the ground that is turned shows the other world inside a seam", { tag: "@picture" }, async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 450 });
  await page.goto(`/?place=first-look-envers&time=5&at=${onPath(47.5).join()}&turned=2`);
  await expect(page.locator("#view")).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 90_000 });
  expect(Number(await page.locator("#view").getAttribute("data-draw-calls"))).toBeLessThan(MOST_DRAW_CALLS);
  await expect(page).toHaveScreenshot("turned-ground.png");
});

test("halfway through the crossing, both worlds show the same mausoleum", { tag: "@picture" }, async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 450 });
  await page.goto(`/?place=first-look&time=5&at=${CROSSING.at.join()}&crossed=0.6`);
  await expect(page.locator("#view")).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 90_000 });
  await expect(page).toHaveScreenshot("crossing.png");
});

for (const [name, place, spot, at] of [
  ["first-look", "first-look", "mausoleum", onPath(27)], ["first-look-envers", "first-look-envers", "overlook", onPath(PATH_LENGTH)],
  ["gap", "first-look-envers", "gap", ENVERS.gaps![0]!.sides[0]],
  ["underground", "underground", "wall of roots", [107.5, 140]], ["underground-envers", "underground-envers", "second station", [52.5, 49]],
  ["mountain", "mountain", "foot of the mountain", [155, 145]], ["mountain-envers", "mountain-envers", "terrace", [45, 99]],
] as const) {
  test(`${name} looks as approved at the ${spot}`, { tag: "@picture" }, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`/?place=${place}&time=5&at=${at.join()}`);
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
  const questions = await watchQuestions(page);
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

test("the chapter starts, the hero reads, and the game goes on there after loading again", async ({ page }) => {
  const errors: string[] = [], downloads: Promise<number>[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => downloads.push(response.body().then(({ length }) => length, () => 0)));
  await page.setViewportSize({ width: 640, height: 360 });
  await skipDrawing(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Continue" })).toBeHidden();
  await page.getByRole("button", { name: "Start" }).click();
  const view = page.locator("#view"), prompt = page.locator("#act"), sheet = page.locator("#page");
  await expect(view).toHaveAttribute("data-place", "underground", { timeout: 60_000 });
  expect((await Promise.all(downloads)).reduce((sum, length) => sum + length, 0)).toBeLessThan(MOST_FIRST_DOWNLOAD);
  // The work order hangs beside the first steps, straight up and a little to the right.
  await page.keyboard.down("w");
  await expect(prompt).toContainText("Work order", { timeout: 60_000 });
  await page.keyboard.up("w");
  await page.keyboard.press("f");
  await expect(sheet).toContainText("Take no pictures");
  const spot = await view.getAttribute("data-hero");
  await page.keyboard.press("f");
  await expect(sheet).toBeHidden();
  await prompt.click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("chapter") ?? "{}") as { progress?: { found: string[] } });
  await expect.poll(async () => (await saved()).progress?.found, { timeout: 60_000 }).toEqual(["work-order"]);
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(view).toHaveAttribute("data-place", "underground", { timeout: 60_000 });
  const [x, y] = (await view.getAttribute("data-hero"))!.split(",").map(Number), [oldX, oldY] = spot!.split(",").map(Number);
  expect(Math.hypot(x! - oldX!, y! - oldY!)).toBeLessThan(0.5);
  await page.reload();
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(view).toHaveAttribute("data-hero", "170.00,172.50", { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test("a locked gate opens with the keys, and a save restores the other world and the power", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await skipDrawing(page);
  const view = page.locator("#view"), prompt = page.locator("#act"), voice = page.locator("#voice"), goOn = page.getByRole("button", { name: "Continue" });
  const keep = (save: object) => page.evaluate((text) => localStorage.setItem("chapter", text), JSON.stringify({ version: 1, turn: -Math.PI / 2, ...save }));
  // Opening one place alone does not touch the save, so it can be prepared there.
  const prepare = async (save: object) => {
    await page.goto("/?place=underground-envers&at=105,16.5");
    await expect(prompt).toContainText("Iron gate", { timeout: 60_000 });
    await keep(save);
  };
  await prepare({});
  await page.keyboard.press("f");
  await expect(voice).toContainText("Locked");
  await prepare({ place: "underground-envers", at: [105, 16.5], canTurn: false, progress: { found: ["keys"], opened: [], heard: [] } });
  await page.goto("/");
  await goOn.click();
  await expect(prompt).toContainText("Iron gate", { timeout: 60_000 });
  await prompt.click();
  await expect(voice).toContainText("keys fits");
  await expect(prompt).toBeHidden();
  await page.keyboard.down("w");
  await page.keyboard.down("a"); // straight up the stairs
  await expect(view).toHaveAttribute("data-place", "first-look-envers", { timeout: 60_000 });
  await page.keyboard.up("w");
  await page.keyboard.up("a");
  await expect(view).toHaveAttribute("data-power", "");

  await prepare({ place: "first-look-envers", at: onPath(30), canTurn: true, progress: { found: [], opened: ["stairs-gate"], heard: [] } });
  await page.goto("/");
  await goOn.click();
  await expect(view).toHaveAttribute("data-place", "first-look-envers", { timeout: 60_000 });
  await expect(view).toHaveAttribute("data-power", "1.00");
});

test("the player can turn the sound on and off, and the game remembers it", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Sound is not available")) problems.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 180 });
  await skipDrawing(page);
  await page.goto("/?place=street-corner");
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
