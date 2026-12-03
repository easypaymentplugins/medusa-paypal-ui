"use client"

import React, { useMemo } from "react"
import { PayPalScriptProvider } from "@paypal/react-paypal-js"
import type { ReactPayPalScriptOptions } from "@paypal/react-paypal-js"
import type { PayPalConfig } from "../client/types"

// "MBJ_Medusa_SI" is the Medusa-platform BN code PayPal assigned on 2026-10-06
// (replacing "MBJTechnolabs_SI_SPB"). Must stay in sync with the backend's
// PAYPAL_PARTNER_ATTRIBUTION_ID so SDK and REST attribution match.
const BN_CODE = "MBJ_Medusa_SI"

export function PayPalProvider(props: {
  config: PayPalConfig
  intent?: "capture" | "authorize"
  disableFunding?: string
  children: React.ReactNode
}) {
  const { config, intent = "capture", disableFunding, children } = props

  const options = useMemo((): ReactPayPalScriptOptions => {
    return {
      clientId: config.client_id,
      currency: config.currency,
      intent,
      components: config.client_token ? "buttons,card-fields" : "buttons",
      "data-client-token": config.client_token || undefined,
      "disable-funding": disableFunding,
      "data-partner-attribution-id": BN_CODE,
    }
  }, [
    config.client_id,
    config.currency,
    config.client_token,
    intent,
    disableFunding,
  ])

  return (
    <PayPalScriptProvider
      key={`${options.clientId}-${options["data-client-token"] ?? "no-token"}`}
      options={options}
    >
      {children}
    </PayPalScriptProvider>
  )
}
