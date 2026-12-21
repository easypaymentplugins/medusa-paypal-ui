"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  DISPATCH_ACTION,
  PayPalScriptProvider,
  SCRIPT_LOADING_STATE,
  usePayPalScriptReducer,
} from "@paypal/react-paypal-js"
import type { ReactPayPalScriptOptions } from "@paypal/react-paypal-js"
import type { PayPalConfig } from "../client/types"
import { toPayPalLocale } from "../utils/locale"
import { whenPayPalScriptsSettled } from "../utils/script-loads"

// "MBJ_Medusa_SI" is the Medusa-platform BN code PayPal assigned on 2026-10-06
// (replacing "MBJTechnolabs_SI_SPB"). Must stay in sync with the backend's
// PAYPAL_PARTNER_ATTRIBUTION_ID so SDK and REST attribution match.
const BN_CODE = "MBJ_Medusa_SI"

/**
 * Starts loading the script. PayPalScriptProvider can do that itself, but it
 * then adds the script twice under React's strict mode (`next dev`), where the
 * second run wipes out the card fields rendered after the first.
 */
function ScriptStarter() {
  const [{ isInitial }, dispatch] = usePayPalScriptReducer()
  useEffect(() => {
    if (!isInitial) return
    return whenPayPalScriptsSettled(() =>
      dispatch({
        type: DISPATCH_ACTION.LOADING_STATUS,
        value: SCRIPT_LOADING_STATE.PENDING,
      })
    )
  }, [isInitial, dispatch])
  return null
}

/** Reports a script that failed to load, so it can be retried without locale. */
function ScriptRejectionWatcher({ onRejected }: { onRejected: () => void }) {
  const [{ isRejected }] = usePayPalScriptReducer()
  useEffect(() => {
    if (isRejected) onRejected()
  }, [isRejected, onRejected])
  return null
}

export function PayPalProvider(props: {
  config: PayPalConfig
  intent?: "capture" | "authorize"
  disableFunding?: string
  /**
   * Language of the PayPal buttons and card fields, such as `de_DE` or
   * `de-DE`. Left out, PayPal picks the language itself.
   */
  locale?: string
  children: React.ReactNode
}) {
  const { config, intent = "capture", disableFunding, children } = props

  // PayPal refuses to serve its script for a locale it does not support. A
  // wrong language is better than no way to pay, so that locale is dropped.
  const wanted = toPayPalLocale(props.locale)
  const [rejectedLocale, setRejectedLocale] = useState<string>()
  const locale = wanted === rejectedLocale ? undefined : wanted

  const options = useMemo((): ReactPayPalScriptOptions => {
    return {
      clientId: config.client_id,
      currency: config.currency,
      intent,
      components: config.client_token ? "buttons,card-fields" : "buttons",
      "data-client-token": config.client_token || undefined,
      "disable-funding": disableFunding,
      "data-partner-attribution-id": BN_CODE,
      ...(locale ? { locale } : {}),
    }
  }, [
    config.client_id,
    config.currency,
    config.client_token,
    intent,
    disableFunding,
    locale,
  ])

  const dropLocale = useCallback(() => {
    console.warn(
      `[PayPal] The script did not load with locale "${locale}". Retrying in PayPal's default language.`
    )
    setRejectedLocale(locale)
  }, [locale])

  return (
    <PayPalScriptProvider
      key={`${options.clientId}-${options["data-client-token"] ?? "no-token"}-${locale ?? ""}`}
      options={options}
      deferLoading
    >
      <ScriptStarter />
      {locale && <ScriptRejectionWatcher onRejected={dropLocale} />}
      {children}
    </PayPalScriptProvider>
  )
}
