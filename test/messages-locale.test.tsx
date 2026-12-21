/* eslint-disable @typescript-eslint/no-explicit-any -- stand-ins for the PayPal SDK */
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"

type ScriptState = {
  isPending: boolean
  isResolved: boolean
  isRejected: boolean
}

const sdk = vi.hoisted(() => ({
  options: [] as Record<string, unknown>[],
  rejectLocale: null as string | null,
  buttons: null as Record<string, any> | null,
  numberProps: null as Record<string, any> | null,
  form: null as Record<string, any> | null,
}))

// PayPal's real script cannot run in jsdom. The stand-in records the options
// it was given and can refuse a locale, the way PayPal's server does.
vi.mock("@paypal/react-paypal-js", async () => {
  const React = await import("react")
  const Ctx = React.createContext<ScriptState>({
    isPending: false,
    isResolved: true,
    isRejected: false,
  })
  return {
    PayPalScriptProvider: ({ options, children }: any) => {
      sdk.options.push(options)
      const isRejected = !!options.locale && options.locale === sdk.rejectLocale
      return React.createElement(
        Ctx.Provider,
        { value: { isPending: false, isResolved: !isRejected, isRejected } },
        children
      )
    },
    usePayPalScriptReducer: () => [React.useContext(Ctx), () => {}],
    PayPalButtons: (props: any) => {
      sdk.buttons = props
      const { onInit } = props
      React.useEffect(() => onInit?.(), [onInit])
      return React.createElement("div", { "data-testid": "buttons" })
    },
    PayPalCardFieldsProvider: ({ children }: any) => children,
    PayPalNumberField: (props: any) => {
      sdk.numberProps = props
      return null
    },
    PayPalExpiryField: () => null,
    PayPalCVVField: () => null,
    usePayPalCardFields: () => ({ cardFieldsForm: sdk.form }),
  }
})

import {
  MedusaNextPayPalAdapter,
  PayPalPaymentMethods,
  invalidatePayPalConfigCache,
  showProcessingOverlay,
  hideProcessingOverlay,
} from "../src/index"
import { DEFAULT_PAYPAL_MESSAGES, resolvePayPalMessages } from "../src/messages"
import {
  describeCardError,
  describeCardFieldsState,
} from "../src/utils/card-errors"
import { toPayPalLocale } from "../src/utils/locale"

const WALLET = "pp_paypal_paypal"
const CARD = "pp_paypal_card_paypal_card"

const config = {
  environment: "sandbox",
  client_id: "client",
  client_token: "token",
  currency: "EUR",
  currency_supported: true,
  currency_errors: [],
  supported_currencies: ["EUR"],
}

function stubConfig(overrides: Record<string, unknown> = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const failed = url.includes("/create-order")
      return {
        ok: !failed,
        status: failed ? 400 : 200,
        headers: { get: () => "application/json" },
        text: async () =>
          JSON.stringify(
            failed
              ? { message: "Backend says no" }
              : { ...config, ...overrides }
          ),
      }
    })
  )
}

const lastOptions = () => sdk.options[sdk.options.length - 1]

const base = { cartId: "cart_1", baseUrl: "https://ui.test" }

beforeEach(() => {
  invalidatePayPalConfigCache()
  sessionStorage.clear()
  sdk.options.length = 0
  sdk.rejectLocale = null
  sdk.buttons = null
  sdk.form = null
  stubConfig()
})

