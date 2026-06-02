"use client"

import React, { useMemo, useState } from "react"
import {
  PayPalCardFieldsProvider,
  PayPalNumberField,
  PayPalExpiryField,
  PayPalCVVField,
  usePayPalCardFields,
} from "@paypal/react-paypal-js"

import { createPayPalStoreApi, markPaymentComplete } from "../client/paypal"
import type { PayPalConfig } from "../client/types"

const SPIN_STYLE = `@keyframes _pp_spin { to { transform: rotate(360deg) } }`

const cardStyle = {
  input: {
    "font-size": "15px",
    "font-family": "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    "font-weight": "400",
    color: "#111827",
    padding: "0 14px",
    height: "42px",
    "border-radius": "8px",
    border: "1px solid #d1d5db",
    background: "#ffffff",
    "box-shadow": "none",
    transition: "border-color 0.15s ease",
  },
  "::placeholder": {
    color: "#9ca3af",
  },
  ".invalid": {
    color: "#dc2626",
    border: "1px solid #fca5a5",
    background: "#fff7f7",
    "box-shadow": "none",
  },
  ".valid": {
    color: "#111827",
    border: "1px solid #d1d5db",
    "box-shadow": "none",
  },
  "input:focus": {
    outline: "none",
    border: "1px solid #2563eb",
    "box-shadow": "0 0 0 3px rgba(37,99,235,0.12)",
  },
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 500,
  color: "#374151",
  marginBottom: 6,
  letterSpacing: "0.01em",
}

function SubmitButton({
  disabled,
  label,
  onSubmit,
  onSubmitError,
}: {
  disabled: boolean
  label: string
  onSubmit: () => void
  onSubmitError: (message: string) => void
}) {
  const { cardFieldsForm } = usePayPalCardFields()
  const isDisabled = disabled || !cardFieldsForm

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={() => {
        onSubmit()
        // submit() can reject (network / tokenization / 3DS) WITHOUT firing the
        // provider onError, which would otherwise leave the "Processing…"
        // overlay stuck forever. Always catch it and surface the error.
        const submitted = cardFieldsForm?.submit()
        if (submitted && typeof submitted.catch === "function") {
          submitted.catch((e: unknown) => {
            onSubmitError(
              e instanceof Error ? e.message : "Card payment failed. Please try again."
            )
          })
        }
      }}
      style={{
        width: "100%",
        height: 48,
        padding: "0 20px",
        borderRadius: 8,
        border: "none",
        background: isDisabled
          ? "#e5e7eb"
          : "linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)",
        color: isDisabled ? "#9ca3af" : "#ffffff",
        fontSize: 15,
        fontWeight: 600,
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        cursor: isDisabled ? "not-allowed" : "pointer",
        letterSpacing: "0.01em",
        boxShadow: isDisabled
          ? "none"
          : "0 1px 3px rgba(37,99,235,0.3), 0 1px 2px rgba(0,0,0,0.06)",
        transition: "all 0.15s ease",
      }}
      onMouseEnter={(e) => {
        if (!isDisabled) {
          ;(e.target as HTMLButtonElement).style.background =
            "linear-gradient(180deg, #1d4ed8 0%, #1e40af 100%)"
          ;(e.target as HTMLButtonElement).style.boxShadow =
            "0 4px 6px rgba(37,99,235,0.35), 0 2px 4px rgba(0,0,0,0.06)"
        }
      }}
      onMouseLeave={(e) => {
        if (!isDisabled) {
          ;(e.target as HTMLButtonElement).style.background =
            "linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)"
          ;(e.target as HTMLButtonElement).style.boxShadow =
            "0 1px 3px rgba(37,99,235,0.3), 0 1px 2px rgba(0,0,0,0.06)"
        }
      }}
    >
      {label}
    </button>
  )
}

