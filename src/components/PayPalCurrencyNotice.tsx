"use client"

import React from "react"
import type { PayPalConfig } from "../client/types"

export function PayPalCurrencyNotice({ config }: { config: PayPalConfig }) {
  if (config.currency_supported) return null

  return (
    <div style={{ padding: 12, border: "1px solid #ddd", borderRadius: 10 }}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>PayPal currency issue</div>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {(config.currency_errors || []).map((e, i) => (
          <li key={i}>{e}</li>
        ))}
      </ul>
    </div>
  )
}