afterEach(() => {
  cleanup()
  hideProcessingOverlay()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("toPayPalLocale", () => {
  it.each([
    ["de_DE", "de_DE"],
    ["de-DE", "de_DE"],
    ["DE-de", "de_DE"],
    ["zh-Hans-CN", "zh_CN"],
    ["nb-NO", "no_NO"],
    ["nn_NO", "no_NO"],
    ["de", undefined],
    ["", undefined],
    [undefined, undefined],
    ["de_DE&x=1", undefined],
  ])("%s -> %s", (given, expected) => {
    expect(toPayPalLocale(given)).toBe(expected)
  })
})

describe("locale", () => {
  it("is not sent when left out", async () => {
    render(<MedusaNextPayPalAdapter {...base} selectedProviderId={WALLET} />)
    await screen.findByTestId("buttons")
    expect(sdk.options.every((o) => !("locale" in o))).toBe(true)
  })

  it("is passed to the PayPal script in PayPal's format", async () => {
    render(
      <MedusaNextPayPalAdapter
        {...base}
        selectedProviderId={WALLET}
        locale="de-DE"
      />
    )
    await screen.findByTestId("buttons")
    expect(lastOptions().locale).toBe("de_DE")
  })

  it("is dropped when PayPal refuses it, so the buyer can still pay", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    sdk.rejectLocale = "xx_YY"
    render(
      <MedusaNextPayPalAdapter
        {...base}
        selectedProviderId={WALLET}
        locale="xx_YY"
      />
    )
    await screen.findByTestId("buttons")
    expect(lastOptions()).not.toHaveProperty("locale")
    expect(screen.queryByRole("alert")).toBeNull()
  })
})

describe("messages", () => {
  it("keeps the English default for keys left out or empty", () => {
    const m = resolvePayPalMessages({ payByCard: "Mit Karte", tryAgain: "" })
    expect(m.payByCard).toBe("Mit Karte")
    expect(m.tryAgain).toBe(DEFAULT_PAYPAL_MESSAGES.tryAgain)
  })

  it("translates the card form and keeps the test card number in place", async () => {
    render(
      <MedusaNextPayPalAdapter
        {...base}
        selectedProviderId={CARD}
        messages={{
          cardNumber: "Kartennummer",
          payByCard: "Mit Karte zahlen",
          sandboxCard: "Testmodus: Karte {card} verwenden.",
        }}
      />
    )
    expect(await screen.findByText("Kartennummer")).toBeTruthy()
    expect(screen.getByRole("button").textContent).toBe("Mit Karte zahlen")
    expect(
      screen.getByText("4111 1111 1111 1111").parentElement?.textContent
    ).toBe("Testmodus: Karte 4111 1111 1111 1111 verwenden.")
    expect(screen.getByText("Expiration date")).toBeTruthy()
    expect(sdk.numberProps).toEqual({ placeholder: "Kartennummer" })
    cleanup()
    render(<MedusaNextPayPalAdapter {...base} selectedProviderId={CARD} />)
    await screen.findByText("Card number")
    expect(sdk.numberProps).toEqual({})
  })

  it("names the disabled method where the translation puts it", async () => {
    stubConfig({ card_enabled: false, card_title: "Karte $&" })
    render(
      <MedusaNextPayPalAdapter
        {...base}
        selectedProviderId={CARD}
        messages={{ methodUnavailable: "Zurzeit nicht möglich: {method}" }}
      />
    )
    expect(
      await screen.findByText("Zurzeit nicht möglich: Karte $&")
    ).toBeTruthy()
  })

  it("shows genericError to the buyer and the original to onError", async () => {
    const onError = vi.fn()
    render(
      <MedusaNextPayPalAdapter
        {...base}
        selectedProviderId={WALLET}
        messages={{ genericError: "Zahlung fehlgeschlagen." }}
        onError={onError}
      />
    )
    await screen.findByTestId("buttons")
    act(() => sdk.buttons!.onError(new Error("Backend says no")))
    expect(screen.getByRole("alert").textContent).toBe(
      "Zahlung fehlgeschlagen."
    )
    expect(onError).toHaveBeenCalledWith("Backend says no")
  })

  it("shows the original error when genericError is not set", async () => {
    render(<MedusaNextPayPalAdapter {...base} selectedProviderId={WALLET} />)
    await screen.findByTestId("buttons")
    act(() => sdk.buttons!.onError(new Error("Backend says no")))
    expect(screen.getByRole("alert").textContent).toBe("Backend says no")
  })

  it("translates the retry state of a cart that was already paid", async () => {
    const { markCartCaptured } = await import("../src/index")
    markCartCaptured("cart_1")
    render(
      <MedusaNextPayPalAdapter
        {...base}
        selectedProviderId={WALLET}
        messages={{ alreadyPaid: "Bereits bezahlt.", retryFinalize: "Fertig" }}
      />
    )
    expect(await screen.findByText("Bereits bezahlt.")).toBeTruthy()
    expect(screen.getByRole("button").textContent).toBe("Fertig")
    expect(screen.queryByTestId("buttons")).toBeNull()
  })

  it("puts overlay texts in as text, not HTML", () => {
    showProcessingOverlay({ title: "<img src=x>", detail: "a\nb" })
    const overlay = document.getElementById("__pp_processing_overlay")!
    expect(overlay.querySelector("img")).toBeNull()
    expect(overlay.textContent).toContain("<img src=x>")
    hideProcessingOverlay()
    showProcessingOverlay()
    expect(document.body.textContent).toContain("Processing your payment")
  })

  it("translates card field problems, but not into genericError", () => {
    const m = resolvePayPalMessages({
      invalidCardNumber: "Nummer?",
      genericError: "Fehler",
    })
    expect(describeCardError("INVALID_NUMBER", m)).toBe("Nummer?")
    expect(describeCardError("Declined by bank", m)).toBe("Fehler")
    expect(
      describeCardFieldsState(
        { isFormValid: false, errors: ["INVALID_NUMBER"] },
        m
      )
    ).toBe("Nummer?")
  })
})

describe("card fields that do not answer", () => {
  it("tells the buyer instead of ignoring the pay button", async () => {
    const submit = vi.fn()
    sdk.form = { getState: () => new Promise(() => {}), submit }
    render(<MedusaNextPayPalAdapter {...base} selectedProviderId={CARD} />)
    const pay = await screen.findByText(DEFAULT_PAYPAL_MESSAGES.payByCard)

    vi.useFakeTimers()
    try {
      fireEvent.click(pay)
      await act(() => vi.advanceTimersByTimeAsync(20_000))
    } finally {
      vi.useRealTimers()
    }
    expect(screen.getByRole("alert").textContent).toBe(
      DEFAULT_PAYPAL_MESSAGES.loadFailed
    )
    expect(submit).not.toHaveBeenCalled()
  })
})

describe("paying right after the last keystroke", () => {
  const field = (isValid: boolean) => ({ isValid, isEmpty: !isValid })
  const state = (cvvValid: boolean) => ({
    isFormValid: cvvValid,
    errors: [],
    fields: {
      cardNumberField: field(true),
      cardExpiryField: field(true),
      cardCvvField: field(cvvValid),
    },
  })

  it("submits when the fields catch up", async () => {
    const submit = vi.fn(async () => {})
    const getState = vi
      .fn()
      .mockResolvedValueOnce(state(false))
      .mockResolvedValue(state(true))
    sdk.form = { getState, submit }
    render(<MedusaNextPayPalAdapter {...base} selectedProviderId={CARD} />)
    fireEvent.click(await screen.findByText(DEFAULT_PAYPAL_MESSAGES.payByCard))
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("still names the field that stays incomplete", async () => {
    const submit = vi.fn(async () => {})
    sdk.form = { getState: vi.fn().mockResolvedValue(state(false)), submit }
    render(<MedusaNextPayPalAdapter {...base} selectedProviderId={CARD} />)
    fireEvent.click(await screen.findByText(DEFAULT_PAYPAL_MESSAGES.payByCard))
    expect((await screen.findByRole("alert")).textContent).toBe(
      DEFAULT_PAYPAL_MESSAGES.invalidSecurityCode
    )
    expect(submit).not.toHaveBeenCalled()
  })
})

describe("PayPalPaymentMethods", () => {
  const methods = [{ id: "pp_system_default" }, { id: WALLET }, { id: CARD }]

  function Harness(props: {
    session?: (id: string) => Promise<unknown>
    onError?: (m: string) => void
    paymentMethods?: { id: string }[]
  }) {
    const [selected, setSelected] = React.useState("")
    return (
      <>
        <button onClick={() => setSelected("pp_system_default")}>other</button>
        <PayPalPaymentMethods
          {...base}
          paymentMethods={props.paymentMethods ?? methods}
          selectedProviderId={selected}
          onError={props.onError}
          onSelect={(id) => {
            setSelected(id)
            return props.session?.(id) ?? Promise.resolve()
          }}
        />
      </>
    )
  }

  it("lists only the PayPal methods, with the titles from Admin", async () => {
    stubConfig({ paypal_title: "PayPal Express", card_title: "Kreditkarte" })
    render(<Harness />)
    expect(await screen.findByLabelText("PayPal Express")).toBeTruthy()
    expect(screen.getByLabelText("Kreditkarte")).toBeTruthy()
    expect(screen.getAllByRole("radio")).toHaveLength(2)
  })

  it("leaves out methods that are off in Admin or not in the region", async () => {
    stubConfig({ card_enabled: false })
    render(<Harness />)
    await screen.findByLabelText("PayPal")
    expect(screen.getAllByRole("radio")).toHaveLength(1)
    cleanup()

    const { container } = render(
      <Harness paymentMethods={[{ id: "pp_system_default" }]} />
    )
    expect(container.querySelector("input")).toBeNull()
  })

  it("shows the payment form only once the session exists", async () => {
    let created!: () => void
    render(<Harness session={() => new Promise<void>((r) => (created = r))} />)
    fireEvent.click(await screen.findByLabelText("PayPal"))
    expect(screen.getByText("Setting up payment…")).toBeTruthy()
    expect(screen.queryByTestId("buttons")).toBeNull()
    await act(async () => created())
    expect(await screen.findByTestId("buttons")).toBeTruthy()
  })

  it("waits for the latest choice when the buyer switches quickly", async () => {
    const done: Record<string, () => void> = {}
    render(
      <Harness session={(id) => new Promise<void>((r) => (done[id] = r))} />
    )
    fireEvent.click(await screen.findByLabelText("PayPal"))
    fireEvent.click(screen.getByLabelText("Credit or Debit Card"))
    await act(async () => done[WALLET]())
    expect(screen.getByText("Setting up payment…")).toBeTruthy()
    await act(async () => done[CARD]())
    expect(await screen.findByText("Card number")).toBeTruthy()
  })

  it("offers a retry when the session cannot be created", async () => {
    const onError = vi.fn()
    const session = vi
      .fn()
      .mockRejectedValueOnce(new Error("no session"))
      .mockResolvedValue(undefined)
    render(<Harness session={session} onError={onError} />)
    fireEvent.click(await screen.findByLabelText("PayPal"))
    const retry = await screen.findByRole("button", { name: "Try again" })
    expect(onError).toHaveBeenCalledWith("no session")
    expect(screen.queryByTestId("buttons")).toBeNull()
    fireEvent.click(retry)
    await waitFor(() => expect(screen.getByTestId("buttons")).toBeTruthy())
  })

  it("does not stay stuck after leaving mid-setup and coming back", async () => {
    let first = true
    render(
      <Harness
        session={() => {
          if (!first) return Promise.resolve()
          first = false
          return new Promise(() => {})
        }}
      />
    )
    fireEvent.click(await screen.findByLabelText("PayPal"))
    fireEvent.click(screen.getByText("other"))
    expect(screen.queryByText("Setting up payment…")).toBeNull()
    fireEvent.click(screen.getByLabelText("PayPal"))
    expect(await screen.findByTestId("buttons")).toBeTruthy()
  })
})
