import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative links let the build run from any folder of a website.
  base: "./",
  build: { target: "es2023" },
  test: { include: ["tests/**/*.test.ts"] },
});
