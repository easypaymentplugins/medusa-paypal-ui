import { DEFAULT_PAYPAL_MESSAGES } from "../messages"

const OVERLAY_ID = "__pp_processing_overlay"

let cleanupNavListener: (() => void) | null = null

/** True while the shared DOM overlay is mounted. */
export function isProcessingOverlayVisible(): boolean {
  if (typeof document === "undefined") return false
  return !!document.getElementById(OVERLAY_ID)
}

export function showProcessingOverlay(text?: {
  title?: string
  /** A line break (`\n`) is kept. */
  detail?: string
}) {
  if (typeof document === "undefined") return
  if (document.getElementById(OVERLAY_ID)) return

  const overlay = document.createElement("div")
  overlay.id = OVERLAY_ID
  // role="status" announces the visible text politely; no aria-label so the
  // text itself (which explains what's happening) is what gets read.
  overlay.setAttribute("role", "status")

  overlay.innerHTML = `
    <style>
      @keyframes _pp_ov_spin { to { transform: rotate(360deg) } }
      @keyframes _pp_ov_progress { 0% { transform: translateX(-100%) } 100% { transform: translateX(350%) } }
      ._pp-ov-spin { animation: _pp_ov_spin .8s linear infinite }
      ._pp-ov-progress { animation: _pp_ov_progress 1.5s ease-in-out infinite }
      @media (prefers-reduced-motion: reduce) {
        ._pp-ov-spin, ._pp-ov-progress { animation: none }
      }
    </style>
    <div style="position:relative;width:56px;height:56px" aria-hidden="true">
      <div style="position:absolute;inset:0;border-radius:50%;border:3px solid #e5e7eb"></div>
      <div class="_pp-ov-spin" style="position:absolute;inset:0;border-radius:50%;border:3px solid transparent;border-top-color:#0070ba"></div>
      <svg viewBox="0 0 24 24" fill="none" stroke="#0070ba" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
        style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:24px;height:24px">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
      </svg>
    </div>
    <div style="text-align:center">
      <div style="font-size:18px;font-weight:600;color:#111827;letter-spacing:-0.01em" data-pp-title></div>
      <div style="font-size:14px;color:#6b7280;margin-top:6px;line-height:1.5;white-space:pre-line" data-pp-detail></div>
    </div>
    <div style="width:200px;height:3px;background:#e5e7eb;border-radius:3px;overflow:hidden;margin-top:4px" aria-hidden="true">
      <div class="_pp-ov-progress" style="width:40%;height:100%;background:linear-gradient(90deg,#0070ba,#003087);border-radius:3px"></div>
    </div>
  `

  // Set as text, never as HTML: the sentences come from the storefront.
  overlay.querySelector("[data-pp-title]")!.textContent =
    text?.title || DEFAULT_PAYPAL_MESSAGES.processingTitle
  overlay.querySelector("[data-pp-detail]")!.textContent =
    text?.detail || DEFAULT_PAYPAL_MESSAGES.processingDetail

  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    zIndex: "99999",
    background: "rgba(255,255,255,0.96)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "20px",
    fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif",
  })

  document.body.appendChild(overlay)

  // Auto-remove on client-side navigation (Next.js App Router uses
  // pushState/replaceState for soft navigations, not full reloads). The URL is
  // polled instead of monkeypatching history.pushState — patching fights with
  // the Next router and any other library that wraps history, and a stale
  // restore on cleanup could undo THEIR patch.
  const startUrl = location.href
  const onNav = () => {
    if (location.href !== startUrl) hideProcessingOverlay()
  }
  window.addEventListener("popstate", onNav)
  const urlWatcher = window.setInterval(onNav, 250)

  // bfcache restore: the overlay intentionally survives the unload of a
  // full-page navigation (that's its purpose), but when the buyer presses
  // Back the browser restores this page from the back/forward cache with the
  // overlay element still in the DOM and the URL equal to startUrl — no nav
  // listener ever fires, leaving checkout permanently covered. `pageshow`
  // with `persisted: true` is exactly that restore.
  const onPageShow = (e: PageTransitionEvent) => {
    if (e.persisted) hideProcessingOverlay()
  }
  window.addEventListener("pageshow", onPageShow)

  cleanupNavListener = () => {
    window.removeEventListener("popstate", onNav)
    window.removeEventListener("pageshow", onPageShow)
    window.clearInterval(urlWatcher)
  }
}

export function hideProcessingOverlay() {
  if (typeof document === "undefined") return
  cleanupNavListener?.()
  cleanupNavListener = null
  document.getElementById(OVERLAY_ID)?.remove()
}
