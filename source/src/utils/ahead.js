/**
 * Work for the quiet moments after a page has opened, so the next one opens at once.
 * Nothing here runs for a visitor who is saving data.
 */
import { whenIdle } from './late.jsx'

const saving = () => navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '')

/** Keeps the site's files on the device (public/sw.js). */
function keepFiles() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || location.pathname.startsWith('/admin')) return
  navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(({ active }) => {
    const files = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith(`${location.origin}/assets/`))
    active?.postMessage({ keep: [location.origin + location.pathname, ...new Set(files)] })
  }).catch(() => {}) // private windows and some in-app browsers do not allow it. The site works the same.
}

/** Some phones wait until a picture is nearly in view. These start two screens earlier, so scrolling never meets a gap. */
let near
export function picturesAhead() {
  if (saving() || !('IntersectionObserver' in window)) return undefined
  return whenIdle(() => {
    near?.disconnect()
    near = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.loading = 'eager'; near.unobserve(e.target) } }), { rootMargin: '1400px 0px' })
    document.querySelectorAll('main img[loading="lazy"]').forEach((i) => near.observe(i))
  })
}

export function lookAhead(getPages) {
  whenIdle(() => {
    if (saving()) return
    getPages().catch(() => {}).then(keepFiles)
  })
}
