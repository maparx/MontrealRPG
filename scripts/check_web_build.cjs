// Opens build/web in a real browser and fails unless the game starts and draws a varied picture.
//   node scripts/check_web_build.cjs [screenshot.png]
// Needs playwright or playwright-core. Set BROWSER_PATH to use an installed Chrome.
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

let playwright;
try {
  playwright = require("playwright");
} catch {
  playwright = require("playwright-core");
}

const folder = path.join(__dirname, "..", "build", "web");
const screenshot = process.argv[2] || path.join(__dirname, "..", "build", "web.png");
const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".png": "image/png" };
const START_TIMEOUT = 60_000;

const server = http.createServer((request, response) => {
  const name = path.normalize(decodeURIComponent(new URL(request.url, "http://localhost").pathname));
  const file = path.join(folder, name === "/" ? "index.html" : name);
  if (!file.startsWith(folder + path.sep) || !fs.existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(response);
});

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await playwright.chromium.launch({
    executablePath: process.env.BROWSER_PATH || undefined,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().includes("favicon")) errors.push(message.text());
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    // Godot removes its loading overlay when the game starts, and shows a notice in it when it cannot.
    const outcome = await page.waitForFunction(() => {
      if (!document.getElementById("status")) return "started";
      const notice = document.getElementById("status-notice");
      return notice && notice.innerText.trim() ? `Godot stopped: ${notice.innerText.trim()}` : false;
    }, null, { timeout: START_TIMEOUT });
    const result = await outcome.jsonValue();
    if (result !== "started") throw new Error(result);
    await page.waitForTimeout(2000);
    const image = await page.screenshot({ path: screenshot });
    const colours = await page.evaluate(async (data) => {
      const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const context = new OffscreenCanvas(64, 36).getContext("2d");
      context.drawImage(picture, 0, 0, 64, 36);
      const pixels = context.getImageData(0, 0, 64, 36).data;
      const seen = new Set();
      for (let i = 0; i < pixels.length; i += 4) seen.add(`${pixels[i] >> 4},${pixels[i + 1] >> 4},${pixels[i + 2] >> 4}`);
      return seen.size;
    }, image.toString("base64"));
    if (colours < 4) errors.push(`the picture has only ${colours} distinct colours, so the game may be blank`);
  } catch (error) {
    errors.push(error.message);
  } finally {
    await browser.close();
    server.close();
  }
  if (errors.length > 0) {
    console.error(`The browser build failed:\n- ${errors.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`The browser build starts and draws. Picture: ${screenshot}`);
}

main();
