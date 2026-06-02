export type HttpOptions = {
  baseUrl: string
  publishableApiKey?: string
}

function toHeaderRecord(headers?: RequestInit["headers"]): Record<string, string> {
  if (!headers) {
    return {}
  }

  if (headers instanceof Headers) {
    return Object.fromEntries(headers.entries())
  }

  if (Array.isArray(headers)) {
    return Object.fromEntries(headers)
  }

  return { ...headers }
}

const DEFAULT_TIMEOUT_MS = 30000

export function createHttpClient(opts: HttpOptions) {
  const base = opts.baseUrl.replace(/\/+$/, "")

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const url = `${base}${path.startsWith("/") ? "" : "/"}${path}`
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...toHeaderRecord(init?.headers),
    }

    if (opts.publishableApiKey) {
      headers["x-publishable-api-key"] = opts.publishableApiKey
    }

    // Always enforce a timeout so a hung backend can't leave the checkout
    // spinner up forever, while still honouring a caller-provided abort signal.
    const controller = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, DEFAULT_TIMEOUT_MS)
    const callerSignal = init?.signal
    if (callerSignal) {
      if (callerSignal.aborted) {
        controller.abort()
      } else {
        callerSignal.addEventListener("abort", () => controller.abort(), { once: true })
      }
    }

    let res: Response
    let text: string
    try {
      res = await fetch(url, { ...init, headers, credentials: "include", signal: controller.signal })
      text = await res.text().catch(() => "")
    } catch (e) {
      if (timedOut) {
        throw new Error("[PayPal] Request timed out. Please check your connection and try again.")
      }
      throw e
    } finally {
      clearTimeout(timer)
    }

    if (!res.ok) {
      if (res.status === 401) {
        throw new Error(
          "[PayPal] Unauthorized (401) — check that your publishable API key is correct and set in NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY"
        )
      }
      if (res.status === 403) {
        throw new Error(
          "[PayPal] Forbidden (403) — this request is not allowed. Check your CORS and API key settings."
        )
      }
      // Prefer the backend's clean { message, request_id } JSON. For 5xx, do not
      // surface raw server internals to end users — log them and show a generic
      // message (with a correlation id when available).
      type ErrBody = { message?: unknown; request_id?: unknown }
      let parsed: ErrBody | null = null
      try {
        parsed = text ? (JSON.parse(text) as ErrBody) : null
      } catch {
        parsed = null
      }
      const backendMessage = typeof parsed?.message === "string" ? parsed.message : ""
      const requestId = typeof parsed?.request_id === "string" ? parsed.request_id : ""
      if (res.status >= 500) {
        console.error(`[PayPal] ${path} failed (${res.status})`, text.slice(0, 1000))
        throw new Error(
          `Payment service error${requestId ? ` (ref ${requestId})` : ""}. Please try again or contact support.`
        )
      }
      throw new Error(backendMessage || `Request failed (${res.status})`)
    }
    if (!text) {
      throw new Error(`[PayPal] Empty response body from ${path} (${res.status})`)
    }

    const contentType = res.headers.get("content-type") || ""
    if (!contentType.includes("application/json")) {
      throw new Error(
        `[PayPal] Unexpected non-JSON response (${contentType}) from ${path}`
      )
    }

    try {
      return JSON.parse(text) as T
    } catch {
      throw new Error(`[PayPal] Failed to parse JSON response from ${path}`)
    }
  }

  return { request }
}
