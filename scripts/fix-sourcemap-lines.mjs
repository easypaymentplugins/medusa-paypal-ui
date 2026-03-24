import { readFileSync, writeFileSync } from "node:fs"

for (const file of ["dist/index.cjs", "dist/index.mjs"]) {
  const src = readFileSync(file, "utf8")
  const lines = src.split("\n")
  const seen = new Set()
  const out = lines.filter((line) => {
    if (!line.startsWith("//# sourceMappingURL=")) return true
    if (seen.has(line)) return false
    seen.add(line)
    return true
  })
  writeFileSync(file, out.join("\n"))
}
