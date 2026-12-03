import { describe, it, expect, beforeEach, vi, afterEach } from "vitest"
import {
  markCartCaptured,
  wasCartCaptured,
  clearCartCaptured,
} from "../src/utils/captured-state"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("captured-state", () => {
  beforeEach(() => {
    window.sessionStorage.clear()
  })

  it("round-trips the per-cart flag", () => {
    expect(wasCartCaptured("cart_1")).toBe(false)
    markCartCaptured("cart_1")
    expect(wasCartCaptured("cart_1")).toBe(true)
    // scoped per cart id
    expect(wasCartCaptured("cart_2")).toBe(false)
    clearCartCaptured("cart_1")
    expect(wasCartCaptured("cart_1")).toBe(false)
  })

  it("ignores empty cart ids", () => {
    markCartCaptured("")
    expect(wasCartCaptured("")).toBe(false)
    expect(() => clearCartCaptured("")).not.toThrow()
  })

  it("never throws when sessionStorage is unavailable (private mode)", () => {
    const throwing = {
      getItem: () => {
        throw new Error("blocked")
      },
      setItem: () => {
        throw new Error("blocked")
      },
      removeItem: () => {
        throw new Error("blocked")
      },
    }
    vi.stubGlobal("sessionStorage", throwing)
    Object.defineProperty(window, "sessionStorage", {
      value: throwing,
      configurable: true,
    })

    expect(() => markCartCaptured("cart_1")).not.toThrow()
    expect(wasCartCaptured("cart_1")).toBe(false)
    expect(() => clearCartCaptured("cart_1")).not.toThrow()
  })
})
