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
import { DEFAULT_PAYPAL_MESSAGES, usePayPalMessages } from "../messages"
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

// PayPal's fields answer within milliseconds. When they never do, they are not
// there, and without a limit the pay button would do nothing and say nothing.
const FIELDS_TIMEOUT_MS = 8_000

// What the buyer types reaches us with a short delay. Someone who presses Enter
// or the pay button right after the last digit is ahead of it.
const LAST_KEYSTROKE_MS = 400

/** The state of the hosted fields, or null when they do not answer. */
async function readFields<T>(getState: () => Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), FIELDS_TIMEOUT_MS)
  })
  try {
    return await Promise.race([getState(), timeout])
  } finally {
    clearTimeout(timer)
  }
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
  onSubmitError: (error: unknown) => void
}) {
  const { cardFieldsForm } = usePayPalCardFields()
  const messages = usePayPalMessages()
  const isDisabled = disabled || !cardFieldsForm

  const submit = React.useCallback(async () => {
    if (!cardFieldsForm || disabled) return

    // Check the fields first: an incomplete form is the buyer's to fix in
    // place, without the full-screen processing overlay flashing up.
    try {
      const findProblem = async () => {
        const state = await readFields(() => cardFieldsForm.getState())
        return state
          ? describeCardFieldsState(state, messages)
          : messages.loadFailed
      }
      let invalid = await findProblem()
      if (invalid) {
        // Look again before complaining: the last keystroke may be on its way.
        // Its change event would also clear the message straight away, and the
        // pay button would seem to do nothing.
        await new Promise((resolve) => setTimeout(resolve, LAST_KEYSTROKE_MS))
        invalid = await findProblem()
      }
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
      onSubmitError(e)
    })
  }, [cardFieldsForm, disabled, messages, onInvalid, onSubmit, onSubmitError])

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

  const messages = usePayPalMessages()
  const { alreadyPaid, finalizeFailed } = messages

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
  const [{ isInitial, isPending, isResolved, isRejected }] =
    usePayPalScriptReducer()

  const showOverlay = React.useCallback(() => {
    showProcessingOverlay({
      title: messages.processingTitle,
      detail: messages.processingDetail,
    })
    setDomOverlayUp(true)
  }, [messages.processingTitle, messages.processingDetail])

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
    setError(alreadyPaid)
  }, [cartId, alreadyPaid])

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
      setError(finalizeFailed)
      onError?.(finalizeFailed)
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
    finalizeFailed,
  ])

  // The buyer may see a translated sentence; onError gets the original.
  const reportCardError = (e: unknown) => {
    setError(describeCardError(e, messages))
    onError?.(describeCardError(e, { ...messages, genericError: undefined }))
  }

  // PayPal's fields bring their own hints; only a translated one replaces them.
  const hint = (
    key: "cardNumber" | "expirationPlaceholder" | "securityCodePlaceholder"
  ) =>
    messages[key] === DEFAULT_PAYPAL_MESSAGES[key]
      ? {}
      : { placeholder: messages[key] }

  if (!config.currency_supported) return null

  if (isRejected) {
    return <ErrorBanner>{messages.loadFailed}</ErrorBanner>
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
        {messages.cardUnavailable}
      </div>
    )
  }

  const isSandbox = config.environment === "sandbox"
  const [sandboxBefore, sandboxAfter = ""] =
    messages.sandboxCard.split("{card}")

  if (isInitial || isPending) {
    return (
      <div>
        <AnimationStyles />
        <LoadingCard label={messages.loadingCard} />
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
            throw new Error(messages.finalizing)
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
            reportCardError(e)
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
          reportCardError(e)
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
              {sandboxBefore}
              <strong
                style={{ fontFamily: "monospace", letterSpacing: "0.05em" }}
              >
                4111 1111 1111 1111
              </strong>
              {sandboxAfter}
            </SandboxNotice>
          )}

          <div>
            {/* The PayPal hosted field below is a cross-origin iframe; it cannot be
    associated via htmlFor, and PayPal provides the accessible name inside */}
            <label style={labelStyle} id="_pp-label-card-number">
              {messages.cardNumber}
            </label>
            <HostedField>
              <PayPalNumberField {...hint("cardNumber")} />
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
              {/* The PayPal hosted field below is a cross-origin iframe; it cannot be
    associated via htmlFor, and PayPal provides the accessible name inside */}
              <label style={labelStyle} id="_pp-label-expiry">
                {messages.expirationDate}
              </label>
              <HostedField>
                <PayPalExpiryField {...hint("expirationPlaceholder")} />
              </HostedField>
            </div>
            <div>
              {/* The PayPal hosted field below is a cross-origin iframe; it cannot be
    associated via htmlFor, and PayPal provides the accessible name inside */}
              <label style={labelStyle} id="_pp-label-cvv">
                {messages.securityCode}
              </label>
              <HostedField>
                <PayPalCVVField {...hint("securityCodePlaceholder")} />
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
            <span>{messages.cardSecure}</span>
          </div>

          {completionPending ? (
            <button
              type="button"
              className="_pp-btn"
              onClick={() => void finalizeCapturedPayment()}
              disabled={submitting}
              aria-busy={submitting}
            >
              {messages.retryFinalize}
            </button>
          ) : (
            <SubmitButton
              disabled={submitting}
              busy={submitting}
              label={
                submitting ? messages.processingButton : messages.payByCard
              }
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
              onSubmitError={(e) => {
                resetSubmitState()
                reportCardError(e)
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
