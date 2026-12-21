"use client"

import React, { useCallback } from "react"
import { PayPalCurrencyNotice } from "../components/PayPalCurrencyNotice"
import { PayPalAdvancedCard } from "../components/PayPalAdvancedCard"
import { PayPalProvider } from "../components/PayPalProvider"
import { PayPalSmartButtons } from "../components/PayPalSmartButtons"
import {
  PAYPAL_WALLET_PROVIDER_ID as DEFAULT_PAYPAL_PROVIDER_ID,
  PAYPAL_CARD_PROVIDER_ID as DEFAULT_PAYPAL_CARD_PROVIDER_ID,
} from "../constants"
import { usePayPalConfig } from "../hooks/usePayPalConfig"
import { AnimationStyles } from "../components/internal/ui"
import {
  PayPalMessagesProvider,
  usePayPalMessages,
  type PayPalMessages,
} from "../messages"

function PayPalLoadingCard() {
  const messages = usePayPalMessages()
  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "14px 16px",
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
          width: 22,
          height: 22,
          borderRadius: "50%",
          border: "2.5px solid #e5e7eb",
          borderTopColor: "#0070ba",
          flexShrink: 0,
        }}
      />
      <div>
        <div style={{ fontSize: 13, fontWeight: 500, color: "#111827" }}>
          {messages.connecting}
        </div>
        <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
          {messages.connectingDetail}
        </div>
      </div>
    </div>
  )
}

function PayPalErrorCard({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  const messages = usePayPalMessages()
  return (
    <div
      role="alert"
      style={{
        padding: "12px 16px",
        background: "#fef2f2",
        border: "1px solid #fecaca",
        borderRadius: 10,
        fontSize: 13,
        color: "#b91c1c",
      }}
    >
      {messages.genericError || message}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          style={{
            display: "block",
            marginTop: 8,
            padding: "6px 14px",
            background: "#ffffff",
            color: "#b91c1c",
            border: "1px solid #fecaca",
            borderRadius: 6,
            fontSize: 13,
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          {messages.tryAgain}
        </button>
      )}
    </div>
  )
}

/**
 * Shown when the merchant has disabled the selected PayPal method in admin
 * settings. Rendering nothing here (the old behavior) left the buyer staring
 * at blank space under a selected payment option.
 */
function PayPalUnavailableCard({ label }: { label: string }) {
  const messages = usePayPalMessages()
  return (
    <div
      role="status"
      style={{
        padding: "12px 16px",
        background: "#f9fafb",
        border: "1px solid #e5e7eb",
        borderRadius: 10,
        fontSize: 13,
        color: "#6b7280",
      }}
    >
      {messages.methodUnavailable.replace("{method}", () => label)}
    </div>
  )
}

export type MedusaNextPayPalAdapterProps = {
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
  providerIds?: {
    paypal?: string
    paypalCard?: string
  }
  /**
   * Language of the PayPal buttons and card fields, such as `de_DE` or
   * `de-DE`. Left out, or not supported by PayPal, PayPal picks the language.
   */
  locale?: string
  /** Translations of the texts shown to the buyer. Missing keys stay English. */
  messages?: Partial<PayPalMessages>
  onSuccess?: (cartId: string) => void | Promise<void>
  onError?: (message: string) => void
  onPaid?: (result: unknown) => void | Promise<void>
}

export function MedusaNextPayPalAdapter(props: MedusaNextPayPalAdapterProps) {
  return (
    <PayPalMessagesProvider messages={props.messages}>
      <Adapter {...props} />
    </PayPalMessagesProvider>
  )
}

function Adapter(props: MedusaNextPayPalAdapterProps) {
  const {
    cartId,
    selectedProviderId,
    baseUrl,
    publishableApiKey,
    credentials,
    currencyCode,
    providerIds,
    locale,
    onSuccess,
    onError,
    onPaid,
  } = props

  const paypalProviderId = providerIds?.paypal || DEFAULT_PAYPAL_PROVIDER_ID
  const paypalCardProviderId =
    providerIds?.paypalCard || DEFAULT_PAYPAL_CARD_PROVIDER_ID

  const shouldRender =
    selectedProviderId === paypalProviderId ||
    selectedProviderId === paypalCardProviderId

  const { config, loading, error, retry } = usePayPalConfig({
    baseUrl,
    publishableApiKey,
    credentials,
    cartId,
    currencyCode,
    enabled: shouldRender,
  })

  const handlePaid = useCallback(
    async (captureResult: unknown) => {
      onPaid?.(captureResult)
      await onSuccess?.(cartId)
    },
    [cartId, onPaid, onSuccess]
  )

  if (!shouldRender) return null

  if (loading) return <PayPalLoadingCard />

  if (error) return <PayPalErrorCard message={error} onRetry={retry} />

  if (!config) return null

  const isCardProvider = selectedProviderId === paypalCardProviderId
  if (config.paypal_enabled === false && !isCardProvider) {
    return <PayPalUnavailableCard label={config.paypal_title || "PayPal"} />
  }
  if (isCardProvider && config.card_enabled === false) {
    return <PayPalUnavailableCard label={config.card_title || "Card payment"} />
  }

  const disableFunding = Array.isArray(config.disable_buttons)
    ? config.disable_buttons.join(",")
    : undefined

  return (
    <div key={selectedProviderId} style={{ display: "grid", gap: 12 }}>
      <PayPalCurrencyNotice config={config} />
      <PayPalProvider
        config={config}
        intent={config.intent === "authorize" ? "authorize" : "capture"}
        disableFunding={disableFunding}
        locale={locale}
      >
        {isCardProvider ? (
          <PayPalAdvancedCard
            baseUrl={baseUrl}
            publishableApiKey={publishableApiKey}
            credentials={credentials}
            cartId={cartId}
            config={config}
            onPaid={handlePaid}
            onError={onError}
          />
        ) : (
          <PayPalSmartButtons
            baseUrl={baseUrl}
            publishableApiKey={publishableApiKey}
            credentials={credentials}
            cartId={cartId}
            config={config}
            onPaid={handlePaid}
            onError={onError}
          />
        )}
      </PayPalProvider>
    </div>
  )
}