export function PayPalAdvancedCard(props: {
  baseUrl: string
  publishableApiKey?: string
  cartId: string
  config: PayPalConfig
  onPaid?: (result: Record<string, unknown>) => void
  onError?: (message: string) => void
}) {
  const { baseUrl, publishableApiKey, cartId, config, onPaid, onError } = props

  const api = useMemo(
    () => createPayPalStoreApi({ baseUrl, publishableApiKey }),
    [baseUrl, publishableApiKey]
  )

  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!config.currency_supported) return null

  if (!config.client_token) {
    return (
      <div
        style={{
          padding: "12px 16px",
          background: "#fefce8",
          border: "1px solid #fde68a",
          borderRadius: 8,
          fontSize: 13,
          color: "#92400e",
        }}
      >
        Card fields unavailable — missing client token from backend.
      </div>
    )
  }

  const isSandbox = config.environment === "sandbox"

  return (
    <div style={{ position: "relative" }}>
      <style>{SPIN_STYLE}</style>

      {submitting && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 20,
            background: "rgba(255,255,255,0.92)",
            borderRadius: 12,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 14,
            minHeight: 180,
          }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: "50%",
              border: "3px solid #dbeafe",
              borderTopColor: "#2563eb",
              animation: "_pp_spin .75s linear infinite",
            }}
          />
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: "#111827" }}>
              Processing your payment…
            </div>
            <div style={{ fontSize: 13, color: "#6b7280", marginTop: 4 }}>
              Please do not close or refresh this page
            </div>
          </div>
        </div>
      )}

      <PayPalCardFieldsProvider
        style={cardStyle}
        createOrder={async () => {
          setError(null)
          const r = await api.createOrder(cartId, true)
          return r.id
        }}
        onApprove={async (data: { orderID?: string }) => {
          try {
            setError(null)
            const orderId = String(data?.orderID || "")
            const result = await api.captureOrder(cartId, orderId)

            const completeResult = await markPaymentComplete(baseUrl, cartId, publishableApiKey)

            onPaid?.({ ...result, ...completeResult })
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : "Card payment failed"
            setError(msg)
            onError?.(msg)
          } finally {
            setSubmitting(false)
          }
        }}
        onCancel={() => {
          setSubmitting(false)
        }}
        onError={(e: Error | { message?: string }) => {
          const msg = e instanceof Error ? e.message : e?.message || "CardFields error"
          setError(msg)
          onError?.(msg)
          setSubmitting(false)
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            width: "100%",
          }}
        >
          {isSandbox && (
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                padding: "10px 14px",
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
                borderRadius: 8,
                fontSize: 13,
                color: "#1e40af",
                lineHeight: 1.55,
              }}
            >
              <span style={{ fontSize: 15, flexShrink: 0, marginTop: 1 }}>🧪</span>
              <span>
                Sandbox mode — use test card{" "}
                <strong style={{ fontFamily: "monospace", letterSpacing: "0.05em" }}>
                  4111 1111 1111 1111
                </strong>{" "}
                with any future date and any CVV.
              </span>
            </div>
          )}

          <div>
            <label style={labelStyle}>Card number</label>
            <PayPalNumberField />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
            }}
          >
            <div>
              <label style={labelStyle}>Expiration date</label>
              <PayPalExpiryField />
            </div>
            <div>
              <label style={labelStyle}>Security code</label>
              <PayPalCVVField />
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              color: "#6b7280",
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#10b981"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span>Your payment is secured with 256-bit SSL encryption</span>
          </div>

          <SubmitButton
            disabled={submitting}
            label={submitting ? "Processing…" : "Pay by Card"}
            onSubmit={() => {
              setError(null)
              setSubmitting(true)
            }}
            onSubmitError={(msg) => {
              setError(msg)
              onError?.(msg)
              setSubmitting(false)
            }}
          />

          {error && (
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                padding: "10px 14px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                borderRadius: 8,
                fontSize: 13,
                color: "#b91c1c",
                lineHeight: 1.5,
              }}
            >
              <span style={{ flexShrink: 0, marginTop: 1 }}>⚠️</span>
              <span>{error}</span>
            </div>
          )}
        </div>
      </PayPalCardFieldsProvider>
    </div>
  )
}
