import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    alias: {
      "cloudflare:workers": "/cloudflare-workers-mock.ts",
    },
  },
});