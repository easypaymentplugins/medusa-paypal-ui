"use client"

import React, { useCallback } from "react"
import { PayPalCurrencyNotice } from "../components/PayPalCurrencyNotice"
import { PayPalAdvancedCard } from "../components/PayPalAdvancedCard"
import { PayPalProvider } from "../components/PayPalProvider"
import { PayPalSmartButtons } from "../components/PayPalSmartButtons"
import { usePayPalConfig } from "../hooks/usePayPalConfig"
import { isNextRedirectError } from "../client/paypal"

const DEFAULT_PAYPAL_PROVIDER_ID = "pp_paypal_paypal"
const DEFAULT_PAYPAL_CARD_PROVIDER_ID = "pp_paypal_card_paypal_card"

const SPIN_STYLE = `@keyframes _pp_spin { to { transform: rotate(360deg) } }`

function PayPalLoadingCard() {
  return (
    <div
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
      <style>{SPIN_STYLE}</style>
      <div
        style={{
          width: 22,
          height: 22,
          borderRadius: "50%",
          border: "2.5px solid #e5e7eb",
          borderTopColor: "#0070ba",
          animation: "_pp_spin .7s linear infinite",
          flexShrink: 0,
        }}
      />
      <div>
        <div style={{ fontSize: 13, fontWeight: 500, color: "#111827" }}>
          Connecting to PayPal…
        </div>
        <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
          Setting up secure payment
        </div>
      </div>
    </div>
  )
}

function PayPalErrorCard({ message }: { message: string }) {
  return (
    <div
      style={{
        padding: "12px 16px",
        background: "#fef2f2",
        border: "1px solid #fecaca",
        borderRadius: 10,
        fontSize: 13,
        color: "#b91c1c",
      }}
    >
      {message}
    </div>
  )
}

export type MedusaNextPayPalAdapterProps = {
  cartId: string
  selectedProviderId: string | null | undefined
  baseUrl: string
  publishableApiKey?: string
  providerIds?: {
    paypal?: string
    paypalCard?: string
  }
  onSuccess?: (cartId: string) => void
  onError?: (message: string) => void
  onPaid?: (result: unknown) => void
}

export function MedusaNextPayPalAdapter(props: MedusaNextPayPalAdapterProps) {
  const {
    cartId,
    selectedProviderId,
    baseUrl,
    publishableApiKey,
    providerIds,
    onSuccess,
    onError,
    onPaid,
  } = props

  const paypalProviderId = providerIds?.paypal || DEFAULT_PAYPAL_PROVIDER_ID
  const paypalCardProviderId = providerIds?.paypalCard || DEFAULT_PAYPAL_CARD_PROVIDER_ID

  const shouldRender =
    selectedProviderId === paypalProviderId ||
    selectedProviderId === paypalCardProviderId

  const { config, loading, error } = usePayPalConfig({
    baseUrl,
    publishableApiKey,
    cartId,
    enabled: shouldRender,
  })

  const handlePaid = useCallback(
    (captureResult: unknown) => {
      onPaid?.(captureResult)
      // onSuccess usually calls placeOrder(), which redirects on success. Run it
      // without blocking the spinner, but surface real failures so a captured
      // payment never ends silently with no order and no error shown.
      Promise.resolve(onSuccess?.(cartId)).catch((e: unknown) => {
        if (isNextRedirectError(e)) return
        onError?.(
          e instanceof Error
            ? e.message
            : "Your payment was taken but the order could not be finalized. Please contact support before paying again."
        )
      })
    },
    [cartId, onPaid, onSuccess, onError]
  )

  if (!shouldRender) return null

  if (loading) return <PayPalLoadingCard />

  if (error) return <PayPalErrorCard message={error} />

  if (!config) return null

  const isCardProvider = selectedProviderId === paypalCardProviderId
  if (config.paypal_enabled === false && !isCardProvider) return null
  if (isCardProvider && config.card_enabled === false) return null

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
      >
        {isCardProvider ? (
          <PayPalAdvancedCard
            baseUrl={baseUrl}
            publishableApiKey={publishableApiKey}
            cartId={cartId}
            config={config}
            onPaid={handlePaid}
            onError={onError}
          />
        ) : (
          <PayPalSmartButtons
            baseUrl={baseUrl}
            publishableApiKey={publishableApiKey}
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
