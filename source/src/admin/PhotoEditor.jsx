import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Plus, RotateCcw, RotateCw, Undo2, X } from 'lucide-react'
import Button from '../components/Button.jsx'
import { draw, fill, formats, MAX_ZOOM, MIN_ZOOM, move, offsets, pixelsAcross, render, setOffset, settle, shrink, startCrop, zoomTo } from './crop.js'

/** The picture as it will be saved, drawn again with every change. Sits in the website's own frames. */
function Shot({ work, size, crop, label }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    const paint = () => {
      const f = formats[crop.format]
      const w = Math.round(Math.min(760, (el.clientWidth || 120) * Math.min(2, devicePixelRatio || 1)))
      const h = Math.round((w * f.h) / f.w)
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h }
      const ctx = el.getContext('2d')
      fill(ctx, w, h)
      draw(ctx, work, size, crop, w, h)
    }
    paint()
    const watch = new ResizeObserver(paint)
    watch.observe(el)
    return () => watch.disconnect()
  }, [work, size, crop])
  return <canvas ref={ref} role="img" aria-label={label} />
}

/** The same frames, sizes and backgrounds as on the website. */
function OnTheWebsite({ place, record, ...shot }) {
  const name = record.name || record.title || 'Name'
  if (place === 'founder') return <div className="site-shot site-shot--founder"><div className={`founder-photo founder-photo--${shot.crop.format}`}><Shot {...shot} label="Final photo on the founder page" /></div></div>
  if (place === 'tribute') return <div className="site-shot site-shot--tribute"><Shot {...shot} label="Final photo in the tribute, in black and white" /></div>
  return (
    <div className="site-shot">
      <p className="site-shot__where">On eBook, course and class pages</p>
      <div className="instructor-card">
        <div className="portrait portrait--md"><Shot {...shot} label="Final photo on product pages" /></div>
        <div><h3>{name}</h3>{record.role && <p className="instructor-card__role">{record.role}</p>}</div>
      </div>
      <p className="site-shot__where">On the profile page</p>
      <div className="portrait portrait--lg"><Shot {...shot} label="Final photo on the profile page" /></div>
    </div>
  )
}

const pct = (v) => Math.round(v * 100)

/**
 * A small photo editor. `file` is the original photo, never the cropped one, so nothing is lost by adjusting it again.
 * onDone gets { blob, width, height, crop }.
 */
