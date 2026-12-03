/**
 * Buyer-facing wording for PayPal hosted card field errors.
 *
 * The card fields report problems as codes (`INVALID_EXPIRY`, …) — both in
 * `getState().errors` and as the message of a rejected `submit()`. Shown raw,
 * a code tells the buyer nothing, so they are mapped to plain instructions
 * here.
 */

const FIELD_MESSAGES: Record<string, string> = {
  INVALID_NUMBER: "Enter a valid card number.",
  INVALID_EXPIRY: "Enter a valid expiration date.",
  INVALID_CVV: "Enter a valid security code.",
  INVALID_NAME: "Enter the name on the card.",
  INELIGIBLE_CARD_VENDOR:
    "This card type is not accepted. Please use a different card.",
}

/** Order the messages are shown in: top-to-bottom, as the fields appear. */
const FIELD_ORDER = [
  "INVALID_NAME",
  "INVALID_NUMBER",
  "INELIGIBLE_CARD_VENDOR",
  "INVALID_EXPIRY",
  "INVALID_CVV",
]

export const GENERIC_CARD_ERROR =
  "Please check your card details and try again."

/**
 * One sentence for a set of card field error codes, or null when the list has
 * no code we know. Several invalid fields read as one instruction each.
 */
export function describeCardFieldErrors(
  codes: readonly unknown[] | null | undefined
): string | null {
  if (!Array.isArray(codes)) return null
  const known = new Set(
    codes
      .map((code) =>
        String(code ?? "")
          .trim()
          .toUpperCase()
      )
      .filter((code) => code in FIELD_MESSAGES)
  )
  if (known.size === 0) return null
  return FIELD_ORDER.filter((code) => known.has(code))
    .map((code) => FIELD_MESSAGES[code])
    .join(" ")
}

/**
 * Wording for whatever a failed card submit produced. Field codes become
 * instructions; a real sentence from the backend (a decline reason, for
 * example) is kept; anything else that looks like a bare code falls back to a
 * generic prompt.
 */
export function describeCardError(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : String((error as { message?: unknown } | null)?.message ?? "")
  const message = raw.trim()
  if (!message) return GENERIC_CARD_ERROR

  // submit() can reject with one code or several ("INVALID_NUMBER,INVALID_CVV").
  const fromCodes = describeCardFieldErrors(message.split(/[\s,;]+/))
  if (fromCodes) return fromCodes

  // A bare machine code we do not know: never show it to a buyer.
  if (/^[A-Z0-9_]+$/.test(message)) return GENERIC_CARD_ERROR

  return message
}

type FieldState = { isValid?: boolean; isEmpty?: boolean } | null | undefined

/** The part of PayPal's card fields state this module reads. */
export type CardFieldsStateLike = {
  isFormValid?: boolean
  errors?: readonly unknown[]
  fields?: {
    cardNumberField?: FieldState
    cardExpiryField?: FieldState
    cardCvvField?: FieldState
  }
} | null

/**
 * What to tell the buyer about the card form before submitting it, or null
 * when the form is valid. Reads each rendered field's validity (an empty
 * field is invalid but is not always listed in `errors`) and adds the codes
 * PayPal reports itself, such as an unsupported card brand.
 */
export function describeCardFieldsState(
  state: CardFieldsStateLike | undefined
): string | null {
  if (!state || state.isFormValid === true) return null

  const codes: unknown[] = [...(state.errors || [])]
  const fields = state.fields || {}
  if (fields.cardNumberField && fields.cardNumberField.isValid === false) {
    codes.push("INVALID_NUMBER")
  }
  if (fields.cardExpiryField && fields.cardExpiryField.isValid === false) {
    codes.push("INVALID_EXPIRY")
  }
  if (fields.cardCvvField && fields.cardCvvField.isValid === false) {
    codes.push("INVALID_CVV")
  }

  return describeCardFieldErrors(codes) || GENERIC_CARD_ERROR
}
