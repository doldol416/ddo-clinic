import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    // Makes the values in .env.local available to the tests
    env: loadEnv("test", process.cwd(), ""),
    include: ["tests/**/*.test.ts"],
  },
});
