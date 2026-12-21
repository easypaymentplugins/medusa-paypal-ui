import React, { StrictMode } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { act, cleanup, render } from "@testing-library/react"
import { usePayPalScriptReducer } from "@paypal/react-paypal-js"
import { PayPalProvider } from "../src/index"
import type { PayPalConfig } from "../src/client/types"

// PayPal's real React library, so these tests see the script tags it adds.
// jsdom never loads them; the tests fire the events themselves.
const config = (clientId: string) =>
  ({
    client_id: clientId,
    currency: "EUR",
    client_token: "token",
  }) as PayPalConfig

const scripts = () =>
  Array.from(document.querySelectorAll("script[data-react-paypal-script-id]"))

const settle = (ms = 150) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))

function Status() {
  const [{ isResolved, isRejected }] = usePayPalScriptReducer()
  return <p>{isResolved ? "ready" : isRejected ? "failed" : "loading"}</p>
}

afterEach(() => {
  cleanup()
  scripts().forEach((s) => s.remove())
  delete (window as { paypal?: unknown }).paypal
})

describe("loading PayPal's script", () => {
  it("adds it once under strict mode, and becomes ready", async () => {
    const view = render(
      <StrictMode>
        <PayPalProvider config={config("a")}>
          <Status />
        </PayPalProvider>
      </StrictMode>
    )
    await settle()
    expect(scripts()).toHaveLength(1)
    expect(view.getByText("loading")).toBeTruthy()

    Object.assign(window, { paypal: {} })
    act(() => void scripts()[0].dispatchEvent(new Event("load")))
    await settle()
    expect(view.getByText("ready")).toBeTruthy()
    expect(scripts()).toHaveLength(1)
  })

  it.each(["load", "error"])(
    "waits for the %s of a script a previous form left behind",
    async (event) => {
      const first = render(
        <PayPalProvider config={config("a")}>
          <Status />
        </PayPalProvider>
      )
      await settle()
      first.unmount()

      render(
        <PayPalProvider config={config("b")}>
          <Status />
        </PayPalProvider>
      )
      await settle()
      expect(scripts()).toHaveLength(1)

      act(() => void scripts()[0].dispatchEvent(new Event(event)))
      await settle()
      expect(scripts()).toHaveLength(2)
    }
  )

  it("does not start after it was unmounted while waiting", async () => {
    const provider = (id: string) => (
      <PayPalProvider config={config(id)}>
        <Status />
      </PayPalProvider>
    )
    const first = render(provider("a"))
    await settle()
    first.unmount()
    const second = render(provider("b"))
    await settle()
    second.unmount()

    act(() => void scripts()[0].dispatchEvent(new Event("load")))
    await settle()
    expect(scripts()).toHaveLength(1)
  })
})
