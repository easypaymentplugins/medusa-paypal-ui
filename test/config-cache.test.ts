import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import {
  configCacheKey,
  getCachedPayPalConfig,
  fetchPayPalConfigShared,
  invalidatePayPalConfigCache,
} from "../src/client/config-cache"
import type { PayPalConfig } from "../src/client/types"

function makeConfig(overrides: Partial<PayPalConfig> = {}): PayPalConfig {
  return {
    environment: "sandbox",
    client_id: "client_1",
    currency: "usd",
    currency_supported: true,
    currency_errors: [],
    supported_currencies: ["usd"],
    ...overrides,
  }
}

// The cache is module-level state shared across tests — reset it every time.
beforeEach(() => {
  invalidatePayPalConfigCache()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe("configCacheKey", () => {
  it("includes baseUrl, publishableApiKey and cartId in the key", () => {
    const base = {
      baseUrl: "https://a.test",
      publishableApiKey: "pk_1",
      cartId: "cart_1",
      currencyCode: "usd",
    }
    expect(configCacheKey(base)).toBe(configCacheKey({ ...base }))
    expect(configCacheKey(base)).not.toBe(
      configCacheKey({ ...base, baseUrl: "https://b.test" })
    )
    expect(configCacheKey(base)).not.toBe(
      configCacheKey({ ...base, publishableApiKey: "pk_2" })
    )
    expect(configCacheKey(base)).not.toBe(
      configCacheKey({ ...base, cartId: "cart_2" })
    )
    expect(configCacheKey(base)).not.toBe(
      configCacheKey({ ...base, currencyCode: "eur" })
    )
  })

  it("lowercases the currency code so USD and usd share an entry", () => {
    const args = { baseUrl: "https://a.test", cartId: "cart_1" }
    expect(configCacheKey({ ...args, currencyCode: "USD" })).toBe(
      configCacheKey({ ...args, currencyCode: "usd" })
    )
  })

  it("distinguishes a missing cartId from a present one", () => {
    const args = { baseUrl: "https://a.test", publishableApiKey: "pk_1" }
    expect(configCacheKey(args)).not.toBe(
      configCacheKey({ ...args, cartId: "cart_1" })
    )
  })
})

describe("getCachedPayPalConfig / TTL", () => {
  it("returns a stored config before the TTL and null after it", async () => {
    vi.useFakeTimers()
    const key = configCacheKey({ baseUrl: "https://ttl.test" })
    const config = makeConfig()
    await fetchPayPalConfigShared(key, async () => config)

    expect(getCachedPayPalConfig(key)).toBe(config)

    vi.advanceTimersByTime(5 * 60 * 1000 - 1)
    expect(getCachedPayPalConfig(key)).toBe(config)

    vi.advanceTimersByTime(1)
    expect(getCachedPayPalConfig(key)).toBeNull()
  })

  it("returns null for a key that was never stored", () => {
    expect(
      getCachedPayPalConfig(configCacheKey({ baseUrl: "https://miss.test" }))
    ).toBeNull()
  })
})

describe("invalidatePayPalConfigCache", () => {
  it("clears every entry when called with no cart id", async () => {
    const keyA = configCacheKey({ baseUrl: "https://inv.test", cartId: "a" })
    const keyB = configCacheKey({ baseUrl: "https://inv.test", cartId: "b" })
    await fetchPayPalConfigShared(keyA, async () => makeConfig())
    await fetchPayPalConfigShared(keyB, async () => makeConfig())

    invalidatePayPalConfigCache()

    expect(getCachedPayPalConfig(keyA)).toBeNull()
    expect(getCachedPayPalConfig(keyB)).toBeNull()
  })

  it("clears only the entries for the given cart id", async () => {
    const cartAUsd = configCacheKey({
      baseUrl: "https://inv.test",
      cartId: "cart_a",
      currencyCode: "usd",
    })
    const cartAEur = configCacheKey({
      baseUrl: "https://inv.test",
      cartId: "cart_a",
      currencyCode: "eur",
    })
    const cartB = configCacheKey({
      baseUrl: "https://inv.test",
      cartId: "cart_b",
    })
    await fetchPayPalConfigShared(cartAUsd, async () => makeConfig())
    await fetchPayPalConfigShared(cartAEur, async () => makeConfig())
    await fetchPayPalConfigShared(cartB, async () => makeConfig())

    invalidatePayPalConfigCache("cart_a")

    expect(getCachedPayPalConfig(cartAUsd)).toBeNull()
    expect(getCachedPayPalConfig(cartAEur)).toBeNull()
    expect(getCachedPayPalConfig(cartB)).not.toBeNull()
  })
})

describe("fetchPayPalConfigShared", () => {
  it("dedupes concurrent fetches for the same key (fetcher called once)", async () => {
    let resolveFetch!: (c: PayPalConfig) => void
    const fetcher = vi.fn(
      () =>
        new Promise<PayPalConfig>((resolve) => {
          resolveFetch = resolve
        })
    )
    const key = configCacheKey({ baseUrl: "https://dedupe.test" })

    const p1 = fetchPayPalConfigShared(key, fetcher)
    const p2 = fetchPayPalConfigShared(key, fetcher)
    expect(fetcher).toHaveBeenCalledTimes(1)

    const config = makeConfig()
    resolveFetch(config)
    const [a, b] = await Promise.all([p1, p2])
    expect(a).toBe(config)
    expect(b).toBe(config)
  })

  it("does not dedupe across different keys", async () => {
    const fetcher = vi.fn(async () => makeConfig())
    await Promise.all([
      fetchPayPalConfigShared(
        configCacheKey({ baseUrl: "https://k1.test" }),
        fetcher
      ),
      fetchPayPalConfigShared(
        configCacheKey({ baseUrl: "https://k2.test" }),
        fetcher
      ),
    ])
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it("clears the in-flight slot on failure so the next call re-invokes the fetcher", async () => {
    const config = makeConfig()
    let calls = 0
    const fetcher = vi.fn(async () => {
      calls++
      if (calls === 1) throw new Error("boom")
      return config
    })
    const key = configCacheKey({ baseUrl: "https://fail.test" })

    await expect(fetchPayPalConfigShared(key, fetcher)).rejects.toThrow("boom")
    // A failed fetch must not be cached.
    expect(getCachedPayPalConfig(key)).toBeNull()

    await expect(fetchPayPalConfigShared(key, fetcher)).resolves.toBe(config)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it("serves subsequent callers from the cache after a success", async () => {
    const key = configCacheKey({ baseUrl: "https://cached.test" })
    const config = makeConfig()
    await fetchPayPalConfigShared(key, async () => config)
    expect(getCachedPayPalConfig(key)).toBe(config)
  })

  it("caps the cache at 50 entries, evicting the oldest", async () => {
    const keys: string[] = []
    for (let i = 0; i < 50; i++) {
      const key = configCacheKey({ baseUrl: `https://cap.test/${i}` })
      keys.push(key)
      await fetchPayPalConfigShared(key, async () =>
        makeConfig({ client_id: `client_${i}` })
      )
    }
    expect(getCachedPayPalConfig(keys[0])).not.toBeNull()

    const extra = configCacheKey({ baseUrl: "https://cap.test/extra" })
    await fetchPayPalConfigShared(extra, async () => makeConfig())

    // The oldest entry made room for the new one; everything else survives.
    expect(getCachedPayPalConfig(keys[0])).toBeNull()
    expect(getCachedPayPalConfig(keys[1])).not.toBeNull()
    expect(getCachedPayPalConfig(keys[49])).not.toBeNull()
    expect(getCachedPayPalConfig(extra)).not.toBeNull()
  })
})
