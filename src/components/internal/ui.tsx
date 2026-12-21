"use client"

import React from "react"
import { usePayPalMessages } from "../../messages"

/**
 * Shared presentational pieces for the payment components. One definition of
 * the keyframes/animation CSS (previously copied into four files) and the
 * overlay/spinner/error markup used by both PayPalSmartButtons and
 * PayPalAdvancedCard.
 *
 * Animations are applied through class names so a single
 * `prefers-reduced-motion` rule can disable them for buyers who ask for less
 * motion, without a global selector leaking into the host page.
 */
export const ANIMATION_CSS = `
@keyframes _pp_spin { to { transform: rotate(360deg) } }
@keyframes _pp_progress { 0% { transform: translateX(-100%) } 100% { transform: translateX(350%) } }
._pp-spin { animation: _pp_spin .8s linear infinite }
._pp-spin-sm { animation: _pp_spin .7s linear infinite }
._pp-progress { animation: _pp_progress 1.5s ease-in-out infinite }
._pp-btn {
  width: 100%;
  height: 48px;
  padding: 0 20px;
  border: none;
  border-radius: var(--pp-radius, 8px);
  background: var(--pp-accent, #2563eb);
  color: var(--pp-accent-text, #ffffff);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.01em;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
  transition: background-color .15s ease, box-shadow .15s ease, transform .05s ease;
}
._pp-btn:hover:not(:disabled) {
  background: var(--pp-accent-hover, #1d4ed8);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14);
}
._pp-btn:active:not(:disabled) { transform: translateY(1px) }
._pp-btn:focus-visible {
  outline: 2px solid var(--pp-accent, #2563eb);
  outline-offset: 2px;
}
._pp-btn:disabled {
  background: #e5e7eb;
  color: #9ca3af;
  cursor: not-allowed;
  box-shadow: none;
}
@media (prefers-reduced-motion: reduce) {
  ._pp-spin, ._pp-spin-sm, ._pp-progress { animation: none }
  ._pp-btn { transition: none }
}
`

export function AnimationStyles() {
  return <style>{ANIMATION_CSS}</style>
}

export function ShieldIcon({
  color,
  size = 24,
  style,
}: {
  color: string
  size?: number
  style?: React.CSSProperties
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ width: size, height: size, ...style }}
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  )
}

/**
 * Full-screen "Processing your payment" overlay. role="status" makes screen
 * readers announce the visible text — deliberately no aria-label, which would
 * override that text.
 */
export function ProcessingOverlayView({ accent }: { accent: string }) {
  const messages = usePayPalMessages()
  return (
    <div
      role="status"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(255,255,255,0.96)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 20,
      }}
    >
      <div style={{ position: "relative", width: 56, height: 56 }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            border: "3px solid #e5e7eb",
          }}
        />
        <div
          className="_pp-spin"
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            border: "3px solid transparent",
            borderTopColor: accent,
          }}
        />
        <ShieldIcon
          color={accent}
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
          }}
        />
      </div>
      <div style={{ textAlign: "center" }}>
        <div
          style={{
            fontSize: 18,
            fontWeight: 600,
            color: "#111827",
            letterSpacing: "-0.01em",
          }}
        >
          {messages.processingTitle}
        </div>
        <div
          style={{
            fontSize: 14,
            color: "#6b7280",
            marginTop: 6,
            lineHeight: 1.5,
            whiteSpace: "pre-line",
          }}
        >
          {messages.processingDetail}
        </div>
      </div>
      <div
        style={{
          width: 200,
          height: 3,
          background: "#e5e7eb",
          borderRadius: 3,
          overflow: "hidden",
          marginTop: 4,
        }}
        aria-hidden="true"
      >
        <div
          className="_pp-progress"
          style={{
            width: "40%",
            height: "100%",
            background: `linear-gradient(90deg, ${accent}, #003087)`,
            borderRadius: 3,
          }}
        />
      </div>
    </div>
  )
}

/** Small inline loading card ("Loading PayPal…", "Loading card fields…"). */
export function LoadingCard({ label }: { label: string }) {
  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        padding: "18px 16px",
        background: "#f9fafb",
        border: "1px solid #e5e7eb",
        borderRadius: 8,
        minHeight: 55,
      }}
    >
      <div
        className="_pp-spin-sm"
        aria-hidden="true"
        style={{
          width: 22,
          height: 22,
          borderRadius: "50%",
          border: "2.5px solid #e5e7eb",
          borderTopColor: "#0070ba",
          flexShrink: 0,
        }}
      />
      <div style={{ fontSize: 13, fontWeight: 500, color: "#6b7280" }}>
        {label}
      </div>
    </div>
  )
}

/** Circled "i", used on informational notices. */
export function InfoIcon({
  color,
  size = 16,
}: {
  color: string
  size?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      style={{ flexShrink: 0, marginTop: 2 }}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4M12 8h.01" />
    </svg>
  )
}

/** Warning triangle, used on error banners. */
export function WarningIcon({
  color,
  size = 16,
}: {
  color: string
  size?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0, marginTop: 2 }}
    >
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  )
}

/** Padlock, used on the "sent securely" line. */
export function LockIcon({
  color,
  size = 14,
}: {
  color: string
  size?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  )
}

/** Blue informational notice shown while the store is in PayPal sandbox mode. */
export function SandboxNotice({
  children,
  style,
}: {
  children: React.ReactNode
  style?: React.CSSProperties
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 8,
        padding: "10px 14px",
        background: "#eff6ff",
        border: "1px solid #bfdbfe",
        borderRadius: 8,
        fontSize: 13,
        color: "#1e40af",
        lineHeight: 1.5,
        ...style,
      }}
    >
      <InfoIcon color="#1e40af" />
      <span>{children}</span>
    </div>
  )
}

/** Red role="alert" banner with a decorative warning icon. */
export function ErrorBanner({
  children,
  style,
}: {
  children: React.ReactNode
  style?: React.CSSProperties
}) {
  return (
    <div
      role="alert"
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 8,
        padding: "10px 14px",
        background: "#fef2f2",
        border: "1px solid #fecaca",
        borderRadius: 8,
        fontSize: 13,
        color: "#b91c1c",
        lineHeight: 1.5,
        ...style,
      }}
    >
      <WarningIcon color="#b91c1c" />
      <span>{children}</span>
    </div>
  )
}
