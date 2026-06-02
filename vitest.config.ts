import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
    // Tests live in test/ (not src/) so they are not bundled by tsup nor shipped
    // in the npm tarball (files = dist + src + README + LICENSE).
  },
})
