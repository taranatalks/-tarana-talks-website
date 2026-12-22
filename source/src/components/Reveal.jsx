import { useEffect, useRef } from 'react'

/** Fades content up the first time it scrolls into view. */
export default function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (el.getBoundingClientRect().top < window.innerHeight) return // already visible
    el.classList.add('reveal')
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      el.classList.add('is-in')
      io.disconnect()
    }, { rootMargin: '0px 0px -8% 0px' })
    io.observe(el)
    return () => { io.disconnect(); el.classList.remove('reveal') }
  }, [])
  return <Tag ref={ref} className={className} style={{ '--delay': `${delay}ms` }} {...rest}>{children}</Tag>
}
