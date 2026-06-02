"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { createPayPalStoreApi } from "../client/paypal"
import type { PayPalConfig } from "../client/types"

type Args = {
  baseUrl: string
  publishableApiKey?: string
  cartId?: string
  enabled?: boolean
}

const _cache = new Map<string, { config: PayPalConfig; at: number }>()
const CACHE_TTL = 5 * 60 * 1000

function cacheKey(baseUrl: string, cartId?: string) {
  return `${baseUrl}::${cartId ?? ""}`
}

export function usePayPalConfig({
  baseUrl,
  publishableApiKey,
  cartId,
  enabled = true,
}: Args) {
  const api = useMemo(
    () => createPayPalStoreApi({ baseUrl, publishableApiKey }),
    [baseUrl, publishableApiKey]
  )

  const key = cacheKey(baseUrl, cartId)
  const hit = _cache.get(key)
  const seedConfig = hit && Date.now() - hit.at < CACHE_TTL ? hit.config : null

  const [config, setConfig] = useState<PayPalConfig | null>(seedConfig)
  const [loading, setLoading] = useState<boolean>(seedConfig === null && enabled)
  const [error, setError] = useState<string | null>(null)

  const fetchIdRef = useRef(0)

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      setError(null)
      return
    }

    const k = cacheKey(baseUrl, cartId)
    const cached = _cache.get(k)
    if (cached && Date.now() - cached.at < CACHE_TTL) {
      setConfig(cached.config)
      setLoading(false)
      setError(null)
      return
    }

    const id = ++fetchIdRef.current
    let mounted = true
    const controller = new AbortController()

    setLoading(true)
    setError(null)

    ;(async () => {
      try {
        const cfg = await api.getConfig(cartId, controller.signal)
        if (!mounted || id !== fetchIdRef.current) return
        _cache.set(k, { config: cfg, at: Date.now() })
        setConfig(cfg)
      } catch (e: any) {
        if (e?.name === "AbortError") return
        if (!mounted || id !== fetchIdRef.current) return
        setError(e?.message || "Failed to load PayPal config")
      } finally {
        if (mounted && id === fetchIdRef.current) setLoading(false)
      }
    })()

    return () => {
      mounted = false
      controller.abort()
    }
  }, [api, baseUrl, cartId, enabled])

  return { config, loading, error }
}
