/**
 * Where each product stands in the picture of a combo. Works for any number and any mix of upright and wide covers.
 * The stage is 100 wide and 62.5 high. Every product gets about the same area, in the exact shape of its own
 * cover, so nothing is cropped. Returns, in the given order: x, y (its middle), w, h, ry and rz (its turn), z (what is in front), foot (stands lowest).
 */
export const STAGE = { width: 100, height: 62.5 }
const ROOM = { w: 90, h: 46, x: 50, y: 28.5 }
const area = (r) => ({ w: Math.sqrt(r), h: 1 / Math.sqrt(r) })
const sum = (l) => l.reduce((a, b) => a + b, 0)

/** Every way to cut a list into at most `most` neighbouring groups. */
function cuts(list, most) {
  if (!list.length) return [[]]
  if (most === 1) return [[list]]
  return list.flatMap((_, i) => cuts(list.slice(i + 1), most - 1).map((rest) => [list.slice(0, i + 1), ...rest]))
}

/** Tries rows and columns, and keeps the arrangement in which the products can be largest. */
function pack(shapes) {
  const n = shapes.length
  const all = shapes.map((_, i) => i)
  const tall = all.filter((i) => shapes[i] < 1), wide = all.filter((i) => shapes[i] >= 1)
  const half = Math.ceil(tall.length / 2)
  const orders = [[...tall.slice(0, half), ...wide, ...tall.slice(half)], all] // the first: books outside, courses between them
  let best
  for (const order of orders) for (const columns of [false, true]) for (const groups of cuts(order, n > 6 ? 4 : n)) {
    const size = (i) => area(shapes[i])
    const along = columns ? 'h' : 'w', across = columns ? 'w' : 'h' // a column adds up heights, a row adds up widths
    const longest = Math.max(...groups.map((g) => sum(g.map((i) => size(i)[along]))))
    const thick = groups.map((g) => Math.max(...g.map((i) => size(i)[across])))
    const s = Math.min(36, columns ? Math.min(ROOM.w / sum(thick), ROOM.h / longest) : Math.min(ROOM.w / longest, ROOM.h / sum(thick)))
    // Even on both sides looks calmer, so it wins unless the other way is clearly larger.
    const even = groups.every((g, k) => { const o = groups[groups.length - 1 - k]; return g.length === o.length && (columns ? shapes[g[0]] < 1 === shapes[o[0]] < 1 : true) })
    const score = s * (even ? 1.12 : 1)
    if (!best || score > best.score + 0.01) best = { score, s, groups, thick, columns, along }
  }
  const { s, groups, thick, columns, along } = best
  const spots = []
  let before = -sum(thick) / 2
  groups.forEach((g, k) => {
    let at = -sum(g.map((i) => area(shapes[i])[along])) / 2
    g.forEach((i, m) => {
      const long = area(shapes[i])[along]
      const a = (before + thick[k] / 2) * s, b = (at + long / 2) * s
      // A small step up or down between neighbours, so it reads as floating and not as a table.
      const step = (columns ? k : m) % 2 ? 1.6 : -1.2
      spots[i] = { x: ROOM.x + (columns ? a : b), y: ROOM.y + (columns ? b : a) + step, s: s * 1.03 }
      at += long
    })
    before += thick[k]
  })
  return spots
}

export function comboLayout(shapes) {
  const n = shapes.length
  if (!n) return []
  const wide = shapes.filter((r) => r >= 1).length
  let spots
  if (n === 1) spots = [{ x: 50, y: ROOM.y, s: Math.min(46, ROOM.h * Math.sqrt(shapes[0])) }]
  else if (n === 2) {
    // The second one a little lower and in front. Two wide covers stand on a diagonal, so both stay large.
    const s = wide === 2 ? 36 : 35.5
    const [a, b] = shapes.map((r) => area(r).w * s)
    const total = Math.min(a + b - (wide === 2 ? 6 : 0.6), 90)
    const drop = wide === 2 ? 7.5 : 2.2
    spots = [{ x: 50 - total / 2 + a / 2, y: ROOM.y - drop, s: s * 0.97 }, { x: 50 + total / 2 - b / 2, y: ROOM.y + drop, s }]
  } else if (n === 3 && (wide === 0 || wide === 3)) {
    // A triangle: two behind, one in front of them.
    spots = wide ? [{ x: 27.5, y: 18, s: 30.5 }, { x: 72.5, y: 18, s: 30.5 }, { x: 50, y: 40, s: 32 }]
      : [{ x: 24, y: 26.5, s: 31 }, { x: 76, y: 26.5, s: 31 }, { x: 50, y: 30, s: 34 }]
  } else spots = pack(shapes)
  const placed = spots.map((p, i) => {
    const { w, h } = area(shapes[i])
    const side = (p.x - 50) / 50
    return {
      x: p.x, y: p.y, w: w * p.s, h: h * p.s,
      // Turned towards the middle. What is already in the middle turns only a little.
      ry: Math.abs(side) < 0.12 ? (i % 2 ? -13 : 13) : -Math.sign(side) * (20 + Math.abs(side) * 13),
      rz: Math.abs(side) < 0.12 ? (i % 2 ? 1 : -1) : Math.sign(side) * 1.8,
    }
  })
  const depth = [...placed].sort((a, b) => a.y - b.y || Math.abs(b.x - 50) - Math.abs(a.x - 50))
  return placed.map((p) => ({ ...p, z: depth.indexOf(p) + 1,
    foot: !placed.some((q) => q !== p && q.y > p.y + p.h / 3 && Math.abs(q.x - p.x) < (q.w + p.w) / 3) }))
}
