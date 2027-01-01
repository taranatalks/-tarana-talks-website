import { pic } from '../utils/images.js'
import { useEffect, useRef } from 'react'
import { asset } from '../utils/links.js'
import { useLive, useParallax } from '../hooks/useMotion.js'
import sheet from '../data/numerals.json'

const TIGHT = 0.048 // how far neighbouring figures overlap their usual spacing, in em
const COUNT = 1900
const AVIF = '(mask-image: image-set(url("a.avif") type("image/avif")))'
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Shows one figure from the sheet in a slot. */
function put(slot, char) {
  const g = sheet.glyphs[char]
  slot.style.setProperty('--x', `${-g.x}em`)
  slot.style.setProperty('--w', `${g.w}em`)
  slot.style.setProperty('--l', `${(slot.dataset.adv - g.adv) / 2 + g.left}em`)
}

// Five strings that twist behind the number, as they do in the hero above.
const strings = [0, 1, 2, 3, 4].map((i) => {
  let d = '', px, py
  for (let s = 0; s <= 40; s++) {
    const u = s / 40, x = -40 + u * 1680
    const y = 350 - 230 * u + 120 * Math.sin(u * Math.PI * 2 + 0.2) + (i - 2) * (12 + 26 * Math.cos(u * Math.PI * 1.4 + 0.25) ** 2)
    d += s ? `Q${px.toFixed(1)} ${py.toFixed(1)} ${((px + x) / 2).toFixed(1)} ${((py + y) / 2).toFixed(1)}` : `M${x} ${y.toFixed(1)}`
    px = x; py = y
  }
  return d
})
const notes = [
  { name: 'clef', w: 118, h: 330, at: 'a' }, { name: 'beam', w: 271, h: 330, at: 'b' }, { name: 'beamgold', w: 256, h: 330, at: 'c' },
  { name: 'beam', w: 271, h: 330, at: 'd' }, { name: 'clef', w: 118, h: 330, at: 'e' },
]

/** Slow golden dust, drawn only while the section is on screen. */
function dust(canvas, section) {
  const small = window.innerWidth < 760
  const c = canvas.getContext('2d'), scale = Math.min(window.devicePixelRatio || 1, 1.5)
  let W, H, frame = 0, last = 0
  const size = () => { W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * scale; canvas.height = H * scale; c.scale(scale, scale) }
  size()
  const bits = Array.from({ length: small ? 22 : 52 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() ** 3 * 2.6, v: 0.006 + Math.random() * 0.014, p: Math.random() * 6.3, gold: Math.random() < 0.72 }))
  const draw = (t) => {
    frame = requestAnimationFrame(draw)
    if (t - last < 32) return // 30 frames a second are plenty for something this slow
    const dt = Math.min(0.1, (t - last) / 1000); last = t
    c.clearRect(0, 0, W, H)
    for (const b of bits) {
      b.y -= b.v * dt; if (b.y < -0.02) { b.y = 1.02; b.x = Math.random() }
      c.globalAlpha = (0.16 + 0.5 * (0.5 + 0.5 * Math.sin(t / 1400 + b.p))) * Math.min(1, b.y * 5, (1 - b.y) * 5 + 0.2)
      c.fillStyle = b.gold ? '#f0c75e' : '#cdbcec'
      c.beginPath(); c.arc((b.x + 0.012 * Math.sin(t / 5200 + b.p)) * W, b.y * H, b.r, 0, 6.3); c.fill()
    }
  }
  const io = new IntersectionObserver(([e]) => { cancelAnimationFrame(frame); frame = 0; if (e.isIntersecting) { last = performance.now(); frame = requestAnimationFrame(draw) } })
  io.observe(section)
  window.addEventListener('resize', size)
  return () => { io.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('resize', size) }
}

/**
 * One achievement, given the space of a monument. The figures are pre-rendered 3D pieces on one
 * sheet, so any number can be set, and it can count up. The order of events on arrival: strings and
 * light, the count in unlit metal, light crossing the figures, notes from behind, then the words.
 * Without motion, or without a script, everything is simply there.
 */
