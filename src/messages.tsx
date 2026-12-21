"use client"

import React, { createContext, useContext, useMemo } from "react"

/**
 * Every sentence the checkout shows to a buyer. Pass translations through the
 * `messages` prop; any key left out keeps the English text below.
 */
export type PayPalMessages = {
  /** Shown while the PayPal settings load. */
  connecting: string
  connectingDetail: string
  /** Shown while the payment session is being created. */
  settingUp: string
  loadingPayPal: string
  loadingCard: string
  /** PayPal's script could not be loaded. */
  loadFailed: string
  /** PayPal offers no button for this buyer, currency or amount. */
  notAvailable: string
  /** The method is turned off in Medusa Admin. `{method}` is its title. */
  methodUnavailable: string
  currencyUnavailable: string
  processingTitle: string
  /** A line break (`\n`) is kept. */
  processingDetail: string
  /** The buyer paid, then reloaded before the order was placed. */
  alreadyPaid: string
  finalizing: string
  /** The buyer paid, but placing the order failed. */
  finalizeFailed: string
  retryFinalize: string
  tryAgain: string
  /** The payment session could not be created. */
  sessionFailed: string
  cardNumber: string
  expirationDate: string
  securityCode: string
  /** Hints inside the empty fields. The card number reuses `cardNumber`. */
  expirationPlaceholder: string
  securityCodePlaceholder: string
  cardSecure: string
  payByCard: string
  processingButton: string
  invalidCardNumber: string
  invalidExpirationDate: string
  invalidSecurityCode: string
  invalidCardName: string
  cardNotAccepted: string
  checkCardDetails: string
  cardUnavailable: string
  /** Sandbox only. */
  sandboxWallet: string
  /** Sandbox only. `{card}` is the test card number. */
  sandboxCard: string
  /**
   * Replaces error text that comes from PayPal or your backend, such as a
   * decline reason, which is in English. Left out, that text is shown as is.
   * `onError` always receives the original.
   */
  genericError?: string
}

export const DEFAULT_PAYPAL_MESSAGES: PayPalMessages = {
  connecting: "Connecting to PayPal…",
  connectingDetail: "Setting up secure payment",
  settingUp: "Setting up payment…",
  loadingPayPal: "Loading PayPal…",
  loadingCard: "Loading card fields…",
  loadFailed:
    "PayPal failed to load. Please refresh the page or try a different payment method.",
  notAvailable:
    "PayPal is not available for this purchase. Please try a different payment method.",
  methodUnavailable:
    "{method} is currently unavailable. Please choose a different payment method.",
  currencyUnavailable: "PayPal isn't available for this currency",
  processingTitle: "Processing your payment",
  processingDetail:
    "This may take a few moments. Please do not close\nor refresh this page.",
  alreadyPaid:
    "Your payment was already received for this cart. Please use the button below to finish placing your order — do not pay again.",
  finalizing: "Your payment was already received — finalizing your order.",
  finalizeFailed:
    "Your payment was received, but finalizing your order failed. Please use the Retry button below — do not pay again.",
  retryFinalize: "Retry — finish placing my order",
  tryAgain: "Try again",
  sessionFailed: "The payment could not be set up. Please try again.",
  cardNumber: "Card number",
  expirationDate: "Expiration date",
  securityCode: "Security code",
  expirationPlaceholder: "MM / YY",
  securityCodePlaceholder: "CVV",
  cardSecure: "Your card details are encrypted and sent securely to PayPal.",
  payByCard: "Pay by Card",
  processingButton: "Processing…",
  invalidCardNumber: "Enter a valid card number.",
  invalidExpirationDate: "Enter a valid expiration date.",
  invalidSecurityCode: "Enter a valid security code.",
  invalidCardName: "Enter the name on the card.",
  cardNotAccepted:
    "This card type is not accepted. Please use a different card.",
  checkCardDetails: "Please check your card details and try again.",
  cardUnavailable:
    "Card fields unavailable — missing client token from backend.",
  sandboxWallet:
    "Sandbox mode — you will not be charged. Use your PayPal sandbox account to complete the payment.",
  sandboxCard:
    "Sandbox mode — use test card {card} with any future date and any CVV.",
}

/** The defaults with the given texts on top; empty values are ignored. */
export function resolvePayPalMessages(
  messages?: Partial<PayPalMessages> | null,
  base: PayPalMessages = DEFAULT_PAYPAL_MESSAGES
): PayPalMessages {
  const given = Object.entries(messages || {}).filter(
    ([, text]) => typeof text === "string" && text !== ""
  )
  return { ...base, ...(Object.fromEntries(given) as Partial<PayPalMessages>) }
}

const MessagesContext = createContext<PayPalMessages>(DEFAULT_PAYPAL_MESSAGES)

/**
 * Carries translations to every PayPal component below it. The adapter and
 * the payment components do this for their own `messages` prop; use it
 * directly when composing the lower-level components yourself.
 */
export function PayPalMessagesProvider({
  messages,
  children,
}: {
  messages?: Partial<PayPalMessages>
  children: React.ReactNode
}) {
  const parent = useContext(MessagesContext)
  const value = useMemo(
    () => resolvePayPalMessages(messages, parent),
    [messages, parent]
  )
  return (
    <MessagesContext.Provider value={value}>
      {children}
    </MessagesContext.Provider>
  )
}

export function usePayPalMessages(): PayPalMessages {
  return useContext(MessagesContext)
}
