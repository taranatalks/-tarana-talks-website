import { Component, lazy } from 'react'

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
export const late = (load) => lazy(() => load().catch(() => new Promise((r) => setTimeout(r, 900)).then(load)).catch((error) => {
  let last
  try { last = JSON.parse(sessionStorage.getItem(KEY)) } catch { /* nothing stored */ }
  if (last && Date.now() - last.at < 60000) throw error
  try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), path: location.pathname, text: pressed })) } catch { throw error }
  location.reload()
  return new Promise(() => {})
}))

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
