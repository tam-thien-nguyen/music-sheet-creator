import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { projects: ["packages/score", "apps/web", "apps/worker"] },
});
