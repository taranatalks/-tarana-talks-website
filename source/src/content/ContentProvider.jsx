import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import seed from './seed.json'
import { nextOfferChange, resolveContent } from './resolve.js'
import { syncClock } from '../utils/clock.js'
import { now } from '../utils/time.js'
import { mode, supabaseUrl, supabaseKey } from './repositories/config.js'
import { emptyContent } from './model.js'

const ContentContext = createContext(null)

/** The catalogue as it was when the site was last built, so the first screen appears at once. */
function snapshot() {
  try { return { ...emptyContent(), ...JSON.parse(document.getElementById('tt-content').textContent) } } catch { return emptyContent() }
}

/**
 * Loads the catalogue once and shares it with every public page.
 * status: 'loading' | 'ready' | 'error'. `refresh` is called after a change in the dashboard.
 */
export function ContentProvider({ children }) {
  const [raw, setRaw] = useState(mode === 'backend' ? snapshot : seed)
  const [turn, setTurn] = useState(0)
  const [status, setStatus] = useState(mode === 'none' ? 'ready' : 'loading')

  const refresh = useCallback(async () => {
    if (mode === 'none') return
    try {
      const next = mode === 'backend'
        ? await (await import('./repositories/publicApi.js')).fetchPublished(supabaseUrl, supabaseKey)
        : await (await import('./repositories/demoRepository.js')).demoRepository.loadAll()
      setRaw(next)
      setStatus('ready')
    } catch (error) {
      console.error(error)
      setStatus((s) => (s === 'ready' ? s : 'error'))
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  // Offers follow the server's clock, and prices change at the exact moment one ends.
  useEffect(() => {
    if (![...raw.ebooks, ...raw.courses, ...raw.batches].some((r) => r.offerOn && (r.offerStartsAt || r.offerEndsAt))) return
    let timer
    let on = true
    const wait = () => {
      const end = nextOfferChange(raw)
      if (on && Number.isFinite(end)) timer = setTimeout(() => { if (now() >= end) setTurn((n) => n + 1); wait() }, Math.min(end - now() + 60, 2 ** 31 - 1))
    }
    syncClock().then(() => { if (on) setTurn((n) => n + 1); wait() })
    return () => { on = false; clearTimeout(timer) }
  }, [raw])

  const value = useMemo(() => ({ ...resolveContent(raw), status, refresh }), [raw, status, refresh, turn]) // eslint-disable-line
  return <ContentContext value={value}>{children}</ContentContext>
}

export const useContent = () => useContext(ContentContext)

/** Shows resolved content other than the live catalogue, for example a draft preview. */
export const ContentOverride = ContentContext
