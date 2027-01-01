import { useRef } from 'react'
import CoverImage from './CoverImage.jsx'
import { useLive } from '../hooks/useMotion.js'

export const Mote = ({ n }) => (
  <svg className={`stage3d__mote stage3d__mote--${n}`} viewBox="0 0 20 28" aria-hidden="true">
    <path d={n === 2 ? 'M6 24a4 3 0 1 1 1.4-2.3V4l9-2v17a4 3 0 1 1-1.4-2.3V6.4L7.4 8' : 'M7 24a4.4 3.3 0 1 1 1.6-2.6V2c1 4 6.6 4.600 5.600 11C13.600 9.800 10.800 9 8.600 8.600'} />
  </svg>
)

/**
 * Any flat cover, shown as a real book floating above the ground: soft shadow, a little
 * golden light from below, and faint notes rising. Only movement and fading are animated,
 * and only while it is on screen.
 */
export default function Book3D({ book, size = 'md', eager, tilt = 'left', sizes = size === 'lg' ? '(max-width: 900px) clamp(150px, 40vw, 240px), 300px' : '(max-width: 900px) 160px, 172px' }) {
  const ref = useRef(null)
  useLive(ref)
  const turn = (e) => {
    const box = ref.current.getBoundingClientRect()
    ref.current.style.setProperty('--ry', `${(((e.clientX - box.left) / box.width - 0.5) * 22).toFixed(1)}deg`)
    ref.current.style.setProperty('--rx', `${((0.5 - (e.clientY - box.top) / box.height) * 12).toFixed(1)}deg`)
  }
  const rest = () => { ref.current?.style.removeProperty('--ry'); ref.current?.style.removeProperty('--rx') }
  const cover = <CoverImage className="book__cover" item={book} alt={`Cover of ${book.title}`} ratio="3 / 4" eager={eager} sizes={sizes} />
  return (
    <div className={`stage3d stage3d--${size}`} ref={ref} onPointerMove={turn} onPointerLeave={rest} onPointerCancel={rest} style={{ '--spine': book.spineColor || '#33264a' }}>
      <span className="stage3d__glow" aria-hidden="true" />
      <Mote n={1} /><Mote n={2} /><Mote n={3} />
      <span className="stage3d__shadow" aria-hidden="true" />
      {/* "Flat image" in the dashboard shows the uploaded cover exactly as it is. */}
      <div className={`stage3d__float book book--${tilt} ${book.coverStyle === 'flat' ? 'book--flat' : ''}`}>
        <div className="book__body">
          {cover}
          {book.coverStyle !== 'flat' && <><span className="book__spine" aria-hidden="true" /><span className="book__pages" aria-hidden="true" /><span className="book__back" aria-hidden="true" /></>}
        </div>
      </div>
    </div>
  )
}
