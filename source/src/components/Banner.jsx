import { useRef, useState } from 'react'
import CoverImage from './CoverImage.jsx'
import { pic } from '../utils/images.js'
import { bannerOf } from '../utils/banner.js'
import { useLive, useParallax } from '../hooks/useMotion.js'

/** The brand's own 3D notes. Each sits half behind the banner. `from`: which way it comes out, so it can slip back again. */
const bits = {
  courses: [
    { art: 'v2-note', left: 77, top: -9, width: 9, turn: 10, from: [-10, 34] },
    { art: 'v2-small', left: -2.5, top: 47, width: 8.5, turn: -22, from: [38, -6] },
    { art: 'partner-note', left: 92, top: 74, width: 5.5, turn: 16, from: [-44, -12], extra: true },
    { art: 'v2-dot', left: 98.5, top: 24, width: 2.3, turn: 0, from: [-90, 20], extra: true },
  ],
  liveClasses: [
    { art: 'v2-small', left: 13, top: -8, width: 8.5, turn: -12, from: [12, 34] },
    { art: 'v2-note', left: 93, top: 30, width: 8.5, turn: 20, from: [-40, 6] },
    { art: 'partner-note', left: 1.5, top: 70, width: 5, turn: -18, from: [46, -10], extra: true },
    { art: 'v2-gold', left: 82, top: -2.5, width: 3, turn: 0, from: [-20, 90], extra: true },
  ],
}

/** Courses: the five lines of a music staff flow past behind the banner. */
const Staff = () => (
  <svg className="banner__staff" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
    {[0, 1, 2, 3, 4].map((n) => <path key={n} style={{ '--n': n }} vectorEffect="non-scaling-stroke" d={`M-60 ${430 + n * 17}C120 ${300 + n * 22} 250 ${520 + n * 10} 500 ${330 + n * 16}S860 ${20 + n * 24} 1060 ${128 + n * 15}`} />)}
  </svg>
)
/** Live classes: soft rings of sound spread out from behind the banner. */
const Rings = () => <>{[1, 2, 3].map((n) => <span className={`banner__ring banner__ring--${n}`} key={n} aria-hidden="true" />)}</>

/**
 * The large picture on a course or live class page. The whole image is shown in its own shape
 * with room around it, and light, sound and a few notes come from behind it. It never crops,
 * unless "Fill the frame" is chosen in the dashboard.
 *
 * item     the course, class or batch the image belongs to
 * kind     courses | liveClasses: what appears behind
 * ratio    the frame used by "Fill the frame"
 * video    (image) => a player that takes the image as its cover
 */
export default function Banner({ item, kind = 'courses', alt = '', ratio = 1.6, video }) {
  const ref = useRef(null)
  const [seen, setSeen] = useState(null) // for an image saved without its size
  useLive(ref)
  useParallax(ref)
  const { fit, scale, x, y } = bannerOf(item)
  const own = item.imageWidth && item.imageHeight ? item.imageWidth / item.imageHeight : seen?.src === item.image ? seen.shape : null
  const shape = !item.image || fit === 'cover' || !own ? ratio : own
  // The space follows the image, within limits, so very wide or upright images still sit well on the page.
  const stage = fit === 'cover' || !item.image ? ratio : Math.min(2.2, Math.max(1.3, shape))
  const width = scale * Math.min(1, shape / stage)
  const picture = !item.image ? <CoverImage item={item} ratio={shape} />
    : <img {...pic(item.image, '(max-width: 900px) 94vw, 720px')} alt={alt} loading="eager" fetchPriority="high" style={{ objectFit: fit, objectPosition: `${x}% ${y}%` }}
        onLoad={(e) => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; if (!own && w && h) setSeen({ src: item.image, shape: w / h }) }} />
  const behind = (
    <div className="banner__behind" aria-hidden="true">
      <span className="banner__glow" />
      {kind === 'courses' ? <Staff /> : <Rings />}
      {bits[kind].map((b, i) => (
        <span key={b.art} className={`banner__bit ${b.extra ? 'banner__bit--extra' : ''}`} style={{ left: `${b.left}%`, top: `${b.top}%`, width: `${b.width}%`, '--turn': `${b.turn}deg`, '--fx': `${b.from[0]}%`, '--fy': `${b.from[1]}%`, '--i': i, '--depth': 9 - i * 2 }}>
          <img {...pic(`/assets/scene/${b.art}.webp`, `${Math.ceil(b.width)}vw`)} alt="" loading="lazy" decoding="async" />
        </span>
      ))}
    </div>
  )
  return (
    <div className={`banner ${video ? 'banner--video' : ''}`} ref={ref} style={{ '--stage': stage }}>
      {video
        ? <div className="banner__piece" style={{ width: `${scale}%` }}>{behind}{video(<CoverImage item={item} alt={alt} eager />)}</div>
        : <div className="banner__piece" style={{ width: `${width}%`, left: `${x}%`, top: `${y}%`, translate: `-${x}% -${y}%` }}>{behind}<span className="banner__frame" style={{ aspectRatio: shape }}>{picture}</span></div>}
    </div>
  )
}
