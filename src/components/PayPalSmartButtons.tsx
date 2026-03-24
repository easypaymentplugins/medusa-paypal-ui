"use client"
import React, { useMemo, useState } from "react"
import { PayPalButtons } from "@paypal/react-paypal-js"
import { createPayPalStoreApi } from "../client/paypal"
import type { PayPalConfig } from "../client/types"

const SPIN_STYLE = `@keyframes _pp_spin { to { transform: rotate(360deg) } }`

const BUTTON_WIDTH_MAP: Record<string, string> = {
  small: "300px",
  medium: "400px",
  large: "500px",
  responsive: "100%",
}

async function markPaymentComplete(
  baseUrl: string,
  cartId: string,
  publishableApiKey?: string
): Promise<void> {
  try {
    await fetch(`${baseUrl.replace(/\/$/, "")}/store/paypal-complete`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(publishableApiKey ? { "x-publishable-api-key": publishableApiKey } : {}),
      },
      body: JSON.stringify({ cart_id: cartId }),
      credentials: "include",
    })
  } catch (e) {
    console.warn("[PayPal] paypal-complete call failed:", e)
  }
}

export function PayPalSmartButtons(props: {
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
  const [processing, setProcessing] = useState(false)

  if (!config.currency_supported) return null

  const containerWidth = BUTTON_WIDTH_MAP[config.button_width ?? "responsive"] ?? "100%"

  return (
    <div style={{ width: containerWidth, position: "relative" }}>
      <style>{SPIN_STYLE}</style>

      {processing && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 10,
            background: "rgba(255,255,255,0.90)",
            borderRadius: 8,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            minHeight: 60,
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: "50%",
              border: "2.5px solid #e5e7eb",
              borderTopColor: "#0070ba",
              animation: "_pp_spin .7s linear infinite",
            }}
          />
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 13, color: "#374151", fontWeight: 500 }}>
              Processing your payment…
            </div>
            <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>
              Please do not close or refresh this page
            </div>
          </div>
        </div>
      )}

      {config.environment === "sandbox" && (
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
            padding: "10px 14px",
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            borderRadius: 8,
            fontSize: 13,
            color: "#1e40af",
            lineHeight: 1.5,
            marginBottom: 10,
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#1e40af"
            strokeWidth="2"
            strokeLinecap="round"
            style={{ flexShrink: 0, marginTop: 1 }}
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
          <span>
            Sandbox mode — you will not be charged. Use your PayPal sandbox
            account to complete the payment.
          </span>
        </div>
      )}

      <PayPalButtons
        style={{
          layout: "vertical",
          color: config.button_color,
          shape: config.button_shape,
          label: config.button_label,
          height: config.button_height,
        }}
        createOrder={async () => {
          setError(null)
          const r = await api.createOrder(cartId)
          return r.id
        }}
        onApprove={async (data: { orderID?: string }) => {
          try {
            setProcessing(true)
            setError(null)
            const orderId = String(data?.orderID || "")
            const result = await api.captureOrder(cartId, orderId)

            await markPaymentComplete(baseUrl, cartId, publishableApiKey)

            onPaid?.(result)
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : "Payment capture failed"
            setError(msg)
            onError?.(msg)
            setProcessing(false)
          }
        }}
        onCancel={() => {
          setProcessing(false)
        }}
        onError={(err: Error | { message?: string }) => {
          setProcessing(false)
          const msg = err instanceof Error ? err.message : err?.message || "PayPal error"
          setError(msg)
          onError?.(msg)
        }}
      />

      {error ? (
        <div
          style={{
            marginTop: 10,
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
            padding: "10px 14px",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            borderRadius: 8,
            fontSize: 13,
            color: "#b91c1c",
            lineHeight: 1.5,
          }}
        >
          <span style={{ flexShrink: 0, fontSize: 15 }}>⚠️</span>
          <span>{error}</span>
        </div>
      ) : null}
    </div>
  )
}
