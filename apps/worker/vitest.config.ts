import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          APP_PASSWORD: "a password for tests",
          YOUTUBE_URL: "https://youtube.test",
          YOUTUBE_KEY: "test-key",
          TRANSCRIBER_URL: "https://transcriber.test",
          TRANSCRIBER_KEY: "other-key",
        },
      },
    }),
  ],
});
