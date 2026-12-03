"use client"

/* eslint-disable react-hooks/set-state-in-effect --
   This hook mirrors an external module-level cache into React state inside
   its fetch effect (cache seed, enabled gate, fetch results). Each sync set
   runs at most once per key change, not per render, so no render cascade. */

import { useEffect, useMemo, useRef, useState } from "react"
import { createPayPalStoreApi } from "../client/paypal"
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
  /**
   * The cart's current currency code (e.g. "usd"). Optional, but recommended:
   * when provided it becomes part of the cache key, so a region/currency
   * switch on the same cart refetches the config instead of serving a stale
   * one for up to 5 minutes.
   */
  currencyCode?: string
  credentials?: RequestCredentials
  enabled?: boolean
}

export function usePayPalConfig({
  baseUrl,
  publishableApiKey,
  cartId,
  currencyCode,
  credentials,
  enabled = true,
}: Args) {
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
  const seedConfig = getCachedPayPalConfig(key)

  const [config, setConfig] = useState<PayPalConfig | null>(seedConfig)
  const [loading, setLoading] = useState<boolean>(
    seedConfig === null && enabled
  )
  const [error, setError] = useState<string | null>(null)
  // Bumping this re-runs the effect after an error, bypassing nothing (the
  // failed fetch was never cached) — gives consumers a retry() without
  // tearing down the hook.
  const [retryToken, setRetryToken] = useState(0)

  const fetchIdRef = useRef(0)

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      setError(null)
      return
    }

    const cached = getCachedPayPalConfig(key)
    if (cached) {
      setConfig(cached)
      setLoading(false)
      setError(null)
      return
    }

    const id = ++fetchIdRef.current
    let mounted = true

    setLoading(true)
    setError(null)
    ;(async () => {
      try {
        const cfg = await fetchPayPalConfigShared(key, () =>
          api.getConfig(cartId)
        )
        if (!mounted || id !== fetchIdRef.current) return
        setConfig(cfg)
      } catch (e: unknown) {
        if (!mounted || id !== fetchIdRef.current) return
        setError(
          e instanceof Error ? e.message : "Failed to load PayPal config"
        )
      } finally {
        if (mounted && id === fetchIdRef.current) setLoading(false)
      }
    })()

    return () => {
      mounted = false
    }
  }, [api, key, cartId, enabled, retryToken])

  const retry = useMemo(() => () => setRetryToken((t) => t + 1), [])

  return { config, loading, error, retry }
}
