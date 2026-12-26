import { useEffect, useRef } from 'react'
import { pic } from '../utils/images.js'
import { useLive, useParallax } from '../hooks/useMotion.js'
import layers from '../data/heroScene.json'

const W = 1400, H = 1300, STEPS = 26, LINES = [0, 1, 2, 3, 4]

/** One of five strings, drawn as a gently twisting ribbon. `bend` is how far it is swinging. */
function stringPath(i, bend, t) {
  let d = '', px, py
  for (let s = 0; s <= STEPS; s++) {
    const u = s / STEPS
    const x = -60 + u * (W + 120)
    const spread = 30 + 26 * Math.cos(u * Math.PI * 2 + 0.5)
    const y = 905 - 520 * u + 150 * Math.sin(u * Math.PI * 1.9 + 0.35) + (i - 2) * spread
      + bend * Math.sin(u * Math.PI) * (Math.sin(u * Math.PI * 3 + t * 21 + i) + 0.6 * Math.sin(t * 27 + i))
    d += s === 0 ? `M${x} ${y.toFixed(1)}` : `Q${px.toFixed(1)} ${py.toFixed(1)} ${((px + x) / 2).toFixed(1)} ${((py + y) / 2).toFixed(1)}`
    px = x; py = y
  }
  return d
}
const still = LINES.map((i) => stringPath(i, 0, 0))

/**
 * The homepage scene: one sculpted note, a ring, and five strings that also read as a stave.
 * The solid pieces are pre-rendered images. The strings are drawn live and sound silently:
 * they swing when the pointer or a finger crosses them, then rest, so nothing runs in between.
 */
export default function HeroScene() {
  const ref = useRef(null)
  useLive(ref)
  useParallax(ref)
  useEffect(() => {
    const el = ref.current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lines = LINES.map((i) => el.querySelectorAll(`[data-line="${i}"]`))
    const swing = LINES.map(() => 0)
    let frame, last, quiet
    const tick = (time) => {
      const dt = Math.min(0.05, (time - (last ?? time)) / 1000)
      last = time
      let moving = false
      LINES.forEach((i) => {
        if (!swing[i]) return
        swing[i] = swing[i] < 0.4 ? 0 : swing[i] * Math.exp(-2.1 * dt)
        const d = swing[i] ? stringPath(i, swing[i], time / 1000) : still[i]
        lines[i].forEach((p) => p.setAttribute('d', d))
        moving ||= swing[i] > 0
      })
      frame = moving ? requestAnimationFrame(tick) : 0
      if (!moving) last = undefined
    }
    const pluck = (i, force) => {
      if (!(i in swing)) return
      swing[i] = Math.min(34, Math.max(swing[i], force))
      if (!frame) frame = requestAnimationFrame(tick)
    }
    const sweep = (force) => LINES.forEach((i) => setTimeout(() => pluck(i, force), i * 70))
    let before
    const move = (e) => {
      const box = el.getBoundingClientRect()
      const u = ((e.clientX - box.left) / box.width * W + 60) / (W + 120)
      const y = (e.clientY - box.top) / box.height * H
      const middle = 905 - 520 * u + 150 * Math.sin(u * Math.PI * 1.9 + 0.35)
      const at = (y - middle) / (30 + 26 * Math.cos(u * Math.PI * 2 + 0.5)) + 2
      if (before !== undefined) LINES.forEach((i) => { if ((before - i) * (at - i) < 0) pluck(i, 22) })
      before = at
    }
    const leave = () => { before = undefined }
    const tap = (e) => { if (e.pointerType !== 'mouse') sweep(24) }
    const first = setTimeout(() => sweep(20), 900)
    quiet = setInterval(() => { if (el.classList.contains('is-live') && !document.hidden) sweep(9) }, 7000)
    el.addEventListener('pointermove', move, { passive: true })
    el.addEventListener('pointerleave', leave)
    el.addEventListener('pointerdown', tap, { passive: true })
    return () => {
      clearTimeout(first); clearInterval(quiet); cancelAnimationFrame(frame)
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); el.removeEventListener('pointerdown', tap)
    }
  }, [])

  const strings = (front) => (
    <svg className={`scene__strings ${front ? 'scene__strings--front' : ''}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs><linearGradient id={`gold-${front}`} x1="0" x2="1"><stop offset="0" stopColor="#dbad43" stopOpacity="0" /><stop offset=".12" stopColor="#c9972b" /><stop offset=".5" stopColor="#ecc868" /><stop offset=".88" stopColor="#c9972b" /><stop offset="1" stopColor="#dbad43" stopOpacity="0" /></linearGradient></defs>
      {LINES.map((i) => <path key={i} data-line={i} d={still[i]} stroke={`url(#gold-${front})`} vectorEffect="non-scaling-stroke" />)}
    </svg>
  )
  const layer = (l, i) => (
    <div key={l.name} className={`scene__layer scene__layer--${l.name}`} style={{ left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, '--depth': l.depth, '--i': i }}>
      <img {...pic(`/assets/scene/v2-${l.name}.webp`, `(max-width: 1040px) ${Math.ceil(l.w * 0.86)}vw, ${Math.ceil(l.w * 6.2)}px`)} alt="" width={l.pw} height={l.ph} fetchPriority={i < 2 ? 'high' : 'auto'} />
    </div>
  )
  return (
    <div className="scene" ref={ref} role="img" aria-label="A sculpted musical note in front of a lilac ring, crossed by five golden strings">
      {strings(false)}
      {layer(layers[0], 0)}
      {strings(true)}
      {layers.slice(1).map((l, i) => layer(l, i + 1))}
    </div>
  )
}
