import { useEffect, useRef } from 'react'
import { asset } from '../utils/links.js'
import layers from '../data/heroScene.json'

/**
 * The homepage 3D composition. Each instrument is a pre-rendered transparent layer,
 * so it has studio lighting without the weight of a live 3D engine. Layers move by
 * different amounts with the pointer (`depth`), which gives real parallax.
 */
export default function HeroScene() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return
    let frame, tx = 0, ty = 0, x = 0, y = 0
    const tick = () => {
      x += (tx - x) * 0.07
      y += (ty - y) * 0.07
      el.style.setProperty('--mx', x.toFixed(4))
      el.style.setProperty('--my', y.toFixed(4))
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(tick) : 0
    }
    const onMove = (e) => {
      tx = (e.clientX / window.innerWidth - 0.5) * 2
      ty = (e.clientY / window.innerHeight - 0.5) * 2
      if (!frame) frame = requestAnimationFrame(tick)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => { window.removeEventListener('pointermove', onMove); cancelAnimationFrame(frame) }
  }, [])
  return (
    <div className="scene" ref={ref} role="img"
      aria-label="A flute, guitar, microphone, keyboard and tabla floating in front of a large purple record">
      {layers.map((l, i) => (
        <div key={l.name} className="scene__layer" style={{ left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, '--depth': l.depth, '--i': i }}>
          <img src={asset(`/assets/scene/hero-${l.name}.webp`)} alt="" width={l.pw} height={l.ph} fetchPriority={i < 2 ? 'high' : 'auto'} />
        </div>
      ))}
    </div>
  )
}
