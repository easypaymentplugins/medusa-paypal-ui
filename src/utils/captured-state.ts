/**
 * Per-cart "money was captured" flag, persisted in sessionStorage.
 *
 * The in-memory `capturedRef` protects a buyer within one page lifetime, but a
 * reload/crash between the capture and the order finalization loses it — the
 * buyer would then see fresh payment buttons for a cart whose money is already
 * taken. Persisting the flag lets the components restore the finalize-only
 * Retry path after a reload instead of offering a second payment.
 *
 * sessionStorage is deliberately chosen over localStorage: it is scoped to the
 * tab/session, so an abandoned flag can't leak into a future visit after the
 * cart id is reused, and it needs no expiry logic. Every access is guarded —
 * private browsing modes and storage-blocking settings throw on access, and a
 * storage failure must never break the payment flow.
 */

const KEY_PREFIX = "__pp_captured::"

export function markCartCaptured(cartId: string): void {
  if (!cartId) return
  try {
    window.sessionStorage.setItem(`${KEY_PREFIX}${cartId}`, String(Date.now()))
  } catch {
    // storage unavailable — in-memory state still covers the common path
  }
}

export function wasCartCaptured(cartId: string): boolean {
  if (!cartId) return false
  try {
    return window.sessionStorage.getItem(`${KEY_PREFIX}${cartId}`) !== null
  } catch {
    return false
  }
}

export function clearCartCaptured(cartId: string): void {
  if (!cartId) return
  try {
    window.sessionStorage.removeItem(`${KEY_PREFIX}${cartId}`)
  } catch {
    // ignore
  }
}
