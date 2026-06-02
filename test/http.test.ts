import { afterEach, describe, expect, it, vi } from "vitest"
import { createHttpClient } from "../src/client/http"

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

const client = () => createHttpClient({ baseUrl: "https://api.test/" })

afterEach(() => {
  vi.restoreAllMocks()
})

describe("createHttpClient.request", () => {
  it("returns parsed JSON on success and forwards the publishable key", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ id: "ok" }))
    const api = createHttpClient({ baseUrl: "https://api.test", publishableApiKey: "pk_1" })

    const out = await api.request<{ id: string }>("/store/paypal/config")
    expect(out).toEqual({ id: "ok" })

    const init = spy.mock.calls[0][1] as RequestInit & { headers: Record<string, string> }
    expect(init.headers["x-publishable-api-key"]).toBe("pk_1")
    expect(init.credentials).toBe("include")
  })

  it("maps 401 to a key-related message", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ message: "no" }, 401))
    await expect(client().request("/x")).rejects.toThrow(/Unauthorized \(401\)/)
  })

  it("hides 5xx internals behind a generic message with the request_id ref", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ message: "stack trace leak", request_id: "req_123" }, 500)
    )
    const err = await client().request("/x").catch((e) => e as Error)
    expect(err.message).toContain("Payment service error")
    expect(err.message).toContain("req_123")
    expect(err.message).not.toContain("stack trace leak")
  })

  it("surfaces the backend message for 4xx (non-401/403)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ message: "Invalid cart_id format" }, 400)
    )
    await expect(client().request("/x")).rejects.toThrow("Invalid cart_id format")
  })

  it("rejects a non-JSON success response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html>nope</html>", { status: 200, headers: { "content-type": "text/html" } })
    )
    await expect(client().request("/x")).rejects.toThrow(/non-JSON/)
  })

  it("rejects an empty success body", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("", { status: 200, headers: { "content-type": "application/json" } })
    )
    await expect(client().request("/x")).rejects.toThrow(/Empty response body/)
  })
})
