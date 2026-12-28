/**
 * PHOTO ADJUSTMENT, THE MATHS
 * A crop is { format, zoom, x, y, turn, tilt }: x and y are the point of the photo (0 to 1) in the middle of the frame,
 * zoom 1 is the smallest size that fills the frame at this angle, turn is a quarter turn (0 to 3), tilt is -45 to 45 degrees.
 * The editor, the previews and the saved file all use `draw`, so what is seen is what is saved.
 */
export const formats = {
  circle: { label: 'Circle', w: 1, h: 1, out: 900 },
  square: { label: 'Square', w: 1, h: 1, out: 1200 },
  portrait: { label: 'Portrait 4:5', w: 4, h: 5, out: 1200 },
  landscape: { label: 'Landscape 16:9', w: 16, h: 9, out: 1600 },
}
export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 5
const FILL = '#e4dcef' // behind a photo that is zoomed out past its edges
const clampTo = (v, a, b) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b))
export const angleOf = (c) => ((c.turn * 90 + c.tilt) * Math.PI) / 180

/** How the photo (W x H) lies in a frame (w x h). `lx` and `ly`: how far the middle may be from the photo's own middle. */
function lie(c, W, H, w, h) {
  const a = angleOf(c), cos = Math.cos(a), sin = Math.sin(a)
  const fw = w * Math.abs(cos) + h * Math.abs(sin), fh = w * Math.abs(sin) + h * Math.abs(cos) // the frame, seen along the photo
  const s = Math.max(fw / W, fh / H) * c.zoom
  return { cos, sin, s, lx: Math.abs(0.5 - fw / (2 * s * W)), ly: Math.abs(0.5 - fh / (2 * s * H)) }
}
/** Keeps the photo over the frame. Zoomed out, it keeps the whole photo inside the frame instead. */
export function settle(c, size) {
  const f = formats[c.format]
  const zoom = clampTo(c.zoom, MIN_ZOOM, MAX_ZOOM)
  const { lx, ly } = lie({ ...c, zoom }, size.w, size.h, f.w, f.h)
  return { ...c, zoom, tilt: clampTo(c.tilt, -45, 45), x: clampTo(c.x, 0.5 - lx, 0.5 + lx), y: clampTo(c.y, 0.5 - ly, 0.5 + ly) }
}
/** A first position. In an upright photo a face is usually above the middle. */
export const startCrop = (format, size, centred) => settle({ format, zoom: 1, x: 0.5, y: centred || size.h <= size.w ? 0.5 : 0.4, turn: 0, tilt: 0 }, size)

/** Moves the photo by a distance on screen. `w`: the width of the frame on screen. */
export function move(c, size, dx, dy, w) {
  const f = formats[c.format]
  const { cos, sin, s } = lie(c, size.w, size.h, w, (w * f.h) / f.w)
  return settle({ ...c, x: c.x - (dx * cos + dy * sin) / (s * size.w), y: c.y - (-dx * sin + dy * cos) / (s * size.h) }, size)
}
/** Zooms and keeps the point under the fingers still. (px, py) is measured from the middle of the frame. */
export function zoomTo(c, size, zoom, px = 0, py = 0, w = 1) {
  const z = clampTo(zoom, MIN_ZOOM, MAX_ZOOM)
  const k = z / c.zoom
  return move({ ...c, zoom: z }, size, px * (1 - k), py * (1 - k), w)
}
/** Where the photo's middle is, from -1 (as far left or up as it goes) to 1. `null` when it cannot move that way. */
export function offsets(c, size) {
  const f = formats[c.format]
  const { cos, sin, s, lx, ly } = lie(c, size.w, size.h, f.w, f.h)
  const X = (0.5 - c.x) * size.w * s, Y = (0.5 - c.y) * size.h * s
  const mx = lx * size.w * s, my = ly * size.h * s
  const ax = mx * Math.abs(cos) + my * Math.abs(sin), ay = mx * Math.abs(sin) + my * Math.abs(cos)
  return { x: ax > 0.002 * f.w ? (X * cos - Y * sin) / ax : null, y: ay > 0.002 * f.h ? (X * sin + Y * cos) / ay : null, ax, ay }
}
export function setOffset(c, size, key, value) {
  const o = offsets(c, size)
  if (o[key] === null) return c
  const d = (value - o[key]) * o[key === 'x' ? 'ax' : 'ay']
  return move(c, size, key === 'x' ? d : 0, key === 'y' ? d : 0, formats[c.format].w)
}

/** Draws the photo so that the frame is w x h with its corner at (ox, oy). */
export function draw(ctx, img, size, c, w, h, ox = 0, oy = 0) {
  const { s } = lie(c, size.w, size.h, w, h)
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(ox + w / 2, oy + h / 2)
  ctx.rotate(angleOf(c))
  ctx.scale(s, s)
  ctx.drawImage(img, -c.x * size.w, -c.y * size.h, size.w, size.h)
  ctx.restore()
}
export const fill = (ctx, w, h) => { ctx.fillStyle = FILL; ctx.fillRect(0, 0, w, h) }
/** How many pixels of the photo the frame covers across. Few of them look soft on the website. */
export const pixelsAcross = (c, size) => { const f = formats[c.format]; return f.w / lie(c, size.w, size.h, f.w, f.h).s }

const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
/** A smaller copy, halved step by step so fine lines stay clean. */
export function shrink(img, size, w) {
  let from = img, fw = size.w, fh = size.h
  while (fw > w) {
    const nw = Math.max(w, Math.ceil(fw / 2)), nh = (size.h * nw) / size.w
    const next = canvasOf(nw, nh)
    const ctx = next.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(from, 0, 0, next.width, next.height)
    from = next; fw = nw; fh = nh
  }
  return from
}
/** The finished picture, in the size the website needs and never larger than the photo itself allows. */
export async function render(img, size, c) {
  const f = formats[c.format]
  const across = pixelsAcross(c, size)
  const w = Math.round(Math.min(f.out, Math.max(360, across)))
  const h = Math.round((w * f.h) / f.w)
  const canvas = canvasOf(w, h)
  const ctx = canvas.getContext('2d')
  fill(ctx, w, h)
  draw(ctx, across > w * 2 ? shrink(img, size, Math.ceil((size.w * w * 1.6) / across)) : img, size, c, w, h)
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.9)) // a browser without WebP gives PNG, which is accepted too
  if (!blob) throw new Error('This browser could not save the picture. Try a smaller photo.')
  return { blob, width: w, height: h }
}
