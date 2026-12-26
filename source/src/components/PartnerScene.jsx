import { pic } from '../utils/images.js'
import { useEffect, useRef, useState } from 'react'
import { useLive, useParallax } from '../hooks/useMotion.js'
import layers from '../data/partnerScene.json'

/** A teacher's own page on a stage, while their eBook, course and live class arrive around it. */
export default function PartnerScene({ eager }) {
  const ref = useRef(null)
  const [ready, setReady] = useState(true)
  useLive(ref)
  useParallax(ref)
  // The pieces fly in the first time the scene is seen.
  useEffect(() => {
    if (eager || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (ref.current.getBoundingClientRect().top < window.innerHeight * 0.7) return
    setReady(false)
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setReady(true); io.disconnect() } }, { threshold: 0.35 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [eager])
  return (
    <div className={`pscene ${ready ? 'is-ready' : ''}`} ref={ref} role="img" aria-label="A music teacher's profile on a round stage, with their eBook, video course and live class joining it">
      <span className="pscene__light" aria-hidden="true" />
      <svg className="pscene__orbit" viewBox="0 0 100 40" aria-hidden="true"><ellipse cx="50" cy="20" rx="49" ry="19" /></svg>
      {layers.map((l, i) => (
        <div key={l.name} className={`pscene__layer pscene__layer--${l.name}`} style={{ left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, '--depth': l.depth, '--i': i, '--fx': l.fx, '--fy': l.fy }}>
          <img {...pic(`/assets/scene/partner-${l.name}.webp`, `(max-width: 900px) ${Math.ceil(l.w)}vw, ${Math.ceil(l.w * 6)}px`)} alt="" width={l.pw} height={l.ph} loading={eager ? 'eager' : 'lazy'} />
        </div>
      ))}
    </div>
  )
}
