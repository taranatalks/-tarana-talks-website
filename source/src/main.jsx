import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter, useRoutes } from 'react-router-dom'
import { ContentProvider, built } from './content/ContentProvider.jsx'
import { routes } from './routes.jsx'
import { holdTime } from './utils/time.js'
import { Safe } from './utils/late.jsx'
import './styles/index.css'

// Listens before the router does, so the dashboard can ask before Back loses unsaved work (admin/useLeaveGuard.js).
window.addEventListener('popstate', (e) => window.ttBack?.(e))

const Pages = () => useRoutes(routes)
const app = (
  <StrictMode><Safe><ContentProvider><BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}><Pages /></BrowserRouter></ContentProvider></Safe></StrictMode>
)
const root = document.getElementById('root')
// Most pages arrive finished (scripts/generate-static-pages.mjs) and only come alive here. A shared filter
// (?q=, ?category=...) shows a different list, so that page is drawn afresh, like a page newer than the last build.
const filtered = [...new URLSearchParams(location.search).keys()].some((k) => ['q', 'sort', 'category', 'level', 'language', 'classType', 'person'].includes(k))
if (root.firstElementChild && !filtered) { holdTime(built.at); hydrateRoot(root, app) } else { root.textContent = ''; createRoot(root).render(app) }
