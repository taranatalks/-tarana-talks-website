/**
 * Lifts a signature off its paper. Every stroke keeps its own shape, thickness and darkness: put back on white,
 * the result looks the same as the photo, without the paper's shadows, folds and specks. Nothing is redrawn.
 * `d` is RGBA data. Returns the same, cut to the signature, or null when there is none.
 */
export function liftInk(d, w, h) {
  const n = w * h, light = new Float32Array(n)
  for (let i = 0; i < n; i++) { const a = d[i * 4 + 3] / 255; light[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) * a + 255 * (1 - a) }
  // The paper's own brightness around each point: the average of what is near it and not ink.
  const r = Math.max(8, Math.round(Math.max(w, h) / 45))
  const sum = new Float64Array((w + 1) * (h + 1)), count = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) for (let x = 0, s = 0, c = 0; x < w; x++) {
    const v = light[y * w + x]
    if (v > 150) { s += v; c++ }
    sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + s
    count[(y + 1) * (w + 1) + x + 1] = count[y * (w + 1) + x + 1] + c
  }
  const box = (t, x, y) => { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1); return t[y1 * (w + 1) + x1] - t[y0 * (w + 1) + x1] - t[y1 * (w + 1) + x0] + t[y0 * (w + 1) + x0] }
  const ink = new Float32Array(n) // 0 is paper, 1 is black
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = box(count, x, y), paper = c ? box(sum, x, y) / c : 255; ink[y * w + x] = Math.max(0, 1 - light[y * w + x] / paper) }
  // Joined-up marks. A faint one counts only when it touches a dark stroke, so the thin end of a line stays and a fold in the paper goes.
  const LOW = 0.08, HIGH = 0.45
  const group = new Int32Array(n), groups = [null], stack = []
  for (let s = 0; s < n; s++) {
    if (group[s] || ink[s] < LOW) continue
    const g = { id: groups.length, size: 0, dark: 0, x0: w, x1: 0, y0: h, y1: 0 }
    groups.push(g); group[s] = g.id; stack.push(s)
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p - x) / w
      g.size++; if (ink[p] > HIGH) g.dark++
      if (x < g.x0) g.x0 = x; if (x > g.x1) g.x1 = x; if (y < g.y0) g.y0 = y; if (y > g.y1) g.y1 = y
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy, q = b * w + a; if (a >= 0 && b >= 0 && a < w && b < h && !group[q] && ink[q] >= LOW) { group[q] = g.id; stack.push(q) } }
    }
  }
  const edge = (g) => g.x0 <= 2 || g.y0 <= 2 || g.x1 >= w - 3 || g.y1 >= h - 3 // the rim of the photo
  const main = groups.slice(1).filter((g) => g.dark && !edge(g)).sort((a, b) => b.dark - a.dark)[0] || groups.slice(1).sort((a, b) => b.dark - a.dark)[0]
  if (!main?.dark) return null
  // Separate letters and dots belong too, when they are as dark as the rest and inside or beside it.
  const near = Math.max(w, h) * 0.06
  const keep = new Set(groups.slice(1).filter((g) => g === main || (!edge(g) && g.dark >= 4 && g.dark / g.size > 0.12 && g.x0 < main.x1 + near && g.x1 > main.x0 - near && g.y0 < main.y1 + near && g.y1 > main.y0 - near)).map((g) => g.id))
  let x0 = w, x1 = 0, y0 = h, y1 = 0, most = 0
  for (const g of groups.slice(1)) if (keep.has(g.id)) { x0 = Math.min(x0, g.x0); x1 = Math.max(x1, g.x1); y0 = Math.min(y0, g.y0); y1 = Math.max(y1, g.y1) }
  for (let i = 0; i < n; i++) if (keep.has(group[i])) most = Math.max(most, ink[i])
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2)
  // The pen's own colour, taken from its darkest parts.
  const pen = [0, 0, 0]; let p = 0, full = 0
  for (let i = 0; i < n; i++) if (keep.has(group[i]) && ink[i] > most * 0.85) { pen[0] += d[i * 4]; pen[1] += d[i * 4 + 1]; pen[2] += d[i * 4 + 2]; full += ink[i]; p++ }
  const W = x1 - x0 + 1, H = y1 - y0 + 1, out = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = (y + y0) * w + x + x0, o = (y * W + x) * 4
    let on = keep.has(group[s]) // and the soft edge of a stroke
    for (let dy = -1; dy <= 1 && !on; dy++) for (let dx = -1; dx <= 1 && !on; dx++) { const a = x + x0 + dx, b = y + y0 + dy; if (a >= 0 && b >= 0 && a < w && b < h) on = keep.has(group[b * w + a]) }
    for (let c = 0; c < 3; c++) out[o + c] = pen[c] / p
    out[o + 3] = on ? Math.round(255 * Math.min(1, ink[s] * p / full)) : 0
  }
  return { data: out, width: W, height: H }
}
