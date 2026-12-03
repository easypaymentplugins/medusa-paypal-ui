/**
 * Provider ids registered by `@easypayment/medusa-payment-paypal`.
 *
 * Single source of truth — `PayPalPaymentSection`, `MedusaNextPayPalAdapter`,
 * and the server-safe `order` entrypoint all re-export from here so the ids
 * can never drift between entrypoints.
 */
export const PAYPAL_WALLET_PROVIDER_ID = "pp_paypal_paypal" as const
export const PAYPAL_CARD_PROVIDER_ID = "pp_paypal_card_paypal_card" as const

export const PAYPAL_PROVIDER_IDS = [
  PAYPAL_WALLET_PROVIDER_ID,
  PAYPAL_CARD_PROVIDER_ID,
] as const

export type PayPalProviderId = (typeof PAYPAL_PROVIDER_IDS)[number]

/** True when the provider id belongs to this PayPal plugin. */
export function isPayPalProviderId(
  providerId?: string | null
): providerId is PayPalProviderId {
  if (!providerId) return false
  return PAYPAL_PROVIDER_IDS.includes(providerId as PayPalProviderId)
}
