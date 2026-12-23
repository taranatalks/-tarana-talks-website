import { useEffect } from 'react'

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Adds `is-live` only while the element is on screen, so nothing animates out of sight. */
export function useLive(ref) {
  useEffect(() => {
    const el = ref.current
    if (!el || calm() || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => el.classList.toggle('is-live', e.isIntersecting), { rootMargin: '60px' })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
}

/** Sets --mx and --my from -1 to 1 as the pointer moves, for gentle depth. Mouse only. */
export function useParallax(ref) {
  useEffect(() => {
    const el = ref.current
    if (!el || calm() || !window.matchMedia('(hover: hover)').matches) return
    let frame, tx = 0, ty = 0, x = 0, y = 0
    const tick = () => {
      x += (tx - x) * 0.07
      y += (ty - y) * 0.07
      el.style.setProperty('--mx', x.toFixed(4))
      el.style.setProperty('--my', y.toFixed(4))
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(tick) : 0
    }
    const onMove = (e) => {
      if (!el.classList.contains('is-live')) return
      tx = (e.clientX / window.innerWidth - 0.5) * 2
      ty = (e.clientY / window.innerHeight - 0.5) * 2
      if (!frame) frame = requestAnimationFrame(tick)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => { window.removeEventListener('pointermove', onMove); cancelAnimationFrame(frame) }
  }, [ref])
}
