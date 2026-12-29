import { pressAgain } from '../utils/late.jsx'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import seed from './seed.json'
import { nextOfferChange, resolveContent } from './resolve.js'
import { syncClock } from '../utils/clock.js'
import { holdTime, now } from '../utils/time.js'
import { setCopies } from '../utils/images.js'
import { mode, supabaseUrl, supabaseKey } from './repositories/config.js'
import { emptyContent } from './model.js'

const ContentContext = createContext(null)

/** The catalogue as it was when the site was last built, so the first screen appears at once. */
const page = (() => { try { return JSON.parse(document.getElementById('tt-content').textContent) } catch { return {} } })()
export const built = { at: page.builtAt || null }
setCopies(page.copies)
const snapshot = () => ({ ...emptyContent(), ...(page.content || {}) })
// The copy in the page leaves out what only the dashboard needs about a picture (scripts/generate-static-pages.mjs).
const plain = (c) => JSON.stringify({ ...c, media: c.media.map(({ id, url, alt, width, height }) => ({ id, url, alt, width, height })) })
const same = (a, b) => a.media.every((m) => !m.path) && plain(a) === plain(b)
const soon = (fn) => { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 2500 }); else setTimeout(fn, 400) }

/**
 * Loads the catalogue once and shares it with every public page.
 * status: 'loading' | 'ready' | 'error'. `refresh` is called after a change in the dashboard.
 */
export function ContentProvider({ children, initial }) {
  const [raw, setRaw] = useState(initial || (mode === 'backend' || page.content ? snapshot : import.meta.env.VITE_SUPABASE_URL ? emptyContent : seed))
  const [turn, setTurn] = useState(0)
  const [status, setStatus] = useState(mode === 'none' ? 'ready' : 'loading')

  const refresh = useCallback(async () => {
    if (mode === 'none') return
    try {
      const next = mode === 'backend'
        ? await (await import('./repositories/publicApi.js')).fetchPublished(supabaseUrl, supabaseKey)
        : await (await import('./repositories/demoRepository.js')).demoRepository.loadAll()
      setRaw((now) => (same(now, next) ? now : next))
      setStatus('ready')
    } catch (error) {
      console.error(error)
      setStatus((s) => (s === 'ready' ? s : 'error'))
    }
  }, [])

  // The page is live: the real time counts from here, so an offer that ended since the build is gone at once.
  useEffect(() => {
    holdTime(null)
    setTurn((n) => n + 1)
    document.documentElement.classList.add('is-ready')
    pressAgain()
    // Someone tapped a button while the script was still on its way.
    const tapped = window.ttTap
    if (tapped) { window.ttTap = null; tapped.removeAttribute('aria-busy'); if (tapped.isConnected) setTimeout(() => tapped.click(), 0) }
  }, [])
  // Prices and texts changed since the build are fetched once the page has settled. Without a copy, at once.
  useEffect(() => { if (page.content) soon(refresh); else refresh() }, [refresh])

  // Offers follow the server's clock, and prices change at the exact moment one ends.
  useEffect(() => {
    if (![...raw.ebooks, ...raw.courses, ...raw.batches].some((r) => r.offerOn && (r.offerStartsAt || r.offerEndsAt)) && !raw.combos?.length) return
    let timer
    let on = true
    const wait = () => {
      const end = nextOfferChange(raw)
      if (on && Number.isFinite(end)) timer = setTimeout(() => { if (now() >= end) setTurn((n) => n + 1); wait() }, Math.min(end - now() + 60, 2 ** 31 - 1))
    }
    syncClock().then(() => { if (on) setTurn((n) => n + 1); wait() })
    return () => { on = false; clearTimeout(timer) }
  }, [raw])

  const resolved = useMemo(() => resolveContent(raw), [raw, turn]) // eslint-disable-line
  const value = useMemo(() => ({ ...resolved, status, refresh }), [resolved, status, refresh])
  return <ContentContext value={value}>{children}</ContentContext>
}

export const useContent = () => useContext(ContentContext)

/** Shows resolved content other than the live catalogue, for example a draft preview. */
export const ContentOverride = ContentContext
