import { describe, it, expect, afterEach, vi } from "vitest"
import { createHttpClient, HttpError } from "../src/client/http"
import { markPaymentComplete, createPayPalStoreApi } from "../src/client/paypal"

function jsonResponse(
  body: unknown,
  init?: { status?: number; contentType?: string }
) {
  const status = init?.status ?? 200
  const contentType = init?.contentType ?? "application/json"
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (k: string) =>
        k.toLowerCase() === "content-type" ? contentType : null,
    },
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as unknown as Response
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe("createHttpClient retries", () => {
  it("retries a 503 then succeeds", async () => {
    vi.useFakeTimers()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse("busy", { status: 503 }))
      .mockResolvedValueOnce(jsonResponse("busy", { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
    vi.stubGlobal("fetch", fetchMock)

    const client = createHttpClient({ baseUrl: "https://api.test" })
    const p = client.request("/x", { method: "POST" }, { retries: 2 })
    await vi.runAllTimersAsync()

    await expect(p).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it("gives up after exhausting retries on persistent 500", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn(async () => jsonResponse("down", { status: 500 }))
    vi.stubGlobal("fetch", fetchMock)

    const client = createHttpClient({ baseUrl: "https://api.test" })
    const p = client.request("/x", { method: "POST" }, { retries: 2 })
    // Attach a rejection handler before advancing timers so the rejection isn't
    // flagged as unhandled while the backoff waits resolve.
    const assertion = expect(p).rejects.toThrow()
    await vi.runAllTimersAsync()
    await assertion

    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it("does NOT retry a 4xx (422) client error", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ name: "UNPROCESSABLE" }, { status: 422 })
    )
    vi.stubGlobal("fetch", fetchMock)

    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(
      client.request("/x", { method: "POST" }, { retries: 3 })
    ).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("retries a network error then succeeds", async () => {
    vi.useFakeTimers()
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
    vi.stubGlobal("fetch", fetchMock)

    const client = createHttpClient({ baseUrl: "https://api.test" })
    const p = client.request("/x", { method: "POST" }, { retries: 2 })
    await vi.runAllTimersAsync()

    await expect(p).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("does NOT retry a 200 text/html response even with retries > 0", async () => {
    // A server answering 200 with HTML answers the same way on a retry — the
    // malformed-success HttpError must be treated as non-transient.
    const fetchMock = vi.fn(async () =>
      jsonResponse("<html>maintenance page</html>", {
        status: 200,
        contentType: "text/html",
      })
    )
    vi.stubGlobal("fetch", fetchMock)

    const client = createHttpClient({ baseUrl: "https://api.test" })
    const err = await client
      .request("/x", { method: "POST" }, { retries: 3 })
      .then(
        () => null,
        (e: unknown) => e
      )

    expect(err).toBeInstanceOf(HttpError)
    expect((err as HttpError).status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("does not retry when retries is 0 (default)", async () => {
    const fetchMock = vi.fn(async () => jsonResponse("down", { status: 500 }))
    vi.stubGlobal("fetch", fetchMock)

    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/x", { method: "POST" })).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe("markPaymentComplete", () => {
  it("retries the idempotent completion call on a transient failure", async () => {
    vi.useFakeTimers()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse("temporarily down", { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ success: true, cart_id: "cart_1" }))
    vi.stubGlobal("fetch", fetchMock)

    const p = markPaymentComplete("https://api.test", "cart_1", "pk_1")
    await vi.runAllTimersAsync()

    await expect(p).resolves.toMatchObject({ success: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    // Verify it targets the completion endpoint.
    expect(fetchMock.mock.calls[0][0]).toContain("/store/paypal-complete")
  })
})

describe("captureOrder", () => {
  it("retries the idempotent capture on a transient failure", async () => {
    vi.useFakeTimers()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse("gateway timeout", { status: 504 }))
      .mockResolvedValueOnce(jsonResponse({ capture: { id: "CAP-1" } }))
    vi.stubGlobal("fetch", fetchMock)

    const api = createPayPalStoreApi({
      baseUrl: "https://api.test",
      publishableApiKey: "pk_1",
    })
    const p = api.captureOrder("cart_1", "ORDER123456")
    await vi.runAllTimersAsync()

    await expect(p).resolves.toMatchObject({ capture: { id: "CAP-1" } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toContain("/store/paypal/capture-order")
  })
})
