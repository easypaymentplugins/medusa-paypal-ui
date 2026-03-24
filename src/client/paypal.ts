import type { PayPalConfig, PayPalSettingsResponse } from "./types"
import { createHttpClient, type HttpOptions } from "./http"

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
