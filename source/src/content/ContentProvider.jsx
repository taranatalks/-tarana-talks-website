import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import seed from './seed.json'
import { resolveContent } from './resolve.js'
import { mode, supabaseUrl, supabaseKey } from './repositories/config.js'
import { emptyContent } from './model.js'

const ContentContext = createContext(null)

/**
 * Loads the catalogue once and shares it with every public page.
 * status: 'loading' | 'ready' | 'error'. `refresh` is called after a change in the dashboard.
 */
export function ContentProvider({ children }) {
  const [raw, setRaw] = useState(mode === 'backend' ? emptyContent() : seed)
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

  const value = useMemo(() => ({ ...resolveContent(raw), status, refresh }), [raw, status, refresh])
  return <ContentContext value={value}>{children}</ContentContext>
}

export const useContent = () => useContext(ContentContext)

/** Shows resolved content other than the live catalogue, for example a draft preview. */
export const ContentOverride = ContentContext
