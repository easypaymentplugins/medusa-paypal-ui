import type { PayPalConfig, PayPalSettingsResponse } from "./types"
import { createHttpClient, type HttpOptions } from "./http"

/**
 * Fresh idempotency key per create-order ATTEMPT (i.e. per buyer click).
 *
 * The backend derives the PayPal-Request-Id from this header. It must be
 * unique per attempt: PayPal replays the cached response for a reused request
 * id, so a key stable across cart changes would hand back the ORIGINAL order —
 * at the original total — after the buyer edits the cart, charging a stale
 * amount. Reuse/dedup of an unchanged order is handled server-side by the
 * stored-order staleness check, not by this key.
 */
export function generateIdempotencyKey(): string {
  try {
    const c = (globalThis as { crypto?: Crypto }).crypto
    if (c?.randomUUID) return c.randomUUID()
  } catch {
    // fall through
  }
  return `pp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

export type MarkPaymentCompleteOptions = {
  publishableApiKey?: string
  credentials?: RequestCredentials
  timeoutMs?: number
  signal?: AbortSignal
}

export async function markPaymentComplete(
  baseUrl: string,
  cartId: string,
  /** Publishable API key string (legacy signature) or an options object. */
  options?: string | MarkPaymentCompleteOptions
): Promise<Record<string, unknown>> {
  const opts: MarkPaymentCompleteOptions =
    typeof options === "string"
      ? { publishableApiKey: options }
      : (options ?? {})
  const http = createHttpClient({
    baseUrl,
    publishableApiKey: opts.publishableApiKey,
    credentials: opts.credentials,
    timeoutMs: opts.timeoutMs,
  })
  // Retry transient failures: /store/paypal-complete is idempotent (it returns
  // already_completed for a finished cart), so a network blip right after
  // capture — the classic "captured but cart not completed" gap — is retried
  // instead of stranding a paid-but-unfinalized order.
  return http.request<Record<string, unknown>>(
    `/store/paypal-complete`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cart_id: cartId }),
      signal: opts.signal,
    },
    { retries: 3 }
  )
}

export function createPayPalStoreApi(opts: HttpOptions) {
  const http = createHttpClient(opts)

  return {
    getConfig(cartId?: string, signal?: AbortSignal) {
      const q = cartId ? `?cart_id=${encodeURIComponent(cartId)}` : ""
      return http.request<PayPalConfig>(`/store/paypal/config${q}`, { signal })
    },

    getSettings(signal?: AbortSignal) {
      return http.request<PayPalSettingsResponse>(`/store/paypal/settings`, {
        signal,
      })
    },

    createOrder(cartId: string, isCardPayment = false, signal?: AbortSignal) {
      return http.request<{ id: string }>(`/store/paypal/create-order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // One key per attempt — see generateIdempotencyKey. Deliberately NOT
          // sent for capture-order: there the server's deterministic
          // per-order-id fallback is the correct idempotency scope.
          "Idempotency-Key": generateIdempotencyKey(),
        },
        body: JSON.stringify({
          cart_id: cartId,
          is_card_payment: isCardPayment,
        }),
        signal,
      })
    },

    captureOrder(cartId: string, orderId: string, signal?: AbortSignal) {
      // Retry transient failures: capture-order is idempotent server-side (it
      // short-circuits on an existing capture and PayPal dedupes by request id),
      // so a network blip during capture doesn't leave the buyer's funds
      // authorized-but-not-captured with no recovery.
      return http.request<Record<string, unknown>>(
        `/store/paypal/capture-order`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cart_id: cartId, order_id: orderId }),
          signal,
        },
        { retries: 2 }
      )
    },
  }
}
