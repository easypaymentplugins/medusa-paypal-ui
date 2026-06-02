"use client"

import React, { useCallback } from "react"
import { PayPalCurrencyNotice } from "./PayPalCurrencyNotice"
import { PayPalAdvancedCard } from "./PayPalAdvancedCard"
import { PayPalProvider } from "./PayPalProvider"
import { PayPalSmartButtons } from "./PayPalSmartButtons"
import { usePayPalConfig } from "../hooks/usePayPalConfig"
import { isNextRedirectError } from "../client/paypal"

export const PAYPAL_WALLET_PROVIDER_ID = "pp_paypal_paypal" as const
export const PAYPAL_CARD_PROVIDER_ID = "pp_paypal_card_paypal_card" as const

const PAYPAL_PROVIDER_IDS = [
  PAYPAL_WALLET_PROVIDER_ID,
  PAYPAL_CARD_PROVIDER_ID,
] as const

export function isPayPalProviderId(id?: string | null): boolean {
  if (!id) return false
  return PAYPAL_PROVIDER_IDS.includes(id as (typeof PAYPAL_PROVIDER_IDS)[number])
}

const SPIN_STYLE = `@keyframes _pp_section_spin { to { transform: rotate(360deg) } }`

function SessionInitCard() {
  return (
    <div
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
      <style>{SPIN_STYLE}</style>
      <div
        style={{
          width: 20,
          height: 20,
          borderRadius: "50%",
          border: "2.5px solid #e5e7eb",
          borderTopColor: "#0070ba",
          animation: "_pp_section_spin .7s linear infinite",
          flexShrink: 0,
        }}
      />
      <div style={{ fontSize: 13, fontWeight: 500, color: "#111827" }}>
        Setting up payment…
      </div>
    </div>
  )
}

function ConfigLoadingCard() {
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
          animation: "_pp_section_spin .7s linear infinite",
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

function ErrorCard({ message }: { message: string }) {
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

export type PayPalPaymentSectionProps = {
  cartId: string
  selectedProviderId: string | null | undefined
  baseUrl: string
  publishableApiKey?: string
  sessionLoading?: boolean
  onSuccess?: (cartId: string) => void
  onError?: (message: string) => void
  onPaid?: (result: unknown) => void
}

export function PayPalPaymentSection({
  cartId,
  selectedProviderId,
  baseUrl,
  publishableApiKey,
  sessionLoading = false,
  onSuccess,
  onError,
  onPaid,
}: PayPalPaymentSectionProps) {
  const shouldRender = isPayPalProviderId(selectedProviderId)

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
  if (sessionLoading) return <SessionInitCard />
  if (loading) return <ConfigLoadingCard />
  if (error) return <ErrorCard message={error} />
  if (!config) return null

  if (config.paypal_enabled === false && selectedProviderId === PAYPAL_WALLET_PROVIDER_ID) {
    return null
  }

  const isCardProvider = selectedProviderId === PAYPAL_CARD_PROVIDER_ID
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
