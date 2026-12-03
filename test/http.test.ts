import { describe, it, expect, afterEach, vi } from "vitest"
import { createHttpClient, HttpError } from "../src/client/http"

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
})

describe("createHttpClient", () => {
  it("normalizes the base url and path join, returns parsed JSON", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      jsonResponse({ id: "ok" })
    )
    vi.stubGlobal("fetch", fetchMock)

    const client = createHttpClient({ baseUrl: "https://api.test/" })
    const res = await client.request<{ id: string }>("store/paypal/config")

    expect(res).toEqual({ id: "ok" })
    const calledUrl = fetchMock.mock.calls[0][0]
    expect(calledUrl).toBe("https://api.test/store/paypal/config")
  })

  it("sends the publishable api key header when provided", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      jsonResponse({ ok: true })
    )
    vi.stubGlobal("fetch", fetchMock)

    const client = createHttpClient({
      baseUrl: "https://api.test",
      publishableApiKey: "pk_123",
    })
    await client.request("/store/paypal/settings")

    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(
      (init.headers as Record<string, string>)["x-publishable-api-key"]
    ).toBe("pk_123")
    expect((init.headers as Record<string, string>).Accept).toBe(
      "application/json"
    )
  })

  it("throws a helpful message on 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse("nope", { status: 401 })
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/x")).rejects.toThrow(/Unauthorized \(401\)/)
  })

  it("throws a helpful message on 403", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse("nope", { status: 403 })
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/x")).rejects.toThrow(/Forbidden \(403\)/)
  })

  it("prefers the backend's JSON { message } over generic error text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse(
          {
            message: "PayPal does not support currency XYZ.",
            request_id: "req_1",
          },
          { status: 400 }
        )
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/x")).rejects.toThrow(
      "PayPal does not support currency XYZ."
    )
  })

  it("surfaces the backend's 403 message (e.g. PayPal disabled) instead of the CORS hint", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse(
          { message: "PayPal is currently disabled." },
          { status: 403 }
        )
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/x")).rejects.toThrow(
      "PayPal is currently disabled."
    )
  })

  it("still applies the timeout when a caller signal is provided", async () => {
    vi.useFakeTimers()
    try {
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
      const client = createHttpClient({ baseUrl: "https://api.test" })
      const pending = client.request("/x", { signal: controller.signal })
      const assertion = expect(pending).rejects.toThrow(/timed out after 30s/)
      await vi.advanceTimersByTimeAsync(31_000)
      await assertion
    } finally {
      vi.useRealTimers()
    }
  })

  it("strips HTML tags from an error body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse("<html><body>Server Error</body></html>", { status: 500 })
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/x")).rejects.toThrow("Server Error")
  })

  it("throws on an empty successful body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) => jsonResponse("", { status: 200 }))
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/x")).rejects.toThrow(/Empty response body/)
  })

  it("throws on a non-JSON content-type", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse("plain text", { status: 200, contentType: "text/plain" })
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/x")).rejects.toThrow(
      /Unexpected non-JSON response/
    )
  })

  it("throws on malformed JSON with a json content-type", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse("{not-json", { status: 200 })
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/x")).rejects.toThrow(/Failed to parse JSON/)
  })

  it("honors a custom timeoutMs (aborts after the configured ms)", async () => {
    vi.useFakeTimers()
    try {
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

      const client = createHttpClient({
        baseUrl: "https://api.test",
        timeoutMs: 5_000,
      })
      const pending = client.request("/x")
      const assertion = expect(pending).rejects.toThrow(/timed out after 5s/)

      // Just before the configured timeout, the request is still in flight.
      await vi.advanceTimersByTimeAsync(4_999)
      const signal = (fetchMock.mock.calls[0][1] as RequestInit).signal!
      expect(signal.aborted).toBe(false)

      await vi.advanceTimersByTimeAsync(2)
      expect(signal.aborted).toBe(true)
      await assertion
    } finally {
      vi.useRealTimers()
    }
  })

  it("throws HttpError carrying the 2xx status on a non-JSON success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse("<html>login page</html>", {
          status: 200,
          contentType: "text/html",
        })
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    const err = await client.request("/x").then(
      () => null,
      (e: unknown) => e
    )
    expect(err).toBeInstanceOf(HttpError)
    expect((err as HttpError).status).toBe(200)
    expect((err as HttpError).message).toMatch(/Unexpected non-JSON response/)
  })

  it("throws HttpError carrying the 2xx status on a JSON parse failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse("{not-json", { status: 200 })
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    const err = await client.request("/x").then(
      () => null,
      (e: unknown) => e
    )
    expect(err).toBeInstanceOf(HttpError)
    expect((err as HttpError).status).toBe(200)
    expect((err as HttpError).message).toMatch(/Failed to parse JSON/)
  })

  it("exposes the status on non-2xx HttpErrors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) =>
        jsonResponse({ message: "nope" }, { status: 422 })
      )
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    const err = await client.request("/x").then(
      () => null,
      (e: unknown) => e
    )
    expect(err).toBeInstanceOf(HttpError)
    expect((err as HttpError).status).toBe(422)
  })

  it("surfaces a timeout as a clear error", async () => {
    // Simulate fetch rejecting with an AbortError (as the internal timeout does).
    vi.stubGlobal(
      "fetch",
      vi.fn(async (..._args: unknown[]) => {
        const err = new Error("aborted")
        err.name = "AbortError"
        throw err
      })
    )
    const client = createHttpClient({ baseUrl: "https://api.test" })
    await expect(client.request("/slow")).rejects.toThrow(/timed out/)
  })
})
