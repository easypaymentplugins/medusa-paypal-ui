"use client"
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { PayPalButtons, usePayPalScriptReducer } from "@paypal/react-paypal-js"
import { createPayPalStoreApi, markPaymentComplete } from "../client/paypal"
import type { PayPalConfig } from "../client/types"
import {
  clearCartCaptured,
  markCartCaptured,
  wasCartCaptured,
} from "../utils/captured-state"
import { isNextRouterError } from "../utils/next-errors"
import {
  showProcessingOverlay,
  hideProcessingOverlay,
} from "../utils/processing-overlay"
import {
  AnimationStyles,
  ErrorBanner,
  LoadingCard,
  ProcessingOverlayView,
  SandboxNotice,
} from "./internal/ui"

// The admin "button width" setting is an upper bound, never a fixed width: a
// fixed 400px button overflowed checkout columns narrower than that.
const BUTTON_MAX_WIDTH_MAP: Record<string, string> = {
  small: "300px",
  medium: "400px",
  large: "500px",
  responsive: "none",
}

export function PayPalSmartButtons(props: {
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
  const [processing, setProcessing] = useState(false)
  // Synchronous mirror of `processing` — React state updates are async, so a
  // second click in the same tick would slip past a state-based guard.
  const processingRef = useRef(false)
  // True while the shared full-page DOM overlay is mounted, so the component
  // doesn't also render its own copy on top of it.
  const [domOverlayUp, setDomOverlayUp] = useState(false)
  const [buttonsReady, setButtonsReady] = useState(false)
  const [loadTimedOut, setLoadTimedOut] = useState(false)
  // Once a capture succeeded, the buyer's money is taken — any later failure
  // (order finalization, consumer callback) must retry ONLY the finalization,
  // never a fresh createOrder/capture, or a retry click would charge again.
  const capturedRef = useRef<Record<string, unknown> | null>(null)
  const [completionPending, setCompletionPending] = useState(false)
  const [{ isPending, isResolved, isRejected }] = usePayPalScriptReducer()

  const startProcessing = useCallback(() => {
    processingRef.current = true
    setProcessing(true)
  }, [])

  const stopProcessing = useCallback(() => {
    hideProcessingOverlay()
    setDomOverlayUp(false)
    processingRef.current = false
    setProcessing(false)
  }, [])

  const showOverlay = useCallback(() => {
    showProcessingOverlay()
    setDomOverlayUp(true)
  }, [])

  const handleInit = useCallback(() => {
    setButtonsReady(true)
  }, [])

  // bfcache restore (Back button after a redirect) revives this page with the
  // old React state — clear the processing flag so the buyer isn't stuck
  // behind the in-component overlay.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        processingRef.current = false
        setProcessing(false)
        setDomOverlayUp(false)
      }
    }
    window.addEventListener("pageshow", onPageShow)
    return () => window.removeEventListener("pageshow", onPageShow)
  }, [])

  // A reload/crash between capture and finalization loses the in-memory
  // capturedRef — restore it from the persisted per-cart flag so the buyer
  // gets the finalize-only Retry button instead of payment buttons that would
  // fail confusingly against an already-captured PayPal order.
  useEffect(() => {
    if (capturedRef.current || !wasCartCaptured(cartId)) return
    capturedRef.current = {}
    setCompletionPending(true)
    const msg =
      "Your payment was already received for this cart. Please use the button below to finish placing your order — do not pay again."
    setError(msg)
  }, [cartId])

  // The PayPal SDK never calls onInit when the buttons are ineligible (wrong
  // country/currency/funding) — it silently renders nothing. Without a
  // fallback the buyer stares at "Loading PayPal…" forever.
  useEffect(() => {
    if (!isResolved || buttonsReady) {
      return
    }
    const t = setTimeout(() => setLoadTimedOut(true), 10_000)
    return () => clearTimeout(t)
  }, [isResolved, buttonsReady])

  const finalizeCapturedPayment = useCallback(async () => {
    const captured = capturedRef.current
    if (!captured) return
    startProcessing()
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
      stopProcessing()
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
    startProcessing,
    showOverlay,
    stopProcessing,
  ])

  const showSpinner =
    (isPending || (isResolved && !buttonsReady)) && !loadTimedOut

  if (!config.currency_supported) return null

  const containerMaxWidth =
    BUTTON_MAX_WIDTH_MAP[config.button_width ?? "responsive"] ?? "none"

  return (
    <div
      style={{
        width: "100%",
        maxWidth: containerMaxWidth,
        position: "relative",
      }}
    >
      <AnimationStyles />

      {processing && !domOverlayUp && (
        <ProcessingOverlayView accent="#0070ba" />
      )}

      {showSpinner && <LoadingCard label="Loading PayPal…" />}

      {loadTimedOut && !buttonsReady && !isRejected && (
        <ErrorBanner>
          PayPal is not available for this purchase. Please try a different
          payment method.
        </ErrorBanner>
      )}

      {isRejected && (
        <ErrorBanner>
          PayPal failed to load. Please refresh the page or try a different
          payment method.
        </ErrorBanner>
      )}

      {config.environment === "sandbox" && buttonsReady && (
        <SandboxNotice style={{ marginBottom: 10 }}>
          Sandbox mode — you will not be charged. Use your PayPal sandbox
          account to complete the payment.
        </SandboxNotice>
      )}

      {isResolved && !completionPending && (
        <div
          style={
            buttonsReady
              ? undefined
              : {
                  position: "absolute",
                  left: -9999,
                  opacity: 0,
                  pointerEvents: "none",
                }
          }
        >
          <PayPalButtons
            forceReRender={[config.currency, config.intent, cartId]}
            onInit={handleInit}
            style={{
              layout: "vertical",
              color: config.button_color,
              shape: config.button_shape,
              label: config.button_label,
              height: config.button_height,
            }}
            createOrder={async () => {
              // Ref, not state: a double click lands before React applies the
              // state update, so only the synchronous ref reliably blocks the
              // second createOrder (and its duplicate PayPal order).
              if (processingRef.current)
                throw new Error("Payment already processing")
              if (capturedRef.current) {
                // Money was already captured for this cart — retry the order
                // finalization instead of creating (and charging) a new order.
                void finalizeCapturedPayment()
                throw new Error(
                  "Your payment was already received — finalizing your order."
                )
              }
              setError(null)
              startProcessing()
              try {
                const r = await api.createOrder(cartId)
                return r.id
              } catch (e: unknown) {
                stopProcessing()
                throw e
              }
            }}
            onApprove={async (data: { orderID?: string }) => {
              try {
                startProcessing()
                showOverlay()
                setError(null)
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
                stopProcessing()
                const msg =
                  e instanceof Error ? e.message : "Payment capture failed"
                setError(msg)
                onError?.(msg)
                return
              }
              // Past this point the buyer has been charged: completion failures
              // surface a finalize-only Retry, never a fresh payment.
              await finalizeCapturedPayment()
            }}
            onCancel={() => {
              stopProcessing()
            }}
            onError={(err: Error | { message?: string }) => {
              stopProcessing()
              const msg =
                err instanceof Error
                  ? err.message
                  : err?.message || "PayPal error"
              setError(msg)
              onError?.(msg)
            }}
          />
        </div>
      )}

      {completionPending && (
        <button
          type="button"
          onClick={() => void finalizeCapturedPayment()}
          disabled={processing}
          aria-busy={processing}
          className="_pp-btn"
          style={{ marginTop: 4 }}
        >
          Retry — finish placing my order
        </button>
      )}

      {error ? (
        <ErrorBanner style={{ marginTop: 10 }}>{error}</ErrorBanner>
      ) : null}
    </div>
  )
}
