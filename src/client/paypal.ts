import type { PayPalConfig, PayPalSettingsResponse } from "./types"
import { createHttpClient, type HttpOptions } from "./http"

/**
 * True when an error is a Next.js navigation signal (`redirect()` / `notFound()`
 * from a server action). These MUST be re-thrown / ignored, never shown as an
 * error — a successful `placeOrder()` redirect surfaces as one of these.
 */
export function isNextRedirectError(e: unknown): boolean {
  if (!e || typeof e !== "object") {
    return false
  }
  const digest = (e as { digest?: unknown }).digest
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_REDIRECT") || digest === "NEXT_NOT_FOUND")
  )
}

export async function markPaymentComplete(
  baseUrl: string,
  cartId: string,
  publishableApiKey?: string
): Promise<{ ok: boolean } & Record<string, any>> {
  try {
    const resp = await fetch(`${baseUrl.replace(/\/$/, "")}/store/paypal-complete`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(publishableApiKey ? { "x-publishable-api-key": publishableApiKey } : {}),
      },
      body: JSON.stringify({ cart_id: cartId }),
      credentials: "include",
    })
    const data = await resp.json().catch(() => ({}))
    if (!resp.ok) {
      console.warn("[PayPal] paypal-complete returned", resp.status, data)
      return { ok: false, ...(data || {}) }
    }
    return { ok: true, ...(data || {}) }
  } catch (e) {
    console.warn("[PayPal] paypal-complete call failed:", e)
    return { ok: false }
  }
}

export function createPayPalStoreApi(opts: HttpOptions) {
  const http = createHttpClient(opts)

  return {
    getConfig(cartId?: string, signal?: AbortSignal) {
      const q = cartId ? `?cart_id=${encodeURIComponent(cartId)}` : ""
      return http.request<PayPalConfig>(`/store/paypal/config${q}`, { signal })
    },

    getSettings() {
      return http.request<PayPalSettingsResponse>(`/store/paypal/settings`)
    },

    createOrder(cartId: string, isCardPayment = false) {
      return http.request<{ id: string }>(`/store/paypal/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cart_id: cartId, is_card_payment: isCardPayment }),
      })
    },

    captureOrder(cartId: string, orderId: string) {
      return http.request<Record<string, unknown>>(`/store/paypal/capture-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cart_id: cartId, order_id: orderId }),
      })
    },
  }
}
