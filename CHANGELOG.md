# Changelog

All notable changes to `@easypayment/medusa-paypal-ui` are documented here.

## 1.4.0 — 2026-12-21

Existing integrations keep working without changes.

### Added

- **`PayPalPaymentMethods`:** the PayPal and card options of a payment step in
  one component: titles and on/off state from Medusa Admin, payment session,
  loading and error states, and the payment form. Setup in the Medusa starter
  goes from 9 steps to 4 small edits, and works on the current starter, where
  the old copy-and-paste file no longer did.
- **`locale`:** sets the language of the PayPal buttons and card fields
  ([#1](https://github.com/easypaymentplugins/medusa-paypal-ui/issues/1)).
  `de-DE` and `de_DE` both work. When PayPal does not support the locale, its
  script is loaded again without it, so the buyer can still pay.
- **`messages`:** translates every text shown to the buyer
  ([#2](https://github.com/easypaymentplugins/medusa-paypal-ui/issues/2)).
  Thanks to dqili for both requests.

### Fixed

- The card form could appear with empty boxes instead of input fields. PayPal's
  script was loaded twice when the form was mounted twice in quick succession,
  which happens in development with React strict mode and when a buyer switches
  payment methods while the script is loading. The later script removed the
  fields of the earlier one.
- Pressing Enter or the pay button right after typing the last digit could do
  nothing. The form was checked before that digit had arrived.
- When PayPal's card fields do not respond, the buyer now sees a message.
  Before, the pay button did nothing.

## 1.3.18 — 2026-12-11

Version aligned with `@easypayment/medusa-payment-paypal` 1.3.18. No code
changes in this package. The card checkout was checked end to end with the
1.3.18 backend before release.

## 1.3.17 — 2026-12-03

Version aligned with `@easypayment/medusa-payment-paypal` 1.3.17, which fixes
startup on Medusa 2.23 and webhook status tracking. No code changes in this
package.

## 1.3.16 — 2026-12-03

Version aligned with `@easypayment/medusa-payment-paypal` 1.3.16, a security
release that every backend install should take. No code changes in this
package.

## 1.3.15 — 2026-11-30

Version aligned with `@easypayment/medusa-payment-paypal` 1.3.15, which lets
PayPal accept carts in any supported currency and fixes webhook delivery. No
code changes in this package.

## 1.3.14 — 2026-11-30

Version aligned with `@easypayment/medusa-payment-paypal` 1.3.14. No code
changes.

## 1.3.13 — 2026-11-26

Version aligned with `@easypayment/medusa-payment-paypal` 1.3.13. No code
changes.

## 1.3.12 — 2026-11-26

Code formatting only. No functional changes.

## 1.3.11 — 2026-11-23

Code formatting only. No functional changes.

## 1.3.10 — 2026-11-18

Found by running a storefront checkout end to end (PayPal wallet and card,
desktop and phone width).

### Fixed

- **The PayPal button no longer overflows narrow checkouts.** The admin
  "button width" setting was applied as a fixed width (300, 400 or 500 px), so
  a "medium" button was 400 px wide even in a 320 px column or on a phone. It
  is now a maximum: the button fills its container up to that width.
- **Card errors are written for buyers.** An incomplete card showed PayPal's
  raw code (`INVALID_EXPIRY`). The form is now checked before it is submitted
  and says what to fix ("Enter a valid expiration date."), without the
  full-screen processing overlay flashing first. The message clears as soon as
  the buyer edits a field. Codes from a rejected submit are translated the
  same way, and an unknown code falls back to "Please check your card details
  and try again."
- **Card inputs line up with their labels and the pay button.** PayPal's
  hosted fields carry 6 px of padding inside their frames, which left the
  inputs inset on both sides.

### Changed

- **The card form shows its shape while PayPal's fields load**: each field has
  a placeholder box in its final position, so the form no longer shows blank
  gaps or jumps when the fields appear.
- **Pressing Enter in a card field submits the payment**, the same as the pay
  button.
- **Field validation messages are not sent to `onError`.** They are shown in
  the form and nothing has failed yet. `onError` still receives payment
  failures. The component displays every message itself, so render the
  `onError` text only if you are not showing it a second time (the README
  sample no longer does).
- **Icons are SVG instead of emoji**, so notices look the same on every
  platform. The card form's security line now reads "Your card details are
  encrypted and sent securely to PayPal."
- **The pay and retry buttons** share one style with hover, pressed and
  keyboard-focus states, and use the page's font. Their colour and corner
  radius can be themed with the CSS variables `--pp-accent`,
  `--pp-accent-hover`, `--pp-accent-text` and `--pp-radius`.

## 1.3.9 — 2026-11-17

### Changed

- No code changes. Version aligned with
  `@easypayment/medusa-payment-paypal` 1.3.9, which applies PayPal's partner
  review changes on the backend: the Create Order request (the `LOGIN` landing
  page, and the checkout shipping address sent with `SET_PROVIDED_ADDRESS`)
  and seller account warnings in the admin. The storefront needs no update.

## 1.3.8 — 2026-11-17

### Changed

- **README reorganized.** The 400-line complete `index.tsx` sample is now
  collapsed, so the page is easier to scan. Added an adapter props table, an
  "Order confirmation page" section for the server-safe
  `@easypayment/medusa-paypal-ui/order` helpers (`getPaymentLabel`,
  `fetchPayPalConfig`), a React requirement, and a Support section.
- No runtime changes.

### Fixed

- **README named the wrong backend package.** It said
  `@easypayment/medusa-paypal`; the backend plugin is
  `@easypayment/medusa-payment-paypal`.
- **README, Step 7:** the JSX sample was mangled into object-literal blocks by
  the formatter and could not be pasted as written. It is now a valid fragment.
- **README:** the publishable key is under **Settings → Publishable API Keys**
  in Medusa Admin, not "API Key Management"; Step 8 says the Continue button
  is disabled, matching the code; emoji that render as plain glyphs or break
  heading anchors were replaced.
- **package.json:** `repository.url` is now in the normalized `git+https://`
  form, so `npm publish` no longer auto-corrects it with a warning.

## 1.3.7 — 2026-11-16

### Changed

- No code changes. Version aligned with
  `@easypayment/medusa-payment-paypal` 1.3.7, which sends the BN code on every
  request to PayPal. The storefront SDK already loads with
  `data-partner-attribution-id` set to `MBJ_Medusa_SI`.

## 1.3.6 — 2026-11-16

### Changed

- No code changes. Version aligned with
  `@easypayment/medusa-payment-paypal` 1.3.6, which fixes "Connect to PayPal"
  redirecting the admin to PayPal instead of opening the onboarding popup.

## 1.3.5 — 2026-11-16

### Changed

- No code changes. Version aligned with
  `@easypayment/medusa-payment-paypal` 1.3.5, which refreshes a stale stored
  partner service URL and BN code on upgraded installs.

## 1.3.4 — 2026-11-13

### Changed

- **Redesigned the unsupported-currency notice.** It now matches the bordered
  card design of the other payment surfaces — an amber warning card with a
  warning icon, a clear heading, and the currency details as a tidy list —
  instead of the earlier bare gray box. Same props and `role="alert"`.

## 1.3.3 — 2026-11-05

### Changed

- No code changes. Version aligned with
  `@easypayment/medusa-payment-paypal` 1.3.3.
- The README integration guide now passes the recommended `currencyCode` prop,
  so a region or currency switch doesn't serve a stale PayPal config.

## 1.3.2 — 2026-10-07

### Changed

- No code changes. Version aligned with
  `@easypayment/medusa-payment-paypal` 1.3.2 (which replaces PayPal's
  deprecated `application_context` with `experience_context`).

## 1.3.1 — 2026-10-06

_(Published as 1.3.1: the 1.3.0 version number was burned by an interrupted npm publish and can't be reused.)_

### Fixed

- **"PayPal is disabled" (403) detection works again.** It matched the text
  "403"/"Forbidden" in error messages, but the HTTP client prefers the
  backend's JSON message, which rarely contains either — so a disabled plugin
  fell back to showing both payment methods as enabled. Detection is now by
  status code (`HttpError.status === 403`), and `HttpError` is exported so
  storefronts can branch on statuses too.
- **A currency/region switch no longer serves a stale config for up to 5
  minutes.** The config cache key now includes the publishable API key and an
  optional `currencyCode` (new prop on `PayPalPaymentSection`,
  `MedusaNextPayPalAdapter`, and both hooks — pass the cart's currency);
  `invalidatePayPalConfigCache(cartId?)` is exported for manual invalidation.
- **Double-click on the PayPal button can no longer create two orders.** The
  guard read async React state, so two clicks in the same tick both passed;
  it now uses a synchronous ref (as the card form already did).
- Malformed 2xx responses (non-JSON content type, JSON parse failure) are no
  longer treated as transient and retried — a server answering 200 with HTML
  answers the same on a retry.
- The full-screen processing overlay no longer monkeypatches
  `history.pushState`/`replaceState` to detect soft navigations (fragile next
  to the Next.js router); it watches the URL instead. The in-component and
  shared DOM overlays also no longer stack on top of each other.
- The server-safe `fetchPayPalConfig` (order entrypoint) now composes a
  caller-supplied `AbortSignal` with its 30s timeout instead of letting the
  signal replace the timeout entirely.

### Added

- `credentials` prop on `PayPalPaymentSection`, `MedusaNextPayPalAdapter`,
  `PayPalSmartButtons`, and `PayPalAdvancedCard`, forwarded to every API call
  (previously only `createPayPalStoreApi` accepted it, so the README's
  wildcard-CORS advice didn't reach the components).
- `usePayPalConfig` returns a `retry()` function, and the adapter's
  config-error card shows a "Try again" button instead of requiring a reload.
- Both hooks share one config cache and deduplicate in-flight requests — a
  checkout page that mounts both issues a single `/store/paypal/config` call.
- `createOrder` / `captureOrder` / `getSettings` accept an `AbortSignal`;
  `markPaymentComplete` accepts an options object (`{ publishableApiKey,
credentials, timeoutMs, signal }` — the legacy string argument still works);
  `createHttpClient` accepts `timeoutMs`.
- Accessibility: decorative icons are `aria-hidden`, overlays/spinners
  announce their visible text (no overriding `aria-label`), `aria-busy`
  reflects busy (not disabled) state, and animations respect
  `prefers-reduced-motion`.

### Changed

- **PayPal partner attribution (BN) code changed to `MBJ_Medusa_SI`** — the
  Medusa-platform code PayPal assigned (2026-10-06), passed to the PayPal JS
  SDK as `data-partner-attribution-id` (previously `MBJTechnolabs_SI_SPB`),
  matching the backend's REST attribution.
- `onPaid` / `onSuccess` callback types are now `void | Promise<void>` (they
  were always awaited).
- `PAYPAL_PROVIDER_IDS` and the `PayPalProviderId` type are actually exported
  from both entrypoints now (1.2.8 exported them from an internal module that
  consumers couldn't reach).
- The spinner/overlay/error markup that was copied across four components
  lives in one shared internal module.

### Dev

- ESLint (typescript-eslint + react-hooks + jsx-a11y) added and clean; lint,
  format, and a React 18 test job run in CI; `tsc` now typechecks the tests.
- 40 new tests (73 total): shared config cache (TTL, dedupe, invalidation,
  eviction), hooks under React Testing Library (403 handling, retry, shared
  in-flight fetch, currency-change refetch), client timeout/abort/credentials
  behavior, and the server-safe order helpers.
- `react`/`react-dom` are proper devDependencies; full MIT license text;
  npm keywords, `engines`, `homepage`/`bugs` metadata added.

## 1.2.8 — 2026-09-28

### Changed

- `isPayPalProviderId` is now a type guard and the `PayPalProviderId` type is
  exported from an internal constants module (aligned with
  `@easypayment/medusa-payment-paypal` 1.2.8). Superseded by 1.3.0, which
  exports them from the public entrypoints.

## 1.2.7 — 2026-09-23

### Changed

- Code formatting only, no behavior changes. Version aligned with
  `@easypayment/medusa-payment-paypal` 1.2.7 — both packages now share the
  same version number. (1.2.4–1.2.6 were skipped to match.)

## 1.2.3 — 2026-09-21

### Changed

- Code formatting only: applied the repo's Prettier style (no semicolons,
  double quotes, 80-column width) across `src/` and added `.prettierrc` so the
  package shares the plugin's formatting config. No behavior changes.

## 1.2.0 — 2026-09-02

### Fixed

- **A reload between capture and finalization no longer strands the buyer.**
  The "money was captured" state is now persisted per cart in
  `sessionStorage`; after a reload/crash the components restore the
  finalize-only "Retry — finish placing my order" path instead of showing
  payment buttons that would confusingly fail (or invite a second payment)
  against an already-captured PayPal order.
- **Cart edits can no longer be answered with a stale-amount PayPal order.**
  `createOrder` now sends a fresh `Idempotency-Key` per attempt, so the
  backend's `PayPal-Request-Id` is unique per click and PayPal cannot replay a
  cached order created for a previous cart total. (Capture requests
  intentionally send no key — the server's per-order key is the correct
  idempotency scope there.)

### Added

- `credentials` option on the HTTP client (`HttpOptions.credentials`). Defaults
  to the historical `"include"`; set `"omit"`/`"same-origin"` for backends
  answering with `Access-Control-Allow-Origin: *`, which browsers reject for
  credentialed requests.
- Exported `markCartCaptured` / `wasCartCaptured` / `clearCartCaptured` for
  storefronts with custom payment flows.
- `usePayPalPaymentMethods` now returns an `error` field (non-null when the
  config fetch failed and the enabled/title values are optimistic defaults),
  so storefronts can stop advertising methods that will fail once selected.

### Changed

- A payment method the merchant disabled in admin now renders a neutral
  "currently unavailable" notice instead of blank space under the selected
  option.
- `PayPalPaymentSection` is now a thin wrapper over `MedusaNextPayPalAdapter`
  (previously two ~90%-identical render paths). Public APIs, exports, and
  rendered UI are unchanged; provider-id constants moved to a single module
  and are re-exported from their historical locations.

## 1.1.0

### Fixed (re-audit)

- **Card submit rejections no longer strand the buyer under the processing
  overlay.** `cardFieldsForm.submit()` returns a promise whose rejection is not
  routed to the provider's `onError`; it is now caught, the overlay/state reset,
  and the validation message shown.
- **A payment can no longer be taken twice after a finalization failure.** Once
  a capture succeeds, any later failure (order completion, consumer callback)
  now shows a dedicated "Retry — finish placing my order" action that retries
  only the finalization; the PayPal button/card form no longer re-appears to
  invite a second, distinct charge for the same cart.
- **Back-button (bfcache) restores no longer leave a stuck overlay.** The DOM
  processing overlay and both components' React overlays reset on `pageshow`
  with `persisted: true`.
- **Requests can no longer hang forever.** The 30s HTTP timeout now also applies
  when a caller passes an `AbortSignal` (hook config fetches), and it covers
  reading the response body, not just the headers.
- **Buyers now see the backend's error message.** Error bodies are parsed as
  JSON and the backend's buyer-facing `message` (unsupported currency,
  rate-limit, "payment processed but order not finalized", "PayPal is currently
  disabled") is shown instead of a raw JSON blob or a misleading CORS hint.
- **Ineligible PayPal buttons no longer spin forever.** If the SDK resolves but
  never initializes the buttons (ineligible country/currency/funding), a clear
  "PayPal is not available" message replaces the infinite "Loading PayPal…"
  spinner after 10s.
- **Missing `orderID` guard added to the card `onApprove`** (matching the
  buttons flow) so an empty id fails fast with a clear message.
- **Next.js 15 `notFound()` is no longer treated as a payment failure**
  (`NEXT_HTTP_ERROR_FALLBACK` digests are now recognized as router errors).
- **CJS TypeScript consumers get correct types.** The exports map now serves
  `dist/*.d.cts` under the `require` condition (fixes TS1479 under
  `node16`/`nodenext` resolution).
- **`PayPalSettingsResponse` now matches the actual endpoint response**
  (`paymentAction`, `advancedCardEnabled`); the old `data` envelope shape is
  kept as deprecated so existing code compiles.

### Added

- **Transient-failure retry** in the HTTP client (opt-in `retries`, jittered
  backoff on network errors / timeouts / 429 / 5xx). Wired into the idempotent
  `markPaymentComplete` and `captureOrder` calls so a network blip right after
  capture — the classic "captured but cart not completed" gap — is retried
  instead of stranding a paid-but-unfinalized order.
- Tests for the retry logic and the capture/complete retry paths.

### Changed

- Test environment switched from `node` to `jsdom` so component/hook tests can
  run against a DOM (the client tests continue to pass under it).

## 1.0.56

### Added

- Unit test suite (vitest) for the framework-agnostic client logic: the HTTP
  client (base-url/path normalization, publishable-key header, 401/403 handling,
  HTML-tag stripping, empty-body and non-JSON guards, timeout surfacing) and the
  Next.js router-error detection helper.
