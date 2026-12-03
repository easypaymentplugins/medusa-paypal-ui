import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { renderHook, waitFor, act, cleanup } from "@testing-library/react"
import { usePayPalConfig } from "../src/hooks/usePayPalConfig"
import { usePayPalPaymentMethods } from "../src/hooks/usePayPalPaymentMethods"
import { invalidatePayPalConfigCache } from "../src/client/config-cache"
import type { PayPalConfig } from "../src/client/types"

// React 18/19 requires this flag for act() support outside react's own test env.
;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

function makeConfig(overrides: Partial<PayPalConfig> = {}): PayPalConfig {
  return {
    environment: "sandbox",
    client_id: "client_1",
    currency: "usd",
    currency_supported: true,
    currency_errors: [],
    supported_currencies: ["usd"],
    ...overrides,
  }
}

function jsonResponse(body: unknown, init?: { status?: number }) {
  const status = init?.status ?? 200
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (k: string) =>
        k.toLowerCase() === "content-type" ? "application/json" : null,
    },
    text: async () => JSON.stringify(body),
  } as unknown as Response
}

beforeEach(() => {
  // The config cache is module-level and would leak between tests. Every test
  // below also uses a unique baseUrl/cartId as a second layer of isolation.
  invalidatePayPalConfigCache()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("usePayPalConfig", () => {
  it("loads the config and clears loading (happy path)", async () => {
    const config = makeConfig({ paypal_title: "PayPal Checkout" })
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse(config)
    )
    vi.stubGlobal("fetch", fetchMock)

    const { result } = renderHook(() =>
      usePayPalConfig({ baseUrl: "https://hooks-happy.test", cartId: "cart_h" })
    )

    expect(result.current.loading).toBe(true)
    expect(result.current.config).toBeNull()

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.config).toEqual(config)
    expect(result.current.error).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://hooks-happy.test/store/paypal/config?cart_id=cart_h"
    )
  })

  it("shares one fetch between two hooks mounted with the same args", async () => {
    let resolveFetch!: (r: Response) => void
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        })
    )
    vi.stubGlobal("fetch", fetchMock)

    const args = { baseUrl: "https://hooks-shared.test", cartId: "cart_s" }
    const a = renderHook(() => usePayPalConfig(args))
    const b = renderHook(() => usePayPalPaymentMethods(args))
    expect(fetchMock).toHaveBeenCalledTimes(1)

    resolveFetch(jsonResponse(makeConfig({ paypal_title: "Shared Title" })))

    await waitFor(() => expect(a.result.current.loading).toBe(false))
    await waitFor(() => expect(b.result.current.loading).toBe(false))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(a.result.current.config?.paypal_title).toBe("Shared Title")
    expect(b.result.current.paypalTitle).toBe("Shared Title")
  })

  it("sets error on failure and retry() refetches", async () => {
    const config = makeConfig()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ message: "backend down" }, { status: 500 })
      )
      .mockResolvedValueOnce(jsonResponse(config))
    vi.stubGlobal("fetch", fetchMock)

    const { result } = renderHook(() =>
      usePayPalConfig({ baseUrl: "https://hooks-error.test", cartId: "cart_e" })
    )

    await waitFor(() => expect(result.current.error).toBe("backend down"))
    expect(result.current.loading).toBe(false)
    expect(result.current.config).toBeNull()

    act(() => {
      result.current.retry()
    })

    await waitFor(() => expect(result.current.config).toEqual(config))
    expect(result.current.error).toBeNull()
    expect(result.current.loading).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe("usePayPalPaymentMethods", () => {
  it("treats a 403 HttpError as plugin disabled", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ message: "PayPal is disabled" }, { status: 403 })
      )
    )

    const { result } = renderHook(() =>
      usePayPalPaymentMethods({
        baseUrl: "https://hooks-403.test",
        cartId: "cart_403",
      })
    )

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.paypalEnabled).toBe(false)
    expect(result.current.cardEnabled).toBe(false)
    expect(result.current.error).toBe("PayPal is disabled")
  })

  it("keeps the optimistic defaults with error set on a 500", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ message: "internal error" }, { status: 500 })
      )
    )

    const { result } = renderHook(() =>
      usePayPalPaymentMethods({
        baseUrl: "https://hooks-500.test",
        cartId: "cart_500",
      })
    )

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.paypalEnabled).toBe(true)
    expect(result.current.cardEnabled).toBe(true)
    expect(result.current.paypalTitle).toBe("PayPal")
    expect(result.current.cardTitle).toBe("Credit or Debit Card")
    expect(result.current.error).toBe("internal error")
  })

  it("refetches when the currencyCode changes", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(makeConfig({ paypal_title: "USD Title" }))
      )
      .mockResolvedValueOnce(
        jsonResponse(makeConfig({ paypal_title: "EUR Title", currency: "eur" }))
      )
    vi.stubGlobal("fetch", fetchMock)

    const { result, rerender } = renderHook(
      ({ currencyCode }: { currencyCode: string }) =>
        usePayPalPaymentMethods({
          baseUrl: "https://hooks-currency.test",
          cartId: "cart_cur",
          currencyCode,
        }),
      { initialProps: { currencyCode: "usd" } }
    )

    await waitFor(() => expect(result.current.paypalTitle).toBe("USD Title"))
    expect(fetchMock).toHaveBeenCalledTimes(1)

    rerender({ currencyCode: "eur" })

    await waitFor(() => expect(result.current.paypalTitle).toBe("EUR Title"))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
