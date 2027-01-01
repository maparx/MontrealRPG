import { type Page, expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { skipDrawing } from "./skip-drawing.ts";

/** Letters look different on every computer, so they stay out of the approved pictures. */
const hideControls = (page: Page) => page.addStyleTag({ content: "#controls { display: none }" });

test("the speed test measures both qualities, in each kind of scene, and names its version", async ({ page }) => {
  test.setTimeout(240_000); // draws in software, and each scene paints its ground first
  await page.goto("/speed-test.html?quick");
  await expect(page.getByRole("status")).toHaveText(/^Version: \w+$/);
  await page.getByRole("button", { name: "Start the test" }).click();
  await expect(page.getByRole("status")).toHaveText("Finished", { timeout: 220_000 });
  for (const name of [
    "Phone quality, cemetery path, 1280 × 720", "Phone quality, other world, ground turned, 1280 × 720", "Phone quality, fight, 1280 × 720",
    "Phone quality, large map, 1600 × 900", "Computer quality, quiet street, 1920 × 1080",
  ]) await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Slowest frames, and when")).toHaveCount(5);
  await expect(page.getByText(/^Graphics card: ./)).toBeVisible();
  await expect(page.getByText(/^Browser: .*Chrome/)).toBeVisible();
  await expect(page.getByText(/^Version: \w+$/)).toBeVisible();
  await page.screenshot({ path: "test-results/speed-test.png", fullPage: true });
});

test("the gallery shows the model that its address names", { tag: "@picture" }, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto("/gallery.html?time=5#warrior");
  await expect(page.locator("#view")).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 90_000 });
  await expect(page.getByLabel("Model")).toHaveValue("warrior");
  await expect(page.getByLabel("Animation")).toHaveValue("idle");
  expect(errors).toEqual([]);
  await hideControls(page);
  await expect(page).toHaveScreenshot("warrior.png");
});

// So much ground is in view here that the engine cannot keep all of it. It used to paint while it was drawing.
test.describe("on a phone", () => {
  test.use({ hasTouch: true }); // paints the ground with less detail, which takes half the time
  test("a building seen from afar draws without errors", { tag: "@picture" }, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("INVALID_OPERATION")) problems.push(message.text());
    });
    await page.setViewportSize({ width: 640, height: 400 });
    await page.goto("/gallery.html?time=5#corner-house");
    await expect(page.locator("#view")).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 90_000 });
    expect(problems).toEqual([]);
    await hideControls(page);
    await expect(page).toHaveScreenshot("corner-house.png");
  });
});

test("the editor changes a place, refuses mistakes, keeps the changes and saves them", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await skipDrawing(page);
  await page.goto("/editor.html?place=street-corner");
  const view = page.locator("#view"), status = page.getByRole("status"), press = (name: RegExp) => page.getByRole("button", { name }).click();
  await expect(view).toHaveAttribute("data-draw-calls", /^\d+$/);
  const count = Number(await view.getAttribute("data-things")), expectThings = (things: number) => expect(view).toHaveAttribute("data-things", String(things));

  await page.getByLabel("Model").selectOption("corner-house");
  await press(/^Add/);
  await expect(status).toContainText("It does not fit there");
  await expectThings(count);

  await page.getByLabel("Model").selectOption("barrel");
  await press(/^Add/);
  await expectThings(count + 1);
  const before = await status.textContent();
  await page.mouse.move(640, 355);
  await page.mouse.down();
  await page.mouse.move(760, 420, { steps: 3 });
  await page.mouse.up();
  await expect(status).toHaveText(/^barrel: /);
  await expect(status).not.toHaveText(before!);
  await page.keyboard.press("Control+z");
  await expect(status).toHaveText(before!);

  await page.reload();
  await expect(view).toHaveAttribute("data-draw-calls", /^\d+$/);
  await expectThings(count + 1);
  const download = page.waitForEvent("download");
  await press(/^Save/);
  const file = await download;
  expect(file.suggestedFilename()).toBe("street-corner.json");
  expect(JSON.parse(readFileSync(await file.path(), "utf8")).models).toHaveLength(count + 1);

  const game = page.waitForEvent("popup");
  await press(/^Play/);
  await expect((await game).locator("#view")).toHaveAttribute("data-hero", /,/);
  await press(/^Start over/);
  await expectThings(count);
  await page.locator("#file").setInputFiles({ name: "wrong.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(status).toContainText("not a place");
  expect(errors).toEqual([]);
});
