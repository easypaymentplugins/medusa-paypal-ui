"use client"

import React, { useMemo } from "react"
import { PayPalScriptProvider } from "@paypal/react-paypal-js"
import type { ReactPayPalScriptOptions } from "@paypal/react-paypal-js"
import type { PayPalConfig } from "../client/types"

const BN_CODE = "MBJTechnolabs_SI_SPB"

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
      "client-id": config.client_id,
      currency: config.currency,
      intent,
      components: config.client_token ? "buttons,card-fields" : "buttons",
      "data-client-token": config.client_token || undefined,
      "disable-funding": disableFunding,
      "data-partner-attribution-id": BN_CODE,
    }
  }, [config, intent, disableFunding])

  return (
    <PayPalScriptProvider
      key={`${options.clientId}-${options["data-client-token"] ?? "no-token"}`}
      options={options}
    >
      {children}
    </PayPalScriptProvider>
  )
}
