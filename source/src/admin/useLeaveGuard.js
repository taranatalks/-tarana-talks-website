import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

/**
 * Asks before unsaved work is lost: on a link, on the browser's Back button, and on closing the tab.
 * `leaving` is a ref the form sets when it goes away on purpose, after saving or deleting.
 */
export function useLeaveGuard(dirty, leaving) {
  const navigate = useNavigate()
  const [next, setNext] = useState(null) // where the person wanted to go: a path, or 'back'
  const here = useRef(null)
  useEffect(() => {
    if (!dirty) return
    here.current = { url: location.href, state: history.state }
    const onLink = (e) => {
      const a = e.target.closest?.('a[href]')
      if (!a || leaving.current || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.origin !== location.origin || a.pathname === location.pathname) return
      e.preventDefault(); e.stopPropagation()
      setNext(a.pathname + a.search + a.hash)
    }
    // Called by main.jsx before the router hears of it. Puts this page back.
    const onBack = (e) => {
      if (leaving.current || location.pathname === new URL(here.current.url).pathname) return
      e.stopImmediatePropagation()
      history.pushState(here.current.state, '', here.current.url)
      setNext('back')
    }
    const onClose = (e) => e.preventDefault()
    document.addEventListener('click', onLink, true)
    window.ttBack = onBack
    window.addEventListener('beforeunload', onClose)
    return () => { document.removeEventListener('click', onLink, true); window.ttBack = null; window.removeEventListener('beforeunload', onClose) }
  }, [dirty, leaving])
  return {
    asking: next !== null,
    stay: () => setNext(null),
    leave: () => { leaving.current = true; const to = next; setNext(null); if (to === 'back') history.back(); else navigate(to.startsWith(import.meta.env.BASE_URL) ? `/${to.slice(import.meta.env.BASE_URL.length)}` : to) },
  }
}
