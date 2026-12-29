import { StrictMode, startTransition } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter, useRoutes } from 'react-router-dom'
import { ContentProvider, built } from './content/ContentProvider.jsx'
import { ready, routes } from './routes.jsx'
import { holdTime } from './utils/time.js'
import { reach, Safe, whenIdle } from './utils/late.jsx'
import './parts.js'
import './styles/index.css'

// Listens before the router does, so the dashboard can ask before Back loses unsaved work (admin/useLeaveGuard.js).
window.addEventListener('popstate', (e) => window.ttBack?.(e))

const Pages = () => useRoutes(routes)
const base = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'
const app = (
  <StrictMode><Safe><ContentProvider><BrowserRouter basename={base}><Pages /></BrowserRouter></ContentProvider></Safe></StrictMode>
)
const root = document.getElementById('root')
// Most pages arrive finished (scripts/generate-static-pages.mjs) and only come alive here. A shared filter
// (?q=, ?category=...) shows a different list, so that page is drawn afresh, like a page newer than the last build.
const filtered = [...new URLSearchParams(location.search).keys()].some((k) => ['q', 'sort', 'category', 'level', 'language', 'classType', 'person'].includes(k))
// The finished page is already on the screen. If its file cannot be had at all, it stays there to read, with working links.
// (Not `await` here: the page's file uses parts of this one, so each would wait for the other.)
const start = () => {
  if (root.firstElementChild && !filtered) {
    holdTime(built.at)
    startTransition(() => { hydrateRoot(root, app) }) // in short steps, so the phone can scroll and answer taps in between
  } else { root.textContent = ''; createRoot(root).render(app) }
}
reach(() => ready(location.pathname, base)).then(start, () => { if (!root.firstElementChild) start() })
// Product pages are the likely next step, and share one file. It comes once this page has settled, unless the visitor is saving data.
if (!location.pathname.includes('/admin') && !navigator.connection?.saveData) whenIdle(() => { ready(`${base}/ebooks/-`.replace('//', '/'), base).catch(() => {}) })
// A finger or pointer on a link is enough to fetch that page's file, so it is there when the tap ends.
const near = (e) => {
  const link = e.target.closest?.('a[href^="/"]:not([target])')
  if (link) ready(link.pathname, base).catch(() => {})
}
for (const type of ['pointerover', 'touchstart']) document.addEventListener(type, near, { passive: true })
