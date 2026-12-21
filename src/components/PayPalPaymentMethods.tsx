"use client"

import React, { useEffect, useId, useRef, useState } from "react"
import { PAYPAL_WALLET_PROVIDER_ID, isPayPalProviderId } from "../constants"
import { usePayPalPaymentMethods } from "../hooks/usePayPalPaymentMethods"
import { PayPalMessagesProvider, usePayPalMessages } from "../messages"
import {
  PayPalPaymentSection,
  type PayPalPaymentSectionProps,
} from "./PayPalPaymentSection"
import { ErrorBanner } from "./internal/ui"

export type PayPalPaymentMethodsProps = Omit<
  PayPalPaymentSectionProps,
  "sessionLoading"
> & {
  /**
   * The payment providers of the cart's region, as your payment step already
   * receives them. Only the PayPal ones are used.
   */
  paymentMethods: ReadonlyArray<{ id: string }> | null | undefined
  /**
   * Called when the buyer picks PayPal or card. Mark it as selected and
   * create the payment session here; the payment form appears once the
   * returned promise resolves.
   */
  onSelect: (providerId: string) => void | Promise<unknown>
}

/**
 * The PayPal and card options of a payment step, complete: the choices with
 * the titles from Medusa Admin, the loading and error states, and the PayPal
 * buttons or card form of the selected one. Methods turned off in Admin, or
 * not enabled in the region, are left out.
 */
export function PayPalPaymentMethods(props: PayPalPaymentMethodsProps) {
  return (
    <PayPalMessagesProvider messages={props.messages}>
      <Methods {...props} />
    </PayPalMessagesProvider>
  )
}

function Methods({
  paymentMethods,
  onSelect,
  ...section
}: PayPalPaymentMethodsProps) {
  const { selectedProviderId } = section
  const messages = usePayPalMessages()
  const groupName = useId()
  const available = (paymentMethods || []).filter((m) =>
    isPayPalProviderId(m.id)
  )

  const { paypalEnabled, paypalTitle, cardEnabled, cardTitle, loading } =
    usePayPalPaymentMethods({
      baseUrl: section.baseUrl,
      publishableApiKey: section.publishableApiKey,
      cartId: section.cartId,
      currencyCode: section.currencyCode,
      credentials: section.credentials,
      enabled: available.length > 0,
    })

  const [settingUp, setSettingUp] = useState(false)
  const [failed, setFailed] = useState(false)
  // Only the latest choice may end the loading state: a buyer can switch
  // while the first session is still being created.
  const attemptRef = useRef(0)

  // Another payment method was chosen outside this component.
  const selectedHere = isPayPalProviderId(selectedProviderId)
  useEffect(() => {
    if (!selectedHere) attemptRef.current++
  }, [selectedHere])

  const select = async (providerId: string) => {
    const attempt = ++attemptRef.current
    setFailed(false)
    setSettingUp(true)
    try {
      await onSelect(providerId)
      if (attempt === attemptRef.current) setSettingUp(false)
    } catch (e: unknown) {
      if (attempt !== attemptRef.current) return
      setSettingUp(false)
      setFailed(true)
      section.onError?.(e instanceof Error ? e.message : String(e))
    }
  }

  // Wait for the admin settings, so a method that is turned off does not
  // flash up and disappear.
  if (available.length === 0 || loading) return null

  const options = available
    .map(({ id }) =>
      id === PAYPAL_WALLET_PROVIDER_ID
        ? { id, title: paypalTitle, enabled: paypalEnabled }
        : { id, title: cardTitle, enabled: cardEnabled }
    )
    .filter((option) => option.enabled)

  return (
    <div style={{ display: "grid", gap: 8 }} data-testid="paypal-methods">
      {options.map(({ id, title }) => {
        const selected = id === selectedProviderId
        return (
          <label
            key={id}
            data-testid={`paypal-method-${id}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              padding: "16px 32px",
              border: `1px solid ${selected ? "var(--pp-accent, #2563eb)" : "#e5e7eb"}`,
              borderRadius: "var(--pp-radius, 8px)",
              cursor: "pointer",
            }}
          >
            <input
              type="radio"
              name={groupName}
              value={id}
              checked={selected}
              onChange={() => void select(id)}
              style={{ accentColor: "var(--pp-accent, #2563eb)" }}
            />
            <span>{title}</span>
          </label>
        )
      })}

      {selectedHere &&
        (failed ? (
          <ErrorBanner>
            {messages.sessionFailed}{" "}
            <button
              type="button"
              onClick={() => void select(selectedProviderId as string)}
              style={{
                font: "inherit",
                color: "inherit",
                textDecoration: "underline",
                background: "none",
                border: 0,
                padding: 0,
                cursor: "pointer",
              }}
            >
              {messages.tryAgain}
            </button>
          </ErrorBanner>
        ) : (
          <PayPalPaymentSection {...section} sessionLoading={settingUp} />
        ))}
    </div>
  )
}
