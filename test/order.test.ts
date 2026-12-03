import { describe, it, expect, afterEach, vi } from "vitest"
import {
  getPaymentLabel,
  fetchPayPalConfig,
  PAYPAL_WALLET_PROVIDER_ID,
  PAYPAL_CARD_PROVIDER_ID,
} from "../src/order"

function configResponse(body: unknown, init?: { status?: number }) {
  const status = init?.status ?? 200
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("getPaymentLabel", () => {
  it("prefers the admin-configured title for the PayPal providers", () => {
    const titles = { paypal_title: "Pay with PayPal", card_title: "Bank Card" }
    expect(getPaymentLabel(PAYPAL_WALLET_PROVIDER_ID, "ignored", titles)).toBe(
      "Pay with PayPal"
    )
    expect(getPaymentLabel(PAYPAL_CARD_PROVIDER_ID, "ignored", titles)).toBe(
      "Bank Card"
    )
  })

  it("falls back to the built-in titles when no admin titles are supplied", () => {
    expect(getPaymentLabel(PAYPAL_WALLET_PROVIDER_ID)).toBe("PayPal")
    expect(getPaymentLabel(PAYPAL_CARD_PROVIDER_ID)).toBe(
      "Credit or Debit Card"
    )
  })

  it("falls back to the built-in titles for blank/whitespace admin titles", () => {
    const titles = { paypal_title: "   ", card_title: null }
    expect(getPaymentLabel(PAYPAL_WALLET_PROVIDER_ID, undefined, titles)).toBe(
      "PayPal"
    )
    expect(getPaymentLabel(PAYPAL_CARD_PROVIDER_ID, undefined, titles)).toBe(
      "Credit or Debit Card"
    )
  })

  it("uses the caller fallback for non-PayPal providers, then the raw id", () => {
    expect(getPaymentLabel("pp_stripe_stripe", "Stripe")).toBe("Stripe")
    expect(getPaymentLabel("pp_stripe_stripe")).toBe("pp_stripe_stripe")
  })

  it("never throws on a missing provider id", () => {
    expect(getPaymentLabel(undefined, "Manual")).toBe("Manual")
    expect(getPaymentLabel(null)).toBe("")
  })
})

describe("fetchPayPalConfig", () => {
  it("returns the admin titles on success and sends the publishable key", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      configResponse({
        paypal_title: "Pay with PayPal",
        card_title: "Bank Card",
        client_id: "abc",
      })
    )
    vi.stubGlobal("fetch", fetchMock)

    const titles = await fetchPayPalConfig({
      baseUrl: "https://api.test/",
      publishableApiKey: "pk_order",
    })

    expect(titles).toEqual({
      paypal_title: "Pay with PayPal",
      card_title: "Bank Card",
    })
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.test/store/paypal/config"
    )
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(
      (init.headers as Record<string, string>)["x-publishable-api-key"]
    ).toBe("pk_order")
  })

  it("drops non-string title values", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => configResponse({ paypal_title: 42, card_title: null }))
    )
    const titles = await fetchPayPalConfig({ baseUrl: "https://api.test" })
    expect(titles).toEqual({ paypal_title: undefined, card_title: undefined })
  })

  it("returns {} when baseUrl is missing", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    await expect(fetchPayPalConfig({ baseUrl: "" })).resolves.toEqual({})
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("returns {} on a non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => configResponse("nope", { status: 500 }))
    )
    await expect(
      fetchPayPalConfig({ baseUrl: "https://api.test" })
    ).resolves.toEqual({})
  })

  it("returns {} on a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch")
      })
    )
    await expect(
      fetchPayPalConfig({ baseUrl: "https://api.test" })
    ).resolves.toEqual({})
  })

  it("composes the caller AbortSignal with the timeout (abort resolves to {})", async () => {
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("aborted")
            err.name = "AbortError"
            reject(err)
          })
        })
    )
    vi.stubGlobal("fetch", fetchMock)

    const controller = new AbortController()
    const pending = fetchPayPalConfig({
      baseUrl: "https://api.test",
      signal: controller.signal,
    })
    controller.abort()

    await expect(pending).resolves.toEqual({})
    // The caller signal is composed into an internal signal (shared with the
    // timeout), not forwarded as-is.
    const forwarded = (fetchMock.mock.calls[0][1] as RequestInit).signal
    expect(forwarded).toBeDefined()
    expect(forwarded).not.toBe(controller.signal)
    expect(forwarded?.aborted).toBe(true)
  })

  it("aborts immediately for an already-aborted caller signal", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.signal?.aborted) {
        const err = new Error("aborted")
        err.name = "AbortError"
        throw err
      }
      return configResponse({ paypal_title: "nope" })
    })
    vi.stubGlobal("fetch", fetchMock)

    const controller = new AbortController()
    controller.abort()

    await expect(
      fetchPayPalConfig({
        baseUrl: "https://api.test",
        signal: controller.signal,
      })
    ).resolves.toEqual({})
  })
})
