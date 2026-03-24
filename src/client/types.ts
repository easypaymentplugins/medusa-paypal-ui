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
  button_shape?: "rect" | "pill" | "sharp"
  button_width?: string
  button_height?: number
  button_label?: "paypal" | "checkout" | "buynow" | "pay" | "installment"
  disable_buttons?: string[]
}

export type PayPalSettingsResponse = {
  data?: {
    api_details?: { currency_code?: string }
    paypal_settings?: Record<string, unknown>
    onboarding_config?: Record<string, unknown>
  }
  [key: string]: unknown
}