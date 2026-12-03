import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    // jsdom (not node): this is a React component library, so component/hook
    // tests need a DOM. The framework-agnostic client tests run fine under it too.
    environment: "jsdom",
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
  },
})
