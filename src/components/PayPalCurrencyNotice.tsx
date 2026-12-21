"use client"

import React from "react"
import type { PayPalConfig } from "../client/types"
import { usePayPalMessages } from "../messages"

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"

/**
 * Amber warning card shown when PayPal can't accept the cart's currency.
 * Shares the bordered-card design language of the other payment surfaces
 * (icon + title + detail, consistent radius/typography) instead of the old
 * bare gray box, so a declined currency reads as a clear, intentional state.
 */
export function PayPalCurrencyNotice({ config }: { config: PayPalConfig }) {
  const messages = usePayPalMessages()
  if (config.currency_supported) return null

  const errors = config.currency_errors || []

  return (
    <div
      role="alert"
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 12,
        padding: "14px 16px",
        background: "#fffbeb",
        border: "1px solid #fde68a",
        borderRadius: 10,
        fontFamily: FONT_STACK,
      }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#d97706"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={{ flexShrink: 0, marginTop: 1 }}
      >
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <path d="M12 9v4M12 17h.01" />
      </svg>
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "#92400e",
            letterSpacing: "-0.01em",
          }}
        >
          {messages.currencyUnavailable}
        </div>
        {errors.length > 0 && (
          <ul
            style={{
              margin: "6px 0 0",
              paddingLeft: 18,
              fontSize: 13,
              lineHeight: 1.55,
              color: "#b45309",
            }}
          >
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
