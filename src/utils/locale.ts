/** Norwegian is `no_NO` to PayPal; it rejects the usual codes. */
const PAYPAL_LANGUAGE: Record<string, string> = { nb: "no", nn: "no" }

/**
 * A locale in the form PayPal's script takes (`de_DE`), or undefined.
 *
 * PayPal answers a locale it does not know with HTTP 400, which leaves the
 * checkout without any buttons. `de-DE` is therefore rewritten, and a value
 * without a region (`de`) is dropped so PayPal picks the language itself.
 */
export function toPayPalLocale(locale?: string | null): string | undefined {
  // The script part ("Hans" in zh-Hans-CN) has no place in PayPal's format.
  const match = /^([a-z]{2})(?:[-_][a-z]{4})?[-_]([a-z]{2})$/i.exec(
    (locale || "").trim()
  )
  if (!match) return undefined
  const language = match[1].toLowerCase()
  return `${PAYPAL_LANGUAGE[language] ?? language}_${match[2].toUpperCase()}`
}