export default function PhotoEditor({ file, allowed, place, record, crop: saved, shown, title, onDone, onClose }) {
  const dialog = useRef(null)
  const stage = useRef(null)
  const [photo, setPhoto] = useState(null) // { img, work, size, url }
  const [crop, setCrop] = useState(null)
  const [first, setFirst] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const frame = useRef({ w: 1, x: 0, y: 0 })
  const now = useRef(null)
  now.current = { photo, crop }

  useEffect(() => { dialog.current.showModal() }, [])
  useEffect(() => {
    let on = true
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.src = url
    img.decode().then(() => {
      if (!on) return
      const size = { w: img.naturalWidth, h: img.naturalHeight }
      const start = startCrop(shown || allowed[0], size, Boolean(shown))
      setPhoto({ img, size, url, work: shrink(img, size, Math.min(size.w, Math.round(1500 * Math.min(1, size.w / size.h)))) })
      setFirst(start)
      setCrop(saved && allowed.includes(saved.format) ? settle({ ...start, ...saved }, size) : start)
    }).catch(() => on && setError('This file could not be read as an image. Try saving it again as JPG or PNG.'))
    return () => { on = false; URL.revokeObjectURL(url) }
  }, [file]) // eslint-disable-line

  const change = useCallback((fn) => setCrop((c) => (c && now.current.photo ? fn(c, now.current.photo.size) : c)), [])

  // The picture under the frame, with everything outside it dimmed.
  useLayoutEffect(() => {
    const el = stage.current
    if (!photo || !crop || !el) return
    const paint = () => {
      const dpr = Math.min(2, devicePixelRatio || 1)
      const W = el.clientWidth, H = el.clientHeight
      if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr) }
      const f = formats[crop.format]
      const w = Math.min((W - 32), ((H - 32) * f.w) / f.h), h = (w * f.h) / f.w
      const x = (W - w) / 2, y = (H - h) / 2
      frame.current = { w, x: W / 2, y: H / 2 }
      const ctx = el.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      fill(ctx, W, H)
      draw(ctx, photo.work, photo.size, crop, w, h, x, y)
      const shape = () => (crop.format === 'circle' ? ctx.arc(W / 2, H / 2, w / 2, 0, 7) : ctx.rect(x, y, w, h))
      ctx.beginPath(); ctx.rect(0, 0, W, H); shape()
      ctx.fillStyle = 'rgb(35 25 52 / 0.66)'; ctx.fill('evenodd')
      ctx.beginPath(); shape(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke()
      // Where a face sits well: inside the oval, eyes on the line.
      ctx.save(); ctx.lineWidth = 1.25; ctx.strokeStyle = 'rgb(255 255 255 / 0.75)'; ctx.shadowColor = 'rgb(0 0 0 / 0.55)'; ctx.shadowBlur = 3; ctx.setLineDash([5, 6])
      const m = Math.min(w, h), fy = crop.format === 'circle' || crop.format === 'square' ? H / 2 : y + h * 0.44
      ctx.beginPath(); ctx.ellipse(W / 2, fy, m * 0.23, m * 0.31, 0, 0, 7); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(W / 2 - m * 0.1, fy - m * 0.05); ctx.lineTo(W / 2 + m * 0.1, fy - m * 0.05); ctx.stroke()
      ctx.restore()
    }
    paint()
    const watch = new ResizeObserver(paint)
    watch.observe(el)
    return () => watch.disconnect()
  }, [photo, crop])

  // One finger or the mouse moves the photo, two fingers zoom it, and so does the wheel.
  useEffect(() => {
    const el = stage.current
    if (!photo || !el) return
    const points = new Map()
    const at = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left - frame.current.x, y: e.clientY - r.top - frame.current.y } }
    const down = (e) => { if (e.button) return; el.setPointerCapture?.(e.pointerId); points.set(e.pointerId, at(e)); el.classList.add('is-held') }
    const drag = (e) => {
      const was = points.get(e.pointerId)
      if (!was) return
      const is = at(e)
      const other = [...points].find(([id]) => id !== e.pointerId)?.[1]
      points.set(e.pointerId, is)
      const w = frame.current.w
      if (!other) return change((c, size) => move(c, size, is.x - was.x, is.y - was.y, w))
      const span = (p) => Math.hypot(p.x - other.x, p.y - other.y) || 1
      const mid = { x: (is.x + other.x) / 2, y: (is.y + other.y) / 2 }
      const k = span(is) / span(was)
      change((c, size) => zoomTo(move(c, size, (is.x - was.x) / 2, (is.y - was.y) / 2, w), size, c.zoom * k, mid.x, mid.y, w))
    }
    const up = (e) => { points.delete(e.pointerId); if (!points.size) el.classList.remove('is-held') }
    const wheel = (e) => { e.preventDefault(); const p = at(e); change((c, size) => zoomTo(c, size, c.zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), p.x, p.y, frame.current.w)) }
    const on = { pointerdown: down, pointermove: drag, pointerup: up, pointercancel: up, lostpointercapture: up }
    Object.entries(on).forEach(([k, fn]) => el.addEventListener(k, fn))
    el.addEventListener('wheel', wheel, { passive: false })
    return () => { Object.entries(on).forEach(([k, fn]) => el.removeEventListener(k, fn)); el.removeEventListener('wheel', wheel) }
  }, [photo, change])

  const keys = (e) => {
    const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key]
    if (step) { e.preventDefault(); change((c, size) => move(c, size, ...step, frame.current.w)) }
    if (['+', '=', '-'].includes(e.key)) { e.preventDefault(); change((c, size) => zoomTo(c, size, c.zoom * (e.key === '-' ? 0.93 : 1.07))) }
  }
  const save = async () => {
    setBusy(true)
    setError('')
    try { onDone({ ...(await render(photo.img, photo.size, crop)), crop }) } catch (e) { setError(e.message); setBusy(false) }
  }

  const off = crop && offsets(crop, photo.size)
  const slide = (key, label, ends) => (
    <label className="photo-slide"><span>{label}</span>
      <input type="range" min="-100" max="100" value={off[key] === null ? 0 : pct(off[key])} disabled={off[key] === null} aria-valuetext={off[key] === null ? 'Zoom in to move this way' : undefined} onChange={(e) => change((c, size) => setOffset(c, size, key, e.target.value / 100))} />
      <small><span>{ends[0]}</span><span>{ends[1]}</span></small></label>
  )
  const zoomBy = (k) => change((c, size) => zoomTo(c, size, c.zoom * k))
  return createPortal(
    <dialog ref={dialog} className="admin photo-editor" aria-labelledby="photo-title" onClose={onClose} onCancel={(e) => busy && e.preventDefault()}>
      <header className="photo-editor__head"><h2 id="photo-title">{title}</h2><button type="button" className="icon-btn" aria-label="Close without changes" disabled={busy} onClick={() => dialog.current.close()}><X size={22} /></button></header>
      <div className="photo-editor__body">
        {!crop ? <p className="photo-editor__wait" role="status">{error || 'Opening the photo'}</p> : (
          <>
            <div className="photo-editor__work">
              <div className="photo-editor__hold"><canvas ref={stage} className="photo-editor__stage" tabIndex={0} role="application" aria-label="Photo. Drag to move it, pinch or scroll to zoom. Arrow keys move it, plus and minus zoom." onKeyDown={keys} />
                {/* On a phone the full preview is further down, so a small one stays beside the photo. */}
                {crop.format !== 'landscape' && <div className={`photo-editor__mini photo-editor__mini--${crop.format}`} aria-hidden="true"><Shot work={photo.work} size={photo.size} crop={crop} /></div>}
              </div>
              <p className="photo-editor__hint">Drag the photo until the face fills the dotted oval. Pinch or scroll to zoom.</p>
              {allowed.length > 1 && <div className="chips__row photo-editor__formats" role="group" aria-label="Shape">{allowed.map((f) => <button key={f} type="button" className="chip" aria-pressed={crop.format === f} onClick={() => change((c, size) => settle({ ...c, format: f }, size))}>{formats[f].label}</button>)}</div>}
              <div className="photo-slide photo-slide--zoom"><span id="photo-zoom">Zoom</span>
                <div><button type="button" className="icon-btn" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.12)}><Minus size={20} /></button>
                  <input type="range" aria-labelledby="photo-zoom" min={Math.log(MIN_ZOOM)} max={Math.log(MAX_ZOOM)} step="0.005" value={Math.log(crop.zoom)} aria-valuetext={`${pct(crop.zoom)}%`} onChange={(e) => change((c, size) => zoomTo(c, size, Math.exp(e.target.value)))} />
                  <button type="button" className="icon-btn" aria-label="Zoom in" onClick={() => zoomBy(1.12)}><Plus size={20} /></button></div>
              </div>
              {slide('x', 'Move left or right', ['Left', 'Right'])}
              {slide('y', 'Move up or down', ['Up', 'Down'])}
              <label className="photo-slide"><span>Straighten</span>
                <input type="range" min="-45" max="45" step="0.5" value={crop.tilt} aria-valuetext={`${crop.tilt} degrees`} onChange={(e) => change((c, size) => settle({ ...c, tilt: Number(e.target.value) }, size))} />
                <small><span>Turn left</span><span>{crop.tilt ? `${crop.tilt}°` : ''}</span><span>Turn right</span></small></label>
              <div className="photo-editor__tools">
                <button type="button" className="chip" onClick={() => change((c, size) => settle({ ...c, turn: (c.turn + 3) % 4 }, size))}><RotateCcw size={17} aria-hidden="true" />Rotate left</button>
                <button type="button" className="chip" onClick={() => change((c, size) => settle({ ...c, turn: (c.turn + 1) % 4 }, size))}><RotateCw size={17} aria-hidden="true" />Rotate right</button>
                <button type="button" className="chip" onClick={() => setCrop(first)}><Undo2 size={17} aria-hidden="true" />Reset</button>
              </div>
            </div>
            <div className="photo-editor__side">
              <h3>How it will look</h3>
              <OnTheWebsite place={place} record={record} work={photo.work} size={photo.size} crop={crop} />
              {pixelsAcross(crop, photo.size) < 380 && <p className="photo-editor__soft" role="status">This is very close for a photo of this size, so it may look soft. Zoom out a little, or use a larger photo.</p>}
              {crop.zoom < 0.995 && <p className="field__help">The photo is smaller than the frame. The empty edge is filled with soft lilac.</p>}
              <h3>Original photo</h3>
              <img className="photo-editor__original" src={photo.url} alt="The original, unchanged" />
              <p className="field__help">{photo.size.w} x {photo.size.h} px. It is kept, so you can adjust it again at any time.</p>
            </div>
          </>
        )}
      </div>
      <footer className="photo-editor__foot">
        {crop && error && <p className="field__error" role="alert">{error}</p>}
        <Button variant="outline" disabled={busy} onClick={() => dialog.current.close()}>Cancel</Button>
        <Button variant="accent" disabled={busy || !crop} onClick={save}>{busy ? 'Preparing' : 'Use this photo'}</Button>
      </footer>
    </dialog>, document.body)
}
