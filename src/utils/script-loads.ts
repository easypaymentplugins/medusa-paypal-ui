/**
 * Keeps two PayPal scripts from loading at the same time.
 *
 * Every run of PayPal's script destroys the buttons and card fields an earlier
 * run has rendered. When two loads overlap — the buyer switches between PayPal
 * and card while the first is still loading — the older one can finish last
 * and leave an empty card form, without any error. So a new load waits here
 * until the ones before it are done.
 */
const SCRIPT_SELECTOR = "script[data-react-paypal-script-id]"

let finished: WeakSet<EventTarget> | null = null

function trackScripts(): WeakSet<EventTarget> {
  if (finished) return finished
  const done = new WeakSet<EventTarget>()
  finished = done
  // Scripts that were here before tracking began: nothing tells whether they
  // are still loading, and waiting for one that is done would never end.
  document.querySelectorAll(SCRIPT_SELECTOR).forEach((s) => done.add(s))
  // load and error do not bubble, but they do pass the document on capture.
  const markDone = (e: Event) => {
    if (e.target) done.add(e.target)
  }
  document.addEventListener("load", markDone, true)
  document.addEventListener("error", markDone, true)
  return done
}

/** Calls back once no PayPal script is loading. Returns a cancel function. */
export function whenPayPalScriptsSettled(callback: () => void): () => void {
  const done = trackScripts()
  const isLoading = () =>
    Array.from(document.querySelectorAll(SCRIPT_SELECTOR)).some(
      (s) => !done.has(s)
    )

  let timer: ReturnType<typeof setTimeout> | undefined
  const check = () => {
    if (isLoading()) timer = setTimeout(check, 50)
    else callback()
  }
  check()
  return () => clearTimeout(timer)
}