export default function Achievement({ number, title, text, stats = [] }) {
  const ref = useRef(null)
  useLive(ref)
  useParallax(ref)
  const chars = [...number.trim()]
  const digits = chars.filter((c) => /\d/.test(c)).join('')
  const width = chars.reduce((w, c) => w + sheet.glyphs[c].adv - TIGHT, 0)

  useEffect(() => {
    const el = ref.current
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('has-art'); near.disconnect() } }, { rootMargin: '900px' })
    // The pictures wait until the opening of the page has loaded.
    const begin = () => near.observe(el)
    if (document.readyState === 'complete') begin(); else window.addEventListener('load', begin, { once: true })
    if (calm()) return () => near.disconnect()
    const slots = [...el.querySelectorAll('.feat__slot')]
    const figures = slots.filter((s) => /\d/.test(s.dataset.char))
    const show = (value) => {
      const now = String(value).padStart(figures.length, ' ')
      figures.forEach((s, i) => { s.classList.toggle('is-out', now[i] === ' '); if (now[i] !== ' ') put(s, now[i]) })
      slots.forEach((s, i) => { if (s.dataset.char === ',') s.classList.toggle('is-out', slots[i - 1].classList.contains('is-out')) })
    }
    const settle = () => slots.forEach((s) => { put(s, s.dataset.char); s.classList.remove('is-out') })
    const stop = dust(el.querySelector('canvas'), el)
    let frame = 0, gone = false, start
    if (el.getBoundingClientRect().top < window.innerHeight * 0.4) return () => { near.disconnect(); stop() } // already in view: no performance
    el.classList.add('is-waiting')
    show(0)
    const target = Number(digits)
    const tick = (t) => {
      start ??= t
      const u = Math.min(1, (t - start) / COUNT)
      if (u < 1) { show(Math.floor(target * (1 - (1 - u) ** 2))); frame = requestAnimationFrame(tick) } else settle()
    }
    const go = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      go.disconnect()
      el.classList.add('has-art')
      const kind = window.CSS?.supports?.(AVIF) ? 'avif' : 'webp' // the same question as in achievement.css
      const load = ['dark', window.matchMedia('(max-width: 760px)').matches ? 'lit-small' : 'lit'].map((n) => { const i = new Image(); i.src = asset(`/assets/achievement/number-${n}.${kind}`); return i.decode().catch(() => {}) })
      Promise.race([Promise.all(load), new Promise((r) => setTimeout(r, 2500))]).then(() => {
        if (gone) return
        el.classList.replace('is-waiting', 'is-on')
        frame = requestAnimationFrame(tick)
      })
    }, { threshold: 0.5 })
    go.observe(el.querySelector('.feat__stage'))
    return () => { gone = true; near.disconnect(); go.disconnect(); stop(); cancelAnimationFrame(frame); settle(); el.classList.remove('is-waiting', 'is-on') }
  }, [digits, number])

  const middle = (chars.length - 1) / 2 || 1
  const figures = (
    <div className="feat__number">
      {chars.map((c, i) => {
        const g = sheet.glyphs[c], t = (i - middle) / middle
        return (
          <span key={i} className="feat__slot" data-char={c} data-adv={g.adv}
            style={{ width: `${g.adv - TIGHT}em`, '--x': `${-g.x}em`, '--w': `${g.w}em`, '--l': `${g.left}em`, '--t': t.toFixed(3), '--far': (t * t).toFixed(3), '--i': i }}>
            <i className="feat__fig feat__fig--dark" /><i className="feat__fig feat__fig--lit" /><i className="feat__fig feat__fig--glint" />
          </span>
        )
      })}
    </div>
  )
  const note = (n) => <span key={n.at} className={`feat__note feat__note--${n.at}`}><img {...pic(`/assets/achievement/${n.name}.webp`, '(max-width: 760px) 46px, 82px')} width={n.w} height={n.h} alt="" loading="lazy" fetchPriority="low" /></span>

  return (
    <section className="feat" ref={ref} aria-labelledby="feat-title" style={{ '--em': width.toFixed(3) }}>
      <div className="feat__sky" aria-hidden="true"><i /><i /><i /><b /></div>
      <canvas className="feat__dust" aria-hidden="true" />
      <div className="feat__stage" aria-hidden="true">
        <svg className="feat__strings" viewBox="0 0 1600 480" preserveAspectRatio="none">
          <defs><linearGradient id="feat-gold" gradientUnits="userSpaceOnUse" x1="0" x2="1600"><stop offset="0" stopColor="#dbad43" stopOpacity="0" /><stop offset=".14" stopColor="#c9972b" /><stop offset=".5" stopColor="#ecc868" /><stop offset=".86" stopColor="#c9972b" /><stop offset="1" stopColor="#dbad43" stopOpacity="0" /></linearGradient></defs>
          {strings.map((d, i) => <path key={i} d={d} stroke="url(#feat-gold)" vectorEffect="non-scaling-stroke" />)}
        </svg>
        {notes.slice(0, 3).map(note)}
        <div className="feat__scene">{figures}</div>
        {notes.slice(3).map(note)}
      </div>
      <div className="container feat__words">
        <h2 id="feat-title"><span className="visually-hidden">{number} </span>{title}</h2>
        {text && <p>{text}</p>}
        {stats.length > 0 && <dl className="feat__stats">{stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl>}
      </div>
    </section>
  )
}
