import { defineConfig, type Options } from "tsup"

const shared: Options = {
  format: ["cjs", "esm"],
  outExtension({ format }) {
    return { js: format === "esm" ? ".mjs" : ".cjs" }
  },
  dts: true,
  splitting: false,
  sourcemap: true,
  external: ["react", "react-dom", "next"],
}

// Two entries with different RSC semantics:
// - index: bundles the React client components, so the emitted bundle must keep
//   the "use client" directive (tsup/esbuild strips per-file directives when
//   bundling, so we re-add it as a banner on this entry only).
// - order: server-safe helpers (no React) — must NOT be marked "use client" so
//   it can be imported from Next.js server components.
export default defineConfig([
  {
    ...shared,
    entry: ["src/index.ts"],
    clean: true,
    banner: { js: '"use client";' },
  },
  {
    ...shared,
    entry: ["src/order.ts"],
    clean: false,
  },
])
