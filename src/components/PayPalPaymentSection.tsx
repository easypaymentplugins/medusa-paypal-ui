"use client"

import React from "react"
import { MedusaNextPayPalAdapter } from "../adapters/MedusaNextPayPalAdapter"
import {
  PAYPAL_WALLET_PROVIDER_ID,
  PAYPAL_CARD_PROVIDER_ID,
  isPayPalProviderId,
} from "../constants"

// Re-exported for backward compatibility — these have always been part of this
// module's public API. The canonical definitions live in ../constants.
export {
  PAYPAL_WALLET_PROVIDER_ID,
  PAYPAL_CARD_PROVIDER_ID,
  isPayPalProviderId,
}

import {
  PayPalMessagesProvider,
  usePayPalMessages,
  type PayPalMessages,
} from "../messages"
import { AnimationStyles } from "./internal/ui"

function SessionInitCard() {
  const messages = usePayPalMessages()
  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "14px 16px",
        marginTop: 8,
        background: "#f9fafb",
        border: "1px solid #e5e7eb",
        borderRadius: 10,
      }}
    >
      <AnimationStyles />
      <div
        className="_pp-spin-sm"
        aria-hidden="true"
        style={{
          width: 20,
          height: 20,
          borderRadius: "50%",
          border: "2.5px solid #e5e7eb",
          borderTopColor: "#0070ba",
          flexShrink: 0,
        }}
      />
      <div style={{ fontSize: 13, fontWeight: 500, color: "#111827" }}>
        {messages.settingUp}
      </div>
    </div>
  )
}

export type PayPalPaymentSectionProps = {
  cartId: string
  selectedProviderId: string | null | undefined
  baseUrl: string
  publishableApiKey?: string
  /** Forwarded to every API call — see `HttpOptions.credentials`. */
  credentials?: RequestCredentials
  /**
   * The cart's currency code (e.g. "usd"). Recommended: busts the config
   * cache when the buyer switches region/currency on the same cart.
   */
  currencyCode?: string
  sessionLoading?: boolean
  /** See `MedusaNextPayPalAdapter`. */
  locale?: string
  /** Translations of the texts shown to the buyer. Missing keys stay English. */
  messages?: Partial<PayPalMessages>
  onSuccess?: (cartId: string) => void | Promise<void>
  onError?: (message: string) => void
  onPaid?: (result: unknown) => void | Promise<void>
}

/**
 * Drop-in PayPal payment section for a Medusa checkout.
 *
 * A thin wrapper over {@link MedusaNextPayPalAdapter} (they previously carried
 * two ~90%-identical render paths that had to be edited in lockstep): this
 * component pins the default provider ids and adds the `sessionLoading` gate
 * shown while the storefront is still creating the payment session.
 */
export function PayPalPaymentSection({
  cartId,
  selectedProviderId,
  baseUrl,
  publishableApiKey,
  credentials,
  currencyCode,
  sessionLoading = false,
  locale,
  messages,
  onSuccess,
  onError,
  onPaid,
}: PayPalPaymentSectionProps) {
  if (!isPayPalProviderId(selectedProviderId)) return null
  if (sessionLoading) {
    return (
      <PayPalMessagesProvider messages={messages}>
        <SessionInitCard />
      </PayPalMessagesProvider>
    )
  }

  return (
    <MedusaNextPayPalAdapter
      cartId={cartId}
      selectedProviderId={selectedProviderId}
      baseUrl={baseUrl}
      publishableApiKey={publishableApiKey}
      credentials={credentials}
      currencyCode={currencyCode}
      locale={locale}
      messages={messages}
      onSuccess={onSuccess}
      onError={onError}
      onPaid={onPaid}
    />
  )
}
