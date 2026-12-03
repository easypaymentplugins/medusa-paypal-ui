import type { PayPalConfig } from "./types"

/**
 * Shared module-level cache for `/store/paypal/config` responses.
 *
 * Both `usePayPalConfig` and `usePayPalPaymentMethods` read the same endpoint;
 * sharing one cache (and one in-flight promise per key) means a checkout page
 * that mounts both hooks issues a single network request instead of two.
 *
 * The key includes the publishable API key and an optional currency code so a
 * region/currency switch on the same cart busts the cache instead of serving
 * a stale config for up to the TTL.
 */

type Entry = { config: PayPalConfig; at: number }

const MAX_CACHE_ENTRIES = 50
const CACHE_TTL_MS = 5 * 60 * 1000

/** Separator that cannot appear in URLs, API keys, cart ids, or currencies. */
const SEP = "\u0001"

const cache = new Map<string, Entry>()
const inflight = new Map<string, Promise<PayPalConfig>>()

export function configCacheKey(args: {
  baseUrl: string
  publishableApiKey?: string
  cartId?: string
  currencyCode?: string
}): string {
  return [
    args.baseUrl,
    args.publishableApiKey ?? "",
    args.cartId ?? "",
    (args.currencyCode ?? "").toLowerCase(),
  ].join(SEP)
}

export function getCachedPayPalConfig(key: string): PayPalConfig | null {
  const hit = cache.get(key)
  if (!hit) return null
  if (Date.now() - hit.at >= CACHE_TTL_MS) {
    cache.delete(key)
    return null
  }
  return hit.config
}

/**
 * Drop cached configs — all of them, or only the entries for one cart.
 * Call after anything that changes what the config endpoint would return
 * (region/currency switch, plugin settings change).
 */
export function invalidatePayPalConfigCache(cartId?: string): void {
  if (cartId === undefined) {
    cache.clear()
    return
  }
  for (const key of [...cache.keys()]) {
    if (key.split(SEP)[2] === cartId) cache.delete(key)
  }
}

/**
 * Fetch a config, deduplicating concurrent requests for the same key.
 *
 * The fetcher deliberately receives no caller AbortSignal: the resulting
 * promise may be shared by several mounted hooks, so one unmounting must not
 * cancel the others. Callers discard the result after unmount instead; the
 * HTTP client's own timeout bounds the request.
 */
export function fetchPayPalConfigShared(
  key: string,
  fetcher: () => Promise<PayPalConfig>
): Promise<PayPalConfig> {
  const existing = inflight.get(key)
  if (existing) return existing

  const p = (async () => {
    try {
      const config = await fetcher()
      if (cache.size >= MAX_CACHE_ENTRIES && !cache.has(key)) {
        const oldest = cache.keys().next().value
        if (oldest !== undefined) cache.delete(oldest)
      }
      cache.set(key, { config, at: Date.now() })
      return config
    } finally {
      inflight.delete(key)
    }
  })()

  inflight.set(key, p)
  return p
}
