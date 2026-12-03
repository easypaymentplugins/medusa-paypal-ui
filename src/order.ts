/**
 * Server-safe helpers for displaying PayPal payments on order / confirmation
 * pages.
 *
 * This module is intentionally free of React and any client-only code, so it
 * can be imported from Next.js **server components** (e.g. the order
 * confirmation page) without pulling in the checkout UI.
 *
 * @example
 * import { getPaymentLabel, fetchPayPalConfig } from "@easypayment/medusa-paypal-ui/order"
 *
 * // In the (async) server component that renders the payment method:
 * const titles = await fetchPayPalConfig({
 *   baseUrl: process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL!,
 *   publishableApiKey: process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY,
 * })
 *
 * <Text>
 *   {getPaymentLabel(
 *     payment.provider_id,
 *     paymentInfoMap[payment.provider_id]?.title,
 *     titles
 *   )}
 * </Text>
 */

import {
  PAYPAL_WALLET_PROVIDER_ID,
  PAYPAL_CARD_PROVIDER_ID,
  PAYPAL_PROVIDER_IDS,
  isPayPalProviderId,
} from "./constants"
import type { PayPalProviderId } from "./constants"

export {
  PAYPAL_WALLET_PROVIDER_ID,
  PAYPAL_CARD_PROVIDER_ID,
  PAYPAL_PROVIDER_IDS,
  isPayPalProviderId,
}
export type { PayPalProviderId }

export type PayPalPaymentInfo = { title: string }

/** Built-in fallback titles, used only when admin titles aren't supplied. */
export const paypalPaymentInfoMap: Record<string, PayPalPaymentInfo> = {
  [PAYPAL_WALLET_PROVIDER_ID]: { title: "PayPal" },
  [PAYPAL_CARD_PROVIDER_ID]: { title: "Credit or Debit Card" },
}

/** Admin-configured titles, as returned by `GET /store/paypal/config`. */
export type PayPalConfigTitles = {
  paypal_title?: string | null
  card_title?: string | null
}

/**
 * Null-safe payment label resolver for order / confirmation pages.
 *
 * Precedence for the PayPal providers: **admin-configured title** (`titles`,
 * from {@link fetchPayPalConfig}) → built-in default. For any other provider:
 * `fallback` → raw id. Never throws on an unknown / missing provider, which is
 * what causes the common `Cannot read properties of undefined (reading 'title')`
 * crash on the order confirmation page.
 *
 * @param titles Admin titles so the order page shows the same labels configured
 *   in Medusa Admin → Settings → PayPal (e.g. a custom "Credit or Debit Card").
 */
export function getPaymentLabel(
  providerId: string | undefined | null,
  fallback?: string,
  titles?: PayPalConfigTitles
): string {
  if (!providerId) {
    return fallback ?? ""
  }
  if (providerId === PAYPAL_WALLET_PROVIDER_ID) {
    return (
      titles?.paypal_title?.trim() ||
      paypalPaymentInfoMap[PAYPAL_WALLET_PROVIDER_ID].title
    )
  }
  if (providerId === PAYPAL_CARD_PROVIDER_ID) {
    return (
      titles?.card_title?.trim() ||
      paypalPaymentInfoMap[PAYPAL_CARD_PROVIDER_ID].title
    )
  }
  return fallback ?? providerId
}

/**
 * Fetch the admin-configured PayPal titles from the storefront API
 * (`GET /store/paypal/config`). Server-safe (uses the global `fetch`).
 *
 * Returns `{}` on any error/network failure so callers can fall back to the
 * built-in defaults without their own try/catch.
 */
export async function fetchPayPalConfig(opts: {
  baseUrl: string
  publishableApiKey?: string
  signal?: AbortSignal
}): Promise<PayPalConfigTitles> {
  const { baseUrl, publishableApiKey, signal } = opts
  if (!baseUrl) {
    return {}
  }
  try {
    // Always arm the timeout — a caller-supplied signal composes with it
    // rather than replacing it (matching the client-side HTTP client), so a
    // signal that never fires can't leave the request hanging forever.
    const timeoutMs = 30_000
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
    const onCallerAbort = () => controller.abort()
    if (signal) {
      if (signal.aborted) controller.abort()
      else signal.addEventListener("abort", onCallerAbort)
    }
    let res: Response
    try {
      res = await fetch(`${baseUrl.replace(/\/$/, "")}/store/paypal/config`, {
        headers: {
          accept: "application/json",
          ...(publishableApiKey
            ? { "x-publishable-api-key": publishableApiKey }
            : {}),
        },
        signal: controller.signal,
      })
    } finally {
      clearTimeout(timeoutId)
      if (signal) signal.removeEventListener("abort", onCallerAbort)
    }
    if (!res.ok) {
      return {}
    }
    const cfg = (await res.json()) as Record<string, unknown>
    return {
      paypal_title:
        typeof cfg.paypal_title === "string" ? cfg.paypal_title : undefined,
      card_title:
        typeof cfg.card_title === "string" ? cfg.card_title : undefined,
    }
  } catch {
    return {}
  }
}
