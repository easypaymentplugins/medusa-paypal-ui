import { describe, it, expect, afterEach, vi } from "vitest"
import {
  createPayPalStoreApi,
  generateIdempotencyKey,
  markPaymentComplete,
} from "../src/client/paypal"
import { createHttpClient } from "../src/client/http"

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

afterEach(() => {
  vi.restoreAllMocks()
})

describe("generateIdempotencyKey", () => {
  it("produces unique, non-empty keys", () => {
    const a = generateIdempotencyKey()
    const b = generateIdempotencyKey()
    expect(a).toBeTruthy()
    expect(b).toBeTruthy()
    expect(a).not.toBe(b)
  })
})

describe("createPayPalStoreApi.createOrder", () => {
  it("sends a fresh Idempotency-Key header on every attempt", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      jsonResponse({ id: "ORDER1" })
    )
    vi.stubGlobal("fetch", fetchMock)

    const api = createPayPalStoreApi({ baseUrl: "https://api.test" })
    await api.createOrder("cart_1")
    await api.createOrder("cart_1")

    const keys = fetchMock.mock.calls.map(
      (c: unknown[]) =>
        ((c[1] as RequestInit).headers as Record<string, string>)[
          "Idempotency-Key"
        ]
    )
    expect(keys[0]).toBeTruthy()
    expect(keys[1]).toBeTruthy()
    // Unique per attempt: a reused key would let PayPal replay a stale-amount
    // order after the buyer edits the cart.
    expect(keys[0]).not.toBe(keys[1])
  })

  it("does NOT send an Idempotency-Key on capture-order (server's per-order key is the right scope)", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      jsonResponse({ capture: {} })
    )
    vi.stubGlobal("fetch", fetchMock)

    const api = createPayPalStoreApi({ baseUrl: "https://api.test" })
    await api.captureOrder("cart_1", "ORDER1")

    const headers = (fetchMock.mock.calls[0][1] as RequestInit)
      .headers as Record<string, string>
    expect(headers["Idempotency-Key"]).toBeUndefined()
  })
})

describe("markPaymentComplete third argument", () => {
  it("options object sends x-publishable-api-key and honors credentials", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ success: true })
    )
    vi.stubGlobal("fetch", fetchMock)

    await markPaymentComplete("https://api.test", "cart_1", {
      publishableApiKey: "pk_obj",
      credentials: "omit",
    })

    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.test/store/paypal-complete"
    )
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(
      (init.headers as Record<string, string>)["x-publishable-api-key"]
    ).toBe("pk_obj")
    expect(init.credentials).toBe("omit")
    expect(JSON.parse(init.body as string)).toEqual({ cart_id: "cart_1" })
  })

  it("legacy publishable-key string still works", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ success: true })
    )
    vi.stubGlobal("fetch", fetchMock)

    await markPaymentComplete("https://api.test", "cart_1", "pk_legacy")

    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(
      (init.headers as Record<string, string>)["x-publishable-api-key"]
    ).toBe("pk_legacy")
    expect(init.credentials).toBe("include")
  })

  it("forwards an AbortSignal from the options object", async () => {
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
    const pending = markPaymentComplete("https://api.test", "cart_1", {
      signal: controller.signal,
    })
    const assertion = expect(pending).rejects.toMatchObject({
      name: "AbortError",
    })
    controller.abort()
    await assertion
    // An abort must not be retried despite markPaymentComplete's retries.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe("AbortSignal forwarding", () => {
  function abortableFetch() {
    return vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("aborted")
            err.name = "AbortError"
            reject(err)
          })
        })
    )
  }

  it("createOrder forwards the signal (aborting rejects)", async () => {
    const fetchMock = abortableFetch()
    vi.stubGlobal("fetch", fetchMock)

    const api = createPayPalStoreApi({ baseUrl: "https://api.test" })
    const controller = new AbortController()
    const pending = api.createOrder("cart_1", false, controller.signal)
    const assertion = expect(pending).rejects.toMatchObject({
      name: "AbortError",
    })
    controller.abort()
    await assertion
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("captureOrder forwards the signal and does not retry after an abort", async () => {
    const fetchMock = abortableFetch()
    vi.stubGlobal("fetch", fetchMock)

    const api = createPayPalStoreApi({ baseUrl: "https://api.test" })
    const controller = new AbortController()
    const pending = api.captureOrder("cart_1", "ORDER1", controller.signal)
    const assertion = expect(pending).rejects.toMatchObject({
      name: "AbortError",
    })
    controller.abort()
    await assertion
    // captureOrder retries transient failures, but a caller abort is final.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe("http credentials option", () => {
  it("defaults to include (historical behavior)", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      jsonResponse({ ok: true })
    )
    vi.stubGlobal("fetch", fetchMock)

    await createHttpClient({ baseUrl: "https://api.test" }).request("/x")
    expect((fetchMock.mock.calls[0][1] as RequestInit).credentials).toBe(
      "include"
    )
  })

  it("honors an explicit credentials mode", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      jsonResponse({ ok: true })
    )
    vi.stubGlobal("fetch", fetchMock)

    await createHttpClient({
      baseUrl: "https://api.test",
      credentials: "omit",
    }).request("/x")
    expect((fetchMock.mock.calls[0][1] as RequestInit).credentials).toBe("omit")
  })
})
