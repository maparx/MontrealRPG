import { type Page, expect, test } from "@playwright/test";

/** Letters look different on every computer, so they stay out of the approved pictures. */
const hideControls = (page: Page) => page.addStyleTag({ content: "#controls { display: none }" });

test("the speed test measures both qualities", async ({ page }) => {
  test.setTimeout(300_000); // full-size pictures, drawn in software
  await page.goto("/speed-test.html?seconds=0.1");
  await page.getByRole("button", { name: "Start the test" }).click();
  await expect(page.getByRole("status")).toHaveText("Finished", { timeout: 280_000 });
  await expect(page.getByRole("heading", { name: "Phone quality, 1600 × 900" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Computer quality, 1920 × 1080" })).toBeVisible();
  await expect(page.getByText(/^Graphics card: ./)).toBeVisible();
  await page.screenshot({ path: "test-results/speed-test.png", fullPage: true });
});

test("the gallery shows the model that its address names", { tag: "@picture" }, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto("/gallery.html?time=5#knight");
  await expect(page.locator("#view")).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 90_000 });
  await expect(page.getByLabel("Model")).toHaveValue("knight");
  await expect(page.getByLabel("Animation")).toHaveValue("idle");
  expect(errors).toEqual([]);
  await hideControls(page);
  await expect(page).toHaveScreenshot("knight.png");
});

// So much ground is in view here that the engine cannot keep all of it. It used to paint while it was drawing.
test("a building seen from afar draws without errors", { tag: "@picture" }, async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("INVALID_OPERATION")) problems.push(message.text());
  });
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto("/gallery.html?time=5#corner-house");
  await expect(page.locator("#view")).toHaveAttribute("data-draw-calls", /^\d+$/, { timeout: 60_000 });
  expect(problems).toEqual([]);
  await hideControls(page);
  await expect(page).toHaveScreenshot("corner-house.png");
});
