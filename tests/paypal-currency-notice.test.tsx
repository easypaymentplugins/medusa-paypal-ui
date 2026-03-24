import React from "react"
import { render, screen } from "@testing-library/react"
import { PayPalCurrencyNotice } from "../src/components/PayPalCurrencyNotice"

test("shows nothing when currency is supported", () => {
  const { container } = render(
    <PayPalCurrencyNotice
      config={{
        environment: "sandbox",
        client_id: "x",
        currency: "USD",
        currency_supported: true,
        currency_errors: [],
        supported_currencies: ["USD"],
      }}
    />
  )
  expect(container.textContent).toBe("")
})

test("shows errors when currency is not supported", () => {
  render(
    <PayPalCurrencyNotice
      config={{
        environment: "sandbox",
        client_id: "x",
        currency: "EUR",
        currency_supported: false,
        currency_errors: ["PayPal is configured for USD, but cart uses EUR."],
        supported_currencies: ["USD", "EUR"],
      }}
    />
  )
  expect(screen.getByText(/PayPal currency issue/i)).toBeInTheDocument()
  expect(screen.getByText(/cart uses EUR/i)).toBeInTheDocument()
})
