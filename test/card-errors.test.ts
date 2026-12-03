import { describe, expect, it } from "vitest"
import {
  GENERIC_CARD_ERROR,
  describeCardError,
  describeCardFieldErrors,
  describeCardFieldsState,
} from "../src/utils/card-errors"

/**
 * PayPal's hosted card fields report problems as codes. A buyer must never be
 * shown "INVALID_EXPIRY" — these helpers turn the codes into instructions.
 */

describe("describeCardFieldErrors", () => {
  it("turns each code into an instruction", () => {
    expect(describeCardFieldErrors(["INVALID_NUMBER"])).toBe(
      "Enter a valid card number."
    )
    expect(describeCardFieldErrors(["INVALID_EXPIRY"])).toBe(
      "Enter a valid expiration date."
    )
    expect(describeCardFieldErrors(["INVALID_CVV"])).toBe(
      "Enter a valid security code."
    )
  })

  it("lists several problems in the order the fields appear, once each", () => {
    expect(
      describeCardFieldErrors([
        "INVALID_CVV",
        "invalid_number",
        "INVALID_EXPIRY",
        "INVALID_CVV",
      ])
    ).toBe(
      "Enter a valid card number. Enter a valid expiration date. Enter a valid security code."
    )
  })

  it("returns null when there is nothing it recognizes", () => {
    expect(describeCardFieldErrors([])).toBeNull()
    expect(describeCardFieldErrors(["SOMETHING_ELSE"])).toBeNull()
    expect(describeCardFieldErrors(null)).toBeNull()
    expect(describeCardFieldErrors(undefined)).toBeNull()
  })
})

describe("describeCardFieldsState", () => {
  const field = (isValid: boolean) => ({ isValid, isEmpty: !isValid })

  it("returns null for a valid form", () => {
    expect(
      describeCardFieldsState({
        isFormValid: true,
        errors: [],
        fields: {
          cardNumberField: field(true),
          cardExpiryField: field(true),
          cardCvvField: field(true),
        },
      })
    ).toBeNull()
  })

  it("names an empty field even when PayPal lists no error for it", () => {
    expect(
      describeCardFieldsState({
        isFormValid: false,
        errors: [],
        fields: {
          cardNumberField: field(true),
          cardExpiryField: field(false),
          cardCvvField: field(true),
        },
      })
    ).toBe("Enter a valid expiration date.")
  })

  it("names every invalid field of an untouched form", () => {
    expect(
      describeCardFieldsState({
        isFormValid: false,
        errors: [],
        fields: {
          cardNumberField: field(false),
          cardExpiryField: field(false),
          cardCvvField: field(false),
        },
      })
    ).toBe(
      "Enter a valid card number. Enter a valid expiration date. Enter a valid security code."
    )
  })

  it("includes the codes PayPal reports itself", () => {
    expect(
      describeCardFieldsState({
        isFormValid: false,
        errors: ["INELIGIBLE_CARD_VENDOR"],
        fields: { cardNumberField: field(true) },
      })
    ).toBe("This card type is not accepted. Please use a different card.")
  })

  it("falls back to a generic prompt for an invalid form with no detail", () => {
    expect(describeCardFieldsState({ isFormValid: false })).toBe(
      GENERIC_CARD_ERROR
    )
  })

  it("treats a missing state as nothing to report", () => {
    expect(describeCardFieldsState(null)).toBeNull()
    expect(describeCardFieldsState(undefined)).toBeNull()
  })
})

describe("describeCardError", () => {
  it("translates a rejected submit carrying a field code", () => {
    expect(describeCardError(new Error("INVALID_EXPIRY"))).toBe(
      "Enter a valid expiration date."
    )
    expect(describeCardError({ message: "INVALID_NUMBER,INVALID_CVV" })).toBe(
      "Enter a valid card number. Enter a valid security code."
    )
    expect(describeCardError("INVALID_CVV")).toBe(
      "Enter a valid security code."
    )
  })

  it("keeps a real sentence from the backend", () => {
    const decline =
      "Your card was declined: insufficient funds. Try another card."
    expect(describeCardError(new Error(decline))).toBe(decline)
  })

  it("never shows an unknown machine code", () => {
    expect(describeCardError(new Error("UNPROCESSABLE_ENTITY"))).toBe(
      GENERIC_CARD_ERROR
    )
    expect(describeCardError(new Error("CARD_FIELDS_ERROR_42"))).toBe(
      GENERIC_CARD_ERROR
    )
  })

  it("falls back for empty or shapeless errors", () => {
    expect(describeCardError(new Error(""))).toBe(GENERIC_CARD_ERROR)
    expect(describeCardError(null)).toBe(GENERIC_CARD_ERROR)
    expect(describeCardError(undefined)).toBe(GENERIC_CARD_ERROR)
    expect(describeCardError({})).toBe(GENERIC_CARD_ERROR)
  })
})
