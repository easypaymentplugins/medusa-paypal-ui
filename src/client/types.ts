export type PayPalConfig = {
  environment: "sandbox" | "live"
  client_id: string
  currency: string
  currency_supported: boolean
  currency_errors: string[]
  supported_currencies: string[]
  client_token?: string
  intent?: "capture" | "authorize"
  paypal_enabled?: boolean
  paypal_title?: string
  card_enabled?: boolean
  card_title?: string
  card_three_ds?: "sli" | "when_required" | "always"
  button_color?: "gold" | "blue" | "silver" | "black" | "white"
  button_shape?: "rect" | "pill"
  button_width?: string
  button_height?: number
  button_label?: "paypal" | "checkout" | "buynow" | "pay" | "installment"
  disable_buttons?: string[]
}

export type PayPalSettingsResponse = {
  /**
   * What `GET /store/paypal/settings` actually returns: the configured
   * payment action and whether advanced card fields are enabled.
   */
  paymentAction?: "capture" | "authorize"
  advancedCardEnabled?: boolean
  /**
   * @deprecated The settings endpoint has never returned a `data` envelope —
   * kept only so existing (already-null-safe) consumer code keeps compiling.
   */
  data?: {
    api_details?: { currency_code?: string }
    paypal_settings?: Record<string, unknown>
    onboarding_config?: Record<string, unknown>
  }
  [key: string]: unknown
}
