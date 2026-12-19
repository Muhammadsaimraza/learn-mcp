import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    resolve: {
      alias: {
        "cloudflare:workers": new URL("./src/workflows/cloudflare-workers-mock.ts", import.meta.url).pathname,
      },
    },
  },
});