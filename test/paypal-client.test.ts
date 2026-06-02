import { describe, expect, it } from "vitest"
import { isNextRedirectError } from "../src/client/paypal"

describe("isNextRedirectError", () => {
  it("detects Next.js redirect/notFound navigation signals", () => {
    expect(isNextRedirectError({ digest: "NEXT_REDIRECT;replace;/order/confirmed" })).toBe(true)
    expect(isNextRedirectError({ digest: "NEXT_NOT_FOUND" })).toBe(true)
  })

  it("returns false for ordinary errors and non-objects", () => {
    expect(isNextRedirectError(new Error("boom"))).toBe(false)
    expect(isNextRedirectError({ digest: "SOMETHING_ELSE" })).toBe(false)
    expect(isNextRedirectError(null)).toBe(false)
    expect(isNextRedirectError("NEXT_REDIRECT")).toBe(false)
    expect(isNextRedirectError(undefined)).toBe(false)
  })
})
