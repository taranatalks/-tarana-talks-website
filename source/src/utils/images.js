/**
 * Smaller copies of every picture, made when the site is built (scripts/make-images.mjs).
 * A phone downloads the copy that fits its screen. A picture added since the last build has none yet and shows as it is.
 */
import { asset } from './links.js'

let copies = {}
export const setCopies = (map) => { copies = map || {} }
/** The attributes of an <img>. `sizes`: how wide it is shown, in the browser's own notation. */
export function pic(src, sizes) {
  const has = copies[src]
  if (!has) return { src: asset(src) }
  return { srcSet: [...has.w.map((w) => `${asset(`/assets/m/${has.n}-${w}.webp`)} ${w}w`), `${asset(src)} ${has.full}w`].join(', '), sizes, src: asset(src) }
}
