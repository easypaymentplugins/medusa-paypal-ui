# PayPal for Medusa Frontend UI

**PayPal checkout UI for Medusa v2 storefronts: PayPal Buttons and hosted card fields for Next.js.**

[![npm version](https://img.shields.io/npm/v/@easypayment/medusa-paypal-ui?color=blue&label=npm)](https://www.npmjs.com/package/@easypayment/medusa-paypal-ui)
[![npm downloads](https://img.shields.io/npm/dm/@easypayment/medusa-paypal-ui?color=blue&label=downloads)](https://www.npmjs.com/package/@easypayment/medusa-paypal-ui)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Medusa v2](https://img.shields.io/badge/Medusa-v2-9b59b6)](https://medusajs.com)
[![Next.js](https://img.shields.io/badge/Next.js-14%2B-black)](https://nextjs.org)

This is the **storefront package**. It needs the backend plugin, [@easypayment/medusa-payment-paypal](https://www.npmjs.com/package/@easypayment/medusa-payment-paypal), installed on your Medusa server.

![PayPal and card payment in a Medusa checkout](https://cdn.jsdelivr.net/npm/@easypayment/medusa-paypal-ui@1.4.0/docs/checkout.png)

## Contents

- [Overview](#-overview)
- [Requirements](#-requirements)
- [Installation](#-installation)
- [Environment variables](#-environment-variables)
- [Add it to your checkout](#-add-it-to-your-checkout)
- [Languages](#-languages)
- [Props](#-props)
- [Order confirmation page](#-order-confirmation-page)
- [Built-in payment protection](#-built-in-payment-protection)
- [Testing](#-testing)
- [Support](#-support)
- [License](#-license)

## 📦 Overview

`@easypayment/medusa-paypal-ui` adds PayPal and card payments to the checkout of your Next.js (App Router) storefront. One component does the work: `PayPalPaymentMethods`.

| Feature                     | Details                                                                       |
| --------------------------- | ----------------------------------------------------------------------------- |
| 🔵 **PayPal Smart Buttons** | Wallet checkout via `pp_paypal_paypal`                                        |
| 💳 **Card fields**          | Hosted, PCI-compliant card inputs via `pp_paypal_card_paypal_card`            |
| 🔧 **Managed in Admin**     | Turn methods on or off, rename them and style the buttons in Medusa Admin     |
| 🌍 **Any language**         | Set PayPal's language and translate every text                                |
| 🛡️ **Safe by default**      | No double charges, reload-safe checkout, clear messages when something is off |

## ✅ Requirements

- **Node.js** 18+
- **Next.js** 14+ with the App Router
- **React** 18 or 19
- **[@easypayment/medusa-payment-paypal](https://www.npmjs.com/package/@easypayment/medusa-payment-paypal)** installed and running on your Medusa server
- A PayPal account connected in **Medusa Admin → Settings → PayPal → PayPal Connection**

## 🚀 Installation

In your **storefront** directory, run:

```bash
npm install @easypayment/medusa-paypal-ui
```

## 🔑 Environment variables

Add the following to your storefront `.env.local`. Use separate values for development and production.

```env
NEXT_PUBLIC_MEDUSA_BACKEND_URL=http://localhost:9000
NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=pk_...
```

> **Where to get the publishable key:** Medusa Admin → **Settings → Publishable API Keys**

## 🔗 Add it to your checkout

Four small edits in **one file** of the Medusa Next.js starter:

```
src/modules/checkout/components/payment/index.tsx
```

They work on the current starter (`dtc-starter`) and on the older `nextjs-starter-medusa`.

**1. Add the imports.** `placeOrder` joins the import you already have:

```tsx
import { initiatePaymentSession, placeOrder } from "@lib/data/cart"
import {
  PayPalPaymentMethods,
  isPayPalProviderId,
} from "@easypayment/medusa-paypal-ui"
```

**2. Leave PayPal out of the starter's own list**, because the component below shows it:

```tsx
// Before
{availablePaymentMethods.map((paymentMethod) => (

// After
{availablePaymentMethods
  .filter((m) => !isPayPalProviderId(m.id))
  .map((paymentMethod) => (
```

**3. Add the component** right after the closing `</RadioGroup>` tag:

```tsx
<PayPalPaymentMethods
  cartId={cart.id}
  currencyCode={cart.currency_code}
  paymentMethods={availablePaymentMethods}
  selectedProviderId={selectedPaymentMethod}
  baseUrl={process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL!}
  publishableApiKey={process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY}
  onSelect={async (providerId) => {
    setPaymentMethod(providerId)
    await initiatePaymentSession(cart, { provider_id: providerId })
  }}
  onSuccess={async () => {
    await placeOrder(cart.id)
  }}
/>
```

**4. Turn off "Continue to review" while PayPal is selected.** PayPal has its own pay button. On the `<Button>` with `data-testid="submit-payment-button"`, extend `disabled`:

```tsx
disabled={
  // ...the conditions that are already there
  (!selectedPaymentMethod && !paidByGiftcard) ||
  isPayPalProviderId(selectedPaymentMethod)
}
```

That's it. The component shows the methods you enabled in Medusa Admin with the titles you gave them, creates the payment session, and handles loading and errors.

> **Already using `MedusaNextPayPalAdapter` or `PayPalPaymentSection`?** Your code keeps working, nothing has to change. Use those components directly when you want to render the payment options yourself.

## 🌍 Languages

`locale` sets the language of PayPal's own buttons and pages. `messages` translates the texts of this package. Both are props of `PayPalPaymentMethods`, `PayPalPaymentSection` and `MedusaNextPayPalAdapter`.

```tsx
<PayPalPaymentMethods
  // ...
  locale="de-DE"
  messages={{
    cardNumber: "Kartennummer",
    expirationDate: "Ablaufdatum",
    expirationPlaceholder: "MM / JJ",
    securityCode: "Prüfnummer",
    payByCard: "Mit Karte zahlen",
    processingTitle: "Zahlung wird verarbeitet",
    genericError: "Die Zahlung hat nicht funktioniert. Bitte erneut versuchen.",
  }}
/>
```

- `locale` needs a language and a country, as `de-DE` or `de_DE`. Without it, or when PayPal does not support it, PayPal picks the language itself.
- Every message is optional; a missing one stays English. All keys, with their English texts, are in the exported `DEFAULT_PAYPAL_MESSAGES`, and `PayPalMessages` is the type.
- `genericError` replaces error texts that come from PayPal or your backend in English. `onError` still receives the original.

## 🧩 Props

`PayPalPaymentMethods` takes everything `MedusaNextPayPalAdapter` does except `providerIds`, plus:

| Prop             | Required | What it does                                                                                                                                      |
| ---------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `paymentMethods` | Yes      | The payment providers of the cart's region, as your payment step receives them                                                                    |
| `onSelect`       | Yes      | Called with the provider ID when the buyer picks PayPal or card. Create the payment session here; the form appears once the returned promise ends |

`MedusaNextPayPalAdapter` renders the PayPal buttons or the card fields for the selected provider.

| Prop                 | Required | What it does                                                                                                                            |
| -------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `cartId`             | Yes      | The Medusa cart being paid for                                                                                                          |
| `selectedProviderId` | Yes      | The payment provider selected in your payment step. Nothing is rendered unless it is a PayPal provider                                  |
| `baseUrl`            | Yes      | Your Medusa backend URL                                                                                                                 |
| `publishableApiKey`  | No       | Your storefront publishable key, sent with every request                                                                                |
| `currencyCode`       | No       | The cart's currency, for example `eur`. Recommended: it refreshes the PayPal config when the buyer switches region or currency          |
| `credentials`        | No       | Fetch credentials mode for API calls. Defaults to `"include"`                                                                           |
| `providerIds`        | No       | Override the provider IDs: `{ paypal?, paypalCard? }`                                                                                   |
| `locale`             | No       | Language of PayPal's buttons and card fields, for example `de-DE`                                                                       |
| `messages`           | No       | Translations of the texts shown to the buyer                                                                                            |
| `onSuccess`          | No       | Called with the cart ID once the payment is complete. Place the order here                                                              |
| `onError`            | No       | Called when a payment fails, with the buyer-friendly message the section is already showing. Use it for logging; do not render it again |
| `onPaid`             | No       | Called with PayPal's result as soon as the payment is captured or authorized                                                            |

## 🧾 Order confirmation page

The `@easypayment/medusa-paypal-ui/order` entry point has server-safe helpers, free of React and client-only code, so you can import them in Next.js **server components** such as the order confirmation page.

```tsx
import {
  getPaymentLabel,
  fetchPayPalConfig,
} from "@easypayment/medusa-paypal-ui/order"

// In the async server component that renders the payment method:
const titles = await fetchPayPalConfig({
  baseUrl: process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL!,
  publishableApiKey: process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY,
})

<Text>
  {getPaymentLabel(
    payment.provider_id,
    paymentInfoMap[payment.provider_id]?.title,
    titles
  )}
</Text>
```

`getPaymentLabel` shows the title configured in Medusa Admin for the PayPal providers and never throws on an unknown provider. `fetchPayPalConfig` returns `{}` on any error, so the built-in default labels are used.

## 🔒 Built-in payment protection

You don't need to do anything for these. They are automatic:

- **No double charges.** Once a customer has paid, the checkout only ever offers a _"Retry — finish placing my order"_ button, even if the page is reloaded or the browser crashes mid-checkout.
- **Always the right amount.** If the customer changes their cart during checkout, a fresh PayPal order is created at the new total.
- **Clear messages.** Customers see friendly, actionable messages instead of technical errors, and a payment method you have disabled in Medusa Admin shows a polite "currently unavailable" note.

<details>
<summary><b>For developers</b></summary>

<br>

- `usePayPalPaymentMethods` returns an `error` field. It is non-null when the config fetch failed and the enabled flags are optimistic defaults. A `403` from the backend (plugin disabled) is detected by status code and turns both methods off.
- `usePayPalConfig` returns `{ config, loading, error, retry }`. Call `retry()` to refetch after a failure. The adapter's error card has a built-in "Try again" button.
- Pass `currencyCode` (the cart's currency) to the components and hooks. It is part of the config cache key, so a region or currency switch refetches instead of serving a stale config. `invalidatePayPalConfigCache(cartId?)` is exported for manual invalidation.
- Both hooks share one config cache **and one in-flight request**. A page that mounts both issues a single `/store/paypal/config` call.
- `HttpError` is exported. Every non-2xx API failure carries a `status` you can branch on.
- All API calls time out after 30s by default (`timeoutMs` option on `createHttpClient` and `markPaymentComplete`), retry transient failures on idempotent endpoints, and accept an `AbortSignal`.
- Captured-state helpers are exported for custom flows: `markCartCaptured`, `wasCartCaptured` and `clearCartCaptured`. They manage the per-cart `sessionStorage` flag behind the reload-safe retry.
- If your backend responds with `Access-Control-Allow-Origin: *`, pass `credentials: "omit"`, either to `createPayPalStoreApi({ ... })` or as a `credentials` prop on `PayPalPaymentSection`, `MedusaNextPayPalAdapter` or the components. The default stays `"include"`.
- Accessibility: spinners and overlays are `role="status"`, errors are `role="alert"`, decorative icons are `aria-hidden`, and animations respect `prefers-reduced-motion`.

</details>

## 🧪 Testing

Switch between Sandbox and Live in **Medusa Admin → Settings → PayPal → PayPal Connection → Environment**.

**Sandbox buyer account:** log in at [developer.paypal.com](https://developer.paypal.com) and open **Testing → Sandbox Accounts** to find your auto-generated buyer credentials. Sandbox payments do not charge real money.

**Test card for Advanced Card Fields:**

| Field       | Value                 |
| ----------- | --------------------- |
| Card number | `4111 1111 1111 1111` |
| Expiry      | Any future date       |
| CVV         | Any 3 digits          |

## 💬 Support

- 🐛 **Found a bug, or have a question or feature request?** [Open an issue](https://github.com/easypaymentplugins/medusa-paypal-ui/issues)
- 🔌 **Backend plugin:** [@easypayment/medusa-payment-paypal](https://www.npmjs.com/package/@easypayment/medusa-payment-paypal)

## 📄 License

[MIT](LICENSE) © Easy Payment
