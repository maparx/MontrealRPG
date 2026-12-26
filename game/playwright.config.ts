import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:4173";

// Runs against the finished build, so run `npm run build` first.
export default defineConfig({
  testDir: "browser-tests",
  forbidOnly: true,
  // Drawing in software takes many seconds for one frame.
  timeout: 120_000,
  // Pictures that Matth has approved by merging them. `npm run approve-pictures` replaces them.
  snapshotPathTemplate: "browser-tests/approved/{arg}{ext}",
  expect: {
    timeout: 60_000,
    toHaveScreenshot: {
      // Strict, because drawing in software repeats exactly. A barrel that moves 20 cm changes 0.27% of the street.
      threshold: 0.005, // how different one pixel may be, from 0 to 1. This allows for rounding
      maxDiffPixelRatio: 0.001,
    },
  },
  use: {
    baseURL: url,
    viewport: { width: 1280, height: 720 },
    // Draws in software, so it works without a graphics card.
    launchOptions: { args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] },
  },
  webServer: { command: "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort", url },
});
