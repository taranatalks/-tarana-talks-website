import { useEffect, useRef } from 'react'

const W = 1000, MID = 40, STEPS = 40
/** A string held at both ends. `at` is where it was plucked, from 0 to 1. */
function shape(swing, at, t) {
  let d = `M0 ${MID}`
  for (let s = 1; s <= STEPS; s++) {
    const u = s / STEPS
    let y = 0
    for (let n = 1; n <= 4; n++) y += Math.sin(n * Math.PI * at) * Math.sin(n * Math.PI * u) * Math.cos(n * t * 19) / n
    d += `L${u * W} ${(MID + swing * y).toFixed(1)}`
  }
  return d
}
const rest = `M0 ${MID}L${W} ${MID}`

/**
 * A golden string on the seam between two sections. It sounds silently once when it scrolls
 * into view, and wherever a pointer or finger crosses it. Between plucks nothing runs.
 */
export default function StringDivider() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const line = el.querySelector('path')
    let frame = 0, swing = 0, at = 0.3, begin = 0, last = 0
    const tick = (time) => {
      swing *= Math.exp(-2.4 * Math.min(0.05, (time - last) / 1000))
      last = time
      if (swing < 0.3) { swing = 0; frame = 0; line.setAttribute('d', rest); return }
      line.setAttribute('d', shape(swing, at, (time - begin) / 1000))
      frame = requestAnimationFrame(tick)
    }
    const pluck = (where, force) => {
      at = Math.min(0.9, Math.max(0.1, where)); swing = force
      if (!frame) { begin = last = performance.now(); frame = requestAnimationFrame(tick) }
    }
    const touch = (e) => { if (swing < 6) pluck(e.clientX / window.innerWidth, 20) }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { pluck(0.24, 17); io.disconnect() } }, { rootMargin: '0px 0px -14% 0px' })
    io.observe(el)
    el.addEventListener('pointerenter', touch)
    return () => { io.disconnect(); cancelAnimationFrame(frame); el.removeEventListener('pointerenter', touch) }
  }, [])
  return <div className="string" ref={ref} aria-hidden="true"><svg viewBox={`0 0 ${W} ${MID * 2}`} preserveAspectRatio="none"><path d={rest} vectorEffect="non-scaling-stroke" /></svg></div>
}
