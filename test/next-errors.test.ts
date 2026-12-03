import { describe, it, expect } from "vitest"
import { isNextRouterError } from "../src/utils/next-errors"

describe("isNextRouterError", () => {
  it("detects a redirect error by digest", () => {
    expect(
      isNextRouterError({ digest: "NEXT_REDIRECT;replace;/checkout" })
    ).toBe(true)
  })

  it("detects a notFound error by digest", () => {
    expect(isNextRouterError({ digest: "NEXT_NOT_FOUND" })).toBe(true)
  })

  it("ignores ordinary errors", () => {
    expect(isNextRouterError(new Error("boom"))).toBe(false)
    expect(isNextRouterError({ digest: "SOMETHING_ELSE" })).toBe(false)
  })

  it("is safe for non-object / nullish input", () => {
    expect(isNextRouterError(null)).toBe(false)
    expect(isNextRouterError(undefined)).toBe(false)
    expect(isNextRouterError("NEXT_REDIRECT")).toBe(false)
    expect(isNextRouterError(42)).toBe(false)
  })

  it("detects a Next.js 15 notFound (HTTP fallback) error by digest", () => {
    expect(isNextRouterError({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" })).toBe(
      true
    )
  })

  it("ignores a non-string digest", () => {
    expect(isNextRouterError({ digest: 123 })).toBe(false)
  })
})
