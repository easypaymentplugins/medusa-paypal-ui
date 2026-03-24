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

    const res = await fetch(url, { ...init, headers, credentials: "include" })
    const text = await res.text().catch(() => "")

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
      throw new Error(text || `Request failed (${res.status})`)
    }
    if (!text) return {} as T

    const contentType = res.headers.get("content-type") || ""
    if (!contentType.includes("application/json")) {
      console.warn("[PayPal] Unexpected non-JSON response:", contentType, text.slice(0, 200))
      return {} as T
    }

    try {
      return JSON.parse(text) as T
    } catch {
      console.warn("[PayPal] Failed to parse JSON response:", text.slice(0, 200))
      return {} as T
    }
  }

  return { request }
}
