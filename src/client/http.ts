export type HttpOptions = {
  baseUrl: string
  publishableApiKey?: string
  /**
   * `credentials` mode for every request. Defaults to "include" (the
   * historical behavior, required when the backend sits behind cookie-based
   * gateways like Cloudflare Access). Set to "omit" or "same-origin" when the
   * backend answers with `Access-Control-Allow-Origin: *` — browsers reject
   * credentialed requests against a wildcard CORS origin outright.
   */
  credentials?: RequestCredentials
  /**
   * Per-request timeout in milliseconds. Covers the full request including
   * reading the body. Defaults to 30 000. A caller-supplied AbortSignal
   * composes with (never replaces) this timeout.
   */
  timeoutMs?: number
}

export type RequestOptions = {
  /**
   * Number of extra attempts on transient failures (network error, timeout,
   * HTTP 429/5xx). Only use for idempotent calls — the PayPal capture/complete
   * endpoints are idempotent server-side, so a retried request after a network
   * blip re-uses the existing result instead of duplicating work. Default 0.
   */
  retries?: number
}

/**
 * Error thrown for HTTP-level failures (non-2xx responses and malformed
 * response bodies). `status` carries the HTTP status code so callers can
 * branch on it (e.g. 403 → "PayPal is disabled") instead of matching
 * localized/backend-authored message text.
 */
export class HttpError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "HttpError"
    this.status = status
  }
}

const RETRY_BASE_DELAY_MS = 400

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500
}

function isRetryableError(err: unknown): boolean {
  // Network failures and our own timeout error are safe to retry.
  return err instanceof Error && !(err instanceof HttpError)
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Best-effort extraction of a `{ message: string }` payload from a response body. */
function extractJsonMessage(text: string): string | null {
  if (!text) return null
  try {
    const parsed = JSON.parse(text)
    const message = parsed?.message
    if (typeof message === "string" && message.trim()) {
      return message.trim().slice(0, 500)
    }
  } catch {
    // not JSON — caller falls back to the raw text
  }
  return null
}

function toHeaderRecord(
  headers?: RequestInit["headers"]
): Record<string, string> {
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

  async function attempt<T>(path: string, init?: RequestInit): Promise<T> {
    const url = `${base}${path.startsWith("/") ? "" : "/"}${path}`
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...toHeaderRecord(init?.headers),
    }

    if (opts.publishableApiKey) {
      headers["x-publishable-api-key"] = opts.publishableApiKey
    }

    // Always arm the timeout — a caller-supplied signal composes with it
    // rather than replacing it. Without this, hook-issued requests (which
    // always pass an abort signal) could hang forever on a stalled
    // connection. The timer also covers reading the body: a server that sends
    // headers then stalls the response stream would otherwise hang the
    // request indefinitely with the old header-only timeout.
    const timeoutMs = opts.timeoutMs ?? 30_000
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
    const callerSignal = init?.signal ?? null
    const onCallerAbort = () => controller.abort()
    if (callerSignal) {
      if (callerSignal.aborted) controller.abort()
      else callerSignal.addEventListener("abort", onCallerAbort)
    }
    let res: Response
    let text: string
    try {
      res = await fetch(url, {
        ...init,
        headers,
        credentials: opts.credentials ?? "include",
        signal: controller.signal,
      })
      text = await res.text().catch(() => "")
    } catch (err) {
      if (
        err instanceof Error &&
        err.name === "AbortError" &&
        !(callerSignal && callerSignal.aborted)
      ) {
        throw new Error(
          `[PayPal] Request to ${path} timed out after ${timeoutMs / 1000}s`
        )
      }
      throw err
    } finally {
      clearTimeout(timeoutId)
      if (callerSignal) callerSignal.removeEventListener("abort", onCallerAbort)
    }

    if (!res.ok) {
      // Backend routes return structured JSON errors ({ message }) written for
      // the buyer (e.g. unsupported currency, rate-limit, "payment processed
      // but order not finalized"). Prefer that message over raw response text
      // or a generic hint so the user sees something actionable instead of a
      // JSON blob.
      const parsedMessage = extractJsonMessage(text)
      if (res.status === 401) {
        throw new HttpError(
          parsedMessage ||
            "[PayPal] Unauthorized (401) — check that your publishable API key is correct and set in NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY",
          401
        )
      }
      if (res.status === 403) {
        throw new HttpError(
          parsedMessage ||
            "[PayPal] Forbidden (403) — this request is not allowed. Check your CORS and API key settings.",
          403
        )
      }
      throw new HttpError(
        parsedMessage ||
          text.slice(0, 500).replace(/<[^>]*>/g, "") ||
          `Request failed (${res.status})`,
        res.status
      )
    }
    if (!text) {
      throw new HttpError(
        `[PayPal] Empty response body from ${path} (${res.status})`,
        res.status
      )
    }

    // Malformed success responses are HttpError (carrying the 2xx status) so
    // the retry logic treats them as non-transient — a server answering 200
    // with HTML will answer the same way on a retry.
    const contentType = res.headers.get("content-type") || ""
    if (!contentType.includes("application/json")) {
      throw new HttpError(
        `[PayPal] Unexpected non-JSON response (${contentType}) from ${path}`,
        res.status
      )
    }

    try {
      return JSON.parse(text) as T
    } catch {
      throw new HttpError(
        `[PayPal] Failed to parse JSON response from ${path}`,
        res.status
      )
    }
  }

  async function request<T>(
    path: string,
    init?: RequestInit,
    reqOpts?: RequestOptions
  ): Promise<T> {
    const retries = Math.max(0, reqOpts?.retries ?? 0)
    let lastError: unknown
    for (let i = 0; i <= retries; i++) {
      try {
        return await attempt<T>(path, init)
      } catch (err) {
        lastError = err
        const transient =
          (err instanceof HttpError && isRetryableStatus(err.status)) ||
          isRetryableError(err)
        // Don't retry a caller-supplied AbortSignal cancellation.
        const aborted =
          err instanceof Error && err.name === "AbortError" && !!init?.signal
        if (i >= retries || !transient || aborted) {
          throw err
        }
        await wait(
          RETRY_BASE_DELAY_MS * Math.pow(2, i) +
            Math.random() * RETRY_BASE_DELAY_MS
        )
      }
    }
    throw lastError
  }

  return { request }
}
