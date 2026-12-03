"use client"

/* eslint-disable react-hooks/set-state-in-effect --
   This hook mirrors an external module-level cache into React state inside
   its fetch effect (cache seed, enabled gate, fetch results). Each sync set
   runs at most once per key change, not per render, so no render cascade. */

import { useEffect, useMemo, useRef, useState } from "react"
import { createPayPalStoreApi } from "../client/paypal"
import { HttpError } from "../client/http"
import {
  configCacheKey,
  fetchPayPalConfigShared,
  getCachedPayPalConfig,
} from "../client/config-cache"
import type { PayPalConfig } from "../client/types"

type Args = {
  baseUrl: string
  publishableApiKey?: string
  cartId?: string
  /** See `usePayPalConfig` — include to bust the cache on currency switches. */
  currencyCode?: string
  credentials?: RequestCredentials
  enabled?: boolean
}

type Result = {
  paypalEnabled: boolean
  paypalTitle: string
  cardEnabled: boolean
  cardTitle: string
  loading: boolean
  /**
   * Non-null when the config fetch failed and the returned flags are the
   * optimistic defaults rather than the merchant's real settings. Storefronts
   * can use this to hide or annotate the PayPal options instead of advertising
   * methods that will fail once selected.
   */
  error: string | null
}

const DEFAULT_RESULT: Result = {
  paypalEnabled: true,
  paypalTitle: "PayPal",
  cardEnabled: true,
  cardTitle: "Credit or Debit Card",
  loading: false,
  error: null,
}

function toResult(cfg: PayPalConfig): Result {
  return {
    paypalEnabled: cfg.paypal_enabled !== false,
    paypalTitle:
      typeof cfg.paypal_title === "string" && cfg.paypal_title
        ? cfg.paypal_title
        : "PayPal",
    cardEnabled: cfg.card_enabled !== false,
    cardTitle:
      typeof cfg.card_title === "string" && cfg.card_title
        ? cfg.card_title
        : "Credit or Debit Card",
    loading: false,
    error: null,
  }
}

export function usePayPalPaymentMethods({
  baseUrl,
  publishableApiKey,
  cartId,
  currencyCode,
  credentials,
  enabled = true,
}: Args): Result {
  const api = useMemo(
    () => createPayPalStoreApi({ baseUrl, publishableApiKey, credentials }),
    [baseUrl, publishableApiKey, credentials]
  )

  const key = configCacheKey({
    baseUrl,
    publishableApiKey,
    cartId,
    currencyCode,
  })
  const seed = getCachedPayPalConfig(key)

  const [result, setResult] = useState<Result>(
    seed ? toResult(seed) : { ...DEFAULT_RESULT, loading: enabled }
  )
  const fetchIdRef = useRef(0)

  useEffect(() => {
    if (!enabled) {
      setResult((prev) => ({ ...prev, loading: false }))
      return
    }

    const cached = getCachedPayPalConfig(key)
    if (cached) {
      setResult(toResult(cached))
      return
    }

    const id = ++fetchIdRef.current
    let mounted = true

    setResult((prev) => ({ ...prev, loading: true }))
    ;(async () => {
      try {
        const cfg = await fetchPayPalConfigShared(key, () =>
          api.getConfig(cartId)
        )
        if (!mounted || id !== fetchIdRef.current) return
        setResult(toResult(cfg))
      } catch (e: unknown) {
        if (!mounted || id !== fetchIdRef.current) return
        const msg = e instanceof Error ? e.message : ""

        // 403 means the backend explicitly refused (plugin disabled for this
        // sales channel / key). Branch on the status code, not message text —
        // the backend's JSON message rarely contains the literal "403".
        if (e instanceof HttpError && e.status === 403) {
          setResult({
            ...DEFAULT_RESULT,
            paypalEnabled: false,
            cardEnabled: false,
            loading: false,
            error: msg || "PayPal is disabled",
          })
          return
        }

        setResult({
          ...DEFAULT_RESULT,
          loading: false,
          error: msg || "Failed to load PayPal payment methods",
        })
      }
    })()

    return () => {
      mounted = false
    }
  }, [api, key, cartId, enabled])

  return result
}
