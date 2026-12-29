import { Component, lazy, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const KEY = 'tt-press'
let pressed = ''
// Two buttons can carry the same words, such as Buy eBook here and on the related product. The spoken label names the product.
const nameOf = (b) => b.getAttribute('aria-label') || b.innerText.trim()
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const b = e.target.closest?.('button'); pressed = b ? nameOf(b) : '' }, true)

/**
 * A part of the site that is fetched when it is needed. On a weak connection it is asked for twice.
 * If it is still missing, a newer version of the site has usually been published since this tab was opened,
 * so the page loads again and presses the same button for the visitor. At most once a minute.
 */
export const reach = (load) => load().catch(() => new Promise((r) => setTimeout(r, 900)).then(load)).catch((error) => {
  let last
  try { last = JSON.parse(sessionStorage.getItem(KEY)) } catch { /* nothing stored */ }
  if (last && Date.now() - last.at < 60000) throw error
  try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), path: location.pathname, text: pressed })) } catch { throw error }
  location.reload()
  return new Promise(() => {})
})
export const late = (load) => lazy(() => reach(load))

/**
 * One page of the site, in a file of its own. Its file is ready before the page is drawn (see `ready` in routes.jsx),
 * so finished pages come alive without a gap. When it is not, the previous page stays until it arrives.
 */
export function page(load, name = 'default') {
  let Ready
  const get = () => load().then((m) => { Ready = m[name] })
  const Later = late(() => get().then(() => ({ default: Ready })))
  const Page = (props) => {
    const [Shown] = useState(() => Ready || Later) // decided once, so a page is never drawn twice
    return <Shown {...props} />
  }
  return Object.assign(Page, { get })
}

/** Runs once the page has loaded and the phone has nothing better to do. Returns how to cancel. */
export function whenIdle(fn) {
  let timer, idle
  const wait = () => { timer = setTimeout(() => { if (window.requestIdleCallback) idle = requestIdleCallback(fn, { timeout: 4000 }); else fn() }, 1200) }
  if (document.readyState === 'complete') wait(); else window.addEventListener('load', wait, { once: true })
  return () => { window.removeEventListener('load', wait); clearTimeout(timer); if (idle) cancelIdleCallback(idle) }
}

/** Gets a window's file ahead of the tap that opens it. Quiet when it fails: the tap asks again. */
export const fetchEarly = (load) => { load().catch(() => {}) }
export const useEarly = (load, on = true) => useEffect(() => (on ? whenIdle(() => fetchEarly(load)) : undefined), [on]) // eslint-disable-line

/** Says that a window is on its way, so a tap never seems lost. On a quick connection it never appears. */
const Opening = ({ children }) => createPortal(<p className="opening" role="status"><span aria-hidden="true" />{children}</p>, document.body)

/**
 * A window (checkout, partner form) in a file of its own. It opens in the same moment as the tap when its file is
 * already here. React's own Suspense would hold it back for 300 ms after showing a placeholder.
 */
export function lateWindow(load, words) {
  let Ready
  return function Window(props) {
    const [Shown, show] = useState(() => Ready)
    const [failed, fail] = useState(null)
    useEffect(() => {
      if (Shown) return
      let on = true
      reach(load).then((m) => { Ready = m.default; if (on) show(() => Ready) }, (e) => { if (on) fail(e) })
      return () => { on = false }
    }, []) // eslint-disable-line
    if (failed) throw failed
    return Shown ? <Shown {...props} /> : <Opening>{words}</Opening>
  }
}

/** After such a reload: opens what the visitor had asked for. */
export function pressAgain() {
  try {
    const last = JSON.parse(sessionStorage.getItem(KEY))
    if (!last?.text || last.path !== location.pathname || Date.now() - last.at > 20000) return
    sessionStorage.setItem(KEY, JSON.stringify({ at: last.at }))
    const button = [...document.querySelectorAll('main button')].find((b) => nameOf(b) === last.text)
    if (button) setTimeout(() => button.click(), 0)
  } catch { /* nothing stored */ }
}

/** Never a blank page. */
export class Safe extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="page-status"><div className="container">
        <h1>This page did not load fully</h1>
        <p>Please check your connection and load it again. If you were paying, please do not pay twice: message us and we will check for you.</p>
        <button type="button" className="btn btn--primary" onClick={() => location.reload()}>Load again</button>
      </div></main>
    )
  }
}
