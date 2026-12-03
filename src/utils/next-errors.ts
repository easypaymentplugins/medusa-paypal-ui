/**
 * Detect Next.js router errors (redirect / notFound) that must be re-thrown.
 *
 * Next.js implements redirect() and notFound() by throwing special errors with
 * a `digest` property starting with "NEXT_REDIRECT" or "NEXT_NOT_FOUND".
 * Catching these in user-land try/catch blocks prevents the navigation from
 * happening.  Because this package can't import from `next` (it's a peer dep),
 * we detect them by duck-typing the digest.
 */
export function isNextRouterError(e: unknown): boolean {
  if (typeof e !== "object" || e === null || !("digest" in e)) return false
  const digest = (e as { digest: unknown }).digest
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_REDIRECT") ||
      digest.startsWith("NEXT_NOT_FOUND") ||
      // Next.js 15: notFound()/forbidden()/unauthorized() throw
      // HTTPAccessFallbackError with digest "NEXT_HTTP_ERROR_FALLBACK;<status>".
      digest.startsWith("NEXT_HTTP_ERROR_FALLBACK"))
  )
}
