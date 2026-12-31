// On hosts that cannot send COOP/COEP headers (GitHub Pages), a tiny service worker adds them,
// which enables SharedArrayBuffer and therefore graceful "stop and keep the best solution".
export function registerIsolationWorker() {
  if (globalThis.crossOriginIsolated || !('serviceWorker' in navigator) || !window.isSecureContext) return
  const url = import.meta.env.BASE_URL + 'coi-sw.js'
  navigator.serviceWorker
    .register(url, { scope: import.meta.env.BASE_URL })
    .then((reg) => {
      const reloaded = sessionStorage.getItem('coi-reloaded')
      if (reg.active && !navigator.serviceWorker.controller && !reloaded) {
        sessionStorage.setItem('coi-reloaded', '1')
        location.reload()
      }
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!globalThis.crossOriginIsolated && !sessionStorage.getItem('coi-reloaded')) {
          sessionStorage.setItem('coi-reloaded', '1')
          location.reload()
        }
      })
    })
    .catch(() => {})
}
