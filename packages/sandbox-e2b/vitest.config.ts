import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: { FORCE_COLOR: "1" },
    testTimeout: 60_000,
    server: {
      deps: {
        // The mock re-exports the real SDK; load it outside Vite so its own
        // `@vercel/sandbox` import isn't replaced by the mock itself.
        external: [/vercel-sandbox-mock/],
      },
    },
  },
});
