"use client"

import React, { useMemo, useRef, useState } from "react"
import {
  PayPalCardFieldsProvider,
  PayPalNumberField,
  PayPalExpiryField,
  PayPalCVVField,
  usePayPalCardFields,
  usePayPalScriptReducer,
} from "@paypal/react-paypal-js"

import { createPayPalStoreApi, markPaymentComplete } from "../client/paypal"
import type { PayPalConfig } from "../client/types"
import {
  clearCartCaptured,
  markCartCaptured,
  wasCartCaptured,
} from "../utils/captured-state"
import {
  describeCardError,
  describeCardFieldsState,
} from "../utils/card-errors"
import { isNextRouterError } from "../utils/next-errors"
import {
  showProcessingOverlay,
  hideProcessingOverlay,
} from "../utils/processing-overlay"
import {
  AnimationStyles,
  ErrorBanner,
  LoadingCard,
  LockIcon,
  ProcessingOverlayView,
  SandboxNotice,
} from "./internal/ui"

const cardStyle = {
  input: {
    "font-size": "15px",
    "font-family":
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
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

/**
 * PayPal draws each hosted field inside an iframe with 6px (0.375rem) of
 * padding around the input. Pulling the wrapper out by the same amount lines
 * the inputs up with their labels and with the pay button, and reserving the
 * height stops the form jumping while the iframes load.
 */
const FIELD_FRAME_PADDING = 6
const fieldWrapStyle: React.CSSProperties = {
  position: "relative",
  margin: -FIELD_FRAME_PADDING,
  minHeight: 42 + FIELD_FRAME_PADDING * 2,
}
// An empty box exactly where the hosted input will appear, so the form shows
// its shape straight away instead of blank gaps while PayPal's iframes load.
const fieldPlaceholderStyle: React.CSSProperties = {
  position: "absolute",
  inset: FIELD_FRAME_PADDING,
  height: 42,
  boxSizing: "border-box",
  border: "1px solid #e5e7eb",
  borderRadius: 8,
  background: "#f9fafb",
  pointerEvents: "none",
}

/** A hosted card field over its loading placeholder. */
function HostedField({ children }: { children: React.ReactNode }) {
  return (
    <div style={fieldWrapStyle}>
      <span aria-hidden="true" style={fieldPlaceholderStyle} />
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  )
}

function SubmitButton({
  disabled,
  busy,
  label,
  submitRef,
  onInvalid,
  onSubmit,
  onSubmitError,
}: {
  disabled: boolean
  busy: boolean
  label: string
  /** Lets the Enter key inside a card field trigger the same submit. */
  submitRef: React.MutableRefObject<(() => void) | null>
  onInvalid: (message: string) => void
  /** Returns false when a submit is already in flight. */
  onSubmit: () => boolean
  onSubmitError: (message: string) => void
}) {
  const { cardFieldsForm } = usePayPalCardFields()
  const isDisabled = disabled || !cardFieldsForm

  const submit = React.useCallback(async () => {
    if (!cardFieldsForm || disabled) return

    // Check the fields first: an incomplete form is the buyer's to fix in
    // place, without the full-screen processing overlay flashing up.
    try {
      const invalid = describeCardFieldsState(await cardFieldsForm.getState())
      if (invalid) {
        onInvalid(invalid)
        return
      }
    } catch {
      // getState is unavailable or failed: let submit() report the problem.
    }

    if (!onSubmit()) return
    // submit() returns a promise and its rejection is NOT routed to the
    // provider's onError — PayPal's contract is that the caller catches it.
    // A sync try/catch here would miss it entirely, leaving the buyer stuck
    // under the full-screen processing overlay forever.
    Promise.resolve(cardFieldsForm.submit()).catch((e: unknown) => {
      onSubmitError(describeCardError(e))
    })
  }, [cardFieldsForm, disabled, onInvalid, onSubmit, onSubmitError])

  React.useEffect(() => {
    submitRef.current = () => void submit()
    return () => {
      submitRef.current = null
    }
  }, [submit, submitRef])

  return (
    <button
      type="button"
      className="_pp-btn"
      disabled={isDisabled}
      aria-busy={busy}
      onClick={() => void submit()}
    >
      {label}
    </button>
  )
}

export function PayPalAdvancedCard(props: {
  baseUrl: string
  publishableApiKey?: string
  /** Forwarded to every API call — see `HttpOptions.credentials`. */
  credentials?: RequestCredentials
  cartId: string
  config: PayPalConfig
  onPaid?: (result: Record<string, unknown>) => void | Promise<void>
  onError?: (message: string) => void
}) {
  const {
    baseUrl,
    publishableApiKey,
    credentials,
    cartId,
    config,
    onPaid,
    onError,
  } = props

  const api = useMemo(
    () => createPayPalStoreApi({ baseUrl, publishableApiKey, credentials }),
    [baseUrl, publishableApiKey, credentials]
  )

  const [error, setError] = useState<string | null>(null)
  // A problem with what the buyer typed (as opposed to a failed payment):
  // shown in place, cleared as soon as they edit a field.
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const submitRef = useRef<(() => void) | null>(null)
  const creatingOrderRef = useRef(false)
  // True while the shared full-page DOM overlay is mounted, so the component
  // doesn't also render its own copy on top of it.
  const [domOverlayUp, setDomOverlayUp] = useState(false)
  // Once a capture succeeded the buyer's money is taken: any later failure
  // must retry ONLY the order finalization, never a fresh order/capture.
  const capturedRef = useRef<Record<string, unknown> | null>(null)
  const [completionPending, setCompletionPending] = useState(false)
  const [{ isPending, isResolved, isRejected }] = usePayPalScriptReducer()

  const showOverlay = React.useCallback(() => {
    showProcessingOverlay()
    setDomOverlayUp(true)
  }, [])

  const resetSubmitState = React.useCallback(() => {
    hideProcessingOverlay()
    setDomOverlayUp(false)
    creatingOrderRef.current = false
    submittingRef.current = false
    setSubmitting(false)
  }, [])

  // bfcache restore (Back button after a redirect) revives this page with the
  // old React state — clear the submitting flag so the buyer isn't stuck
  // behind the in-component overlay.
  React.useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        creatingOrderRef.current = false
        submittingRef.current = false
        setSubmitting(false)
        setDomOverlayUp(false)
      }
    }
    window.addEventListener("pageshow", onPageShow)
    return () => window.removeEventListener("pageshow", onPageShow)
  }, [])

  // A reload/crash between capture and finalization loses the in-memory
  // capturedRef — restore it from the persisted per-cart flag so the buyer
  // gets the finalize-only Retry button instead of card fields that would
  // charge (or confusingly fail) again.
  React.useEffect(() => {
    if (capturedRef.current || !wasCartCaptured(cartId)) return
    capturedRef.current = {}
    setCompletionPending(true)
    setError(
      "Your payment was already received for this cart. Please use the button below to finish placing your order — do not pay again."
    )
  }, [cartId])

  const finalizeCapturedPayment = React.useCallback(async () => {
    const captured = capturedRef.current
    if (!captured) return
    setSubmitting(true)
    showOverlay()
    setError(null)
    try {
      const completeResult = await markPaymentComplete(baseUrl, cartId, {
        publishableApiKey,
        credentials,
      })
      // The order is finalized — the persisted "captured" flag has served its
      // purpose. Clear it before the consumer callback (which may redirect).
      clearCartCaptured(cartId)
      await onPaid?.({ ...captured, ...completeResult })
      setCompletionPending(false)
    } catch (e: unknown) {
      if (isNextRouterError(e)) return
      resetSubmitState()
      setCompletionPending(true)
      const msg =
        "Your payment was received, but finalizing your order failed. Please use the Retry button below — do not pay again."
      setError(msg)
      onError?.(msg)
    }
  }, [
    baseUrl,
    cartId,
    publishableApiKey,
    credentials,
    onPaid,
    onError,
    showOverlay,
    resetSubmitState,
  ])

  if (!config.currency_supported) return null

  if (isRejected) {
    return (
      <ErrorBanner>
        PayPal failed to load. Please refresh the page or try a different
        payment method.
      </ErrorBanner>
    )
  }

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

  if (isPending) {
    return (
      <div>
        <AnimationStyles />
        <LoadingCard label="Loading card fields…" />
      </div>
    )
  }

  if (!isResolved) return null

  return (
    <div style={{ position: "relative" }}>
      <AnimationStyles />

      {submitting && !domOverlayUp && (
        <ProcessingOverlayView accent="#2563eb" />
      )}

      <PayPalCardFieldsProvider
        style={cardStyle}
        inputEvents={{
          onChange: () => setFieldError(null),
          onInputSubmitRequest: () => submitRef.current?.(),
        }}
        createOrder={async () => {
          if (creatingOrderRef.current)
            throw new Error("Payment already processing")
          if (capturedRef.current) {
            // Money was already captured for this cart — retry the order
            // finalization instead of creating (and charging) a new order.
            void finalizeCapturedPayment()
            throw new Error(
              "Your payment was already received — finalizing your order."
            )
          }
          creatingOrderRef.current = true
          try {
            setError(null)
            const r = await api.createOrder(cartId, true)
            return r.id
          } catch (e) {
            creatingOrderRef.current = false
            throw e
          }
        }}
        onApprove={async (data: { orderID?: string }) => {
          try {
            setError(null)
            showOverlay()
            const orderId = String(data?.orderID || "")
            if (!orderId)
              throw new Error(
                "PayPal order ID is missing from approval response"
              )
            const result = await api.captureOrder(cartId, orderId)
            capturedRef.current = (result || {}) as Record<string, unknown>
            // Persist across reloads: from here on, only finalization may
            // ever be retried for this cart — never a fresh payment.
            markCartCaptured(cartId)
          } catch (e: unknown) {
            if (isNextRouterError(e)) return
            resetSubmitState()
            const msg = describeCardError(e)
            setError(msg)
            onError?.(msg)
            return
          }
          // Past this point the buyer has been charged: completion failures
          // surface a finalize-only Retry, never a fresh payment.
          await finalizeCapturedPayment()
        }}
        onCancel={() => {
          resetSubmitState()
        }}
        onError={(e: Error | { message?: string }) => {
          const msg = describeCardError(e)
          setError(msg)
          onError?.(msg)
          resetSubmitState()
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
            <SandboxNotice>
              Sandbox mode — use test card{" "}
              <strong
                style={{ fontFamily: "monospace", letterSpacing: "0.05em" }}
              >
                4111 1111 1111 1111
              </strong>{" "}
              with any future date and any CVV.
            </SandboxNotice>
          )}

          <div>
            {/* eslint-disable-next-line jsx-a11y/label-has-associated-control --
    the PayPal hosted field below is a cross-origin iframe; it cannot be
    associated via htmlFor, and PayPal provides the accessible name inside */}
            <label style={labelStyle} id="_pp-label-card-number">
              Card number
            </label>
            <HostedField>
              <PayPalNumberField />
            </HostedField>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
            }}
          >
            <div>
              {/* eslint-disable-next-line jsx-a11y/label-has-associated-control --
    the PayPal hosted field below is a cross-origin iframe; it cannot be
    associated via htmlFor, and PayPal provides the accessible name inside */}
              <label style={labelStyle} id="_pp-label-expiry">
                Expiration date
              </label>
              <HostedField>
                <PayPalExpiryField />
              </HostedField>
            </div>
            <div>
              {/* eslint-disable-next-line jsx-a11y/label-has-associated-control --
    the PayPal hosted field below is a cross-origin iframe; it cannot be
    associated via htmlFor, and PayPal provides the accessible name inside */}
              <label style={labelStyle} id="_pp-label-cvv">
                Security code
              </label>
              <HostedField>
                <PayPalCVVField />
              </HostedField>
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
            <LockIcon color="#6b7280" />
            <span>
              Your card details are encrypted and sent securely to PayPal.
            </span>
          </div>

          {completionPending ? (
            <button
              type="button"
              className="_pp-btn"
              onClick={() => void finalizeCapturedPayment()}
              disabled={submitting}
              aria-busy={submitting}
            >
              Retry — finish placing my order
            </button>
          ) : (
            <SubmitButton
              disabled={submitting}
              busy={submitting}
              label={submitting ? "Processing…" : "Pay by Card"}
              submitRef={submitRef}
              onInvalid={(msg) => {
                // Not reported through onError: nothing failed, the buyer
                // just has a field to fix, and the message is shown here.
                setError(null)
                setFieldError(msg)
              }}
              onSubmit={() => {
                if (submittingRef.current) return false
                submittingRef.current = true
                setError(null)
                setFieldError(null)
                setSubmitting(true)
                showOverlay()
                return true
              }}
              onSubmitError={(msg) => {
                resetSubmitState()
                setError(msg)
                onError?.(msg)
              }}
            />
          )}

          {(fieldError || error) && (
            <ErrorBanner>{fieldError || error}</ErrorBanner>
          )}
        </div>
      </PayPalCardFieldsProvider>
    </div>
  )
}
