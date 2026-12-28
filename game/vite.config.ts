import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative links let the build run from any folder of a website.
  base: "./",
  build: {
    target: "es2023",
    // The game, and the pages in `src/tools/` that help to make it.
    rolldownOptions: { input: ["index.html", "gallery.html", "editor.html", "speed-test.html"] },
  },
  test: { include: ["tests/**/*.test.ts"] },
});
