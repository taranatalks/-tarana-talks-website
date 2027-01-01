/**
 * Smaller copies of every picture, made when the site is built (scripts/make-images.mjs).
 * A phone downloads the copy that fits its screen. A picture added since the last build has none yet and shows as it is.
 */
import { asset } from './links.js'

let copies = {}
export const setCopies = (map) => { copies = map || {} }
/**
 * Decoration on a phone with a very dense screen (3 dots for each point) looks the same from a copy three quarters
 * as wide, at about half the data. Covers and photographs of people always get the full detail.
 */
const lighter = (sizes) => [...sizes.split(/,\s*(?![^(]*\))/).map((s) => {
  const [, when, width] = s.match(/^(\(.*?\))?\s*(.+)$/)
  return `(min-resolution: 2.6dppx)${when ? ` and ${when}` : ''} calc(${width} * 0.75)`
}), sizes].join(', ')

/** The attributes of an <img>. `sizes`: how wide it is shown, in the browser's own notation. */
export function pic(src, sizes) {
  const has = copies[src]
  if (has && sizes && src.startsWith('/assets/scene/')) sizes = lighter(sizes)
  // Set by the small script in index.html when this browser turned out not to know the format of the copies.
  if (!has || (typeof window !== 'undefined' && window.ttPlain)) return { src: asset(src) }
  return { srcSet: has.w.map((w) => `${asset(`/assets/m/${has.n}-${w}.avif`)} ${w}w`).join(', '), sizes, src: asset(src) }
}
