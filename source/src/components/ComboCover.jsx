import { useRef } from 'react'
import { Mote } from './Book3D.jsx'
import { comboLayout, STAGE } from '../content/comboLayout.js'
import { pic } from '../utils/images.js'
import { asset } from '../utils/links.js'
import { useLive, useParallax } from '../hooks/useMotion.js'

const shapeOf = (i) => {
  const own = i.image && i.imageWidth && i.imageHeight ? i.imageWidth / i.imageHeight : i.type === 'ebooks' ? 3 / 4 : 16 / 9
  return Math.min(2.2, Math.max(0.55, own))
}

/**
 * The picture of a combo, made from its products: every eBook as a real book and every course as a slim screen,
 * floating over golden light. Nothing is uploaded or stored. It reads the products' own covers, so a new cover
 * on a product shows here at once. The arrangement comes from content/comboLayout.js.
 *
 * open     without its own background, for a page that already has one
 * frame    how wide the whole picture is: percent of a phone's screen, and pixels on larger ones
 */
export default function ComboCover({ item, alt = '', eager, open, frame = [92, 610] }) {
  const ref = useRef(null)
  useLive(ref)
  useParallax(ref)
  const list = item.items
  const spots = comboLayout(list.map(shapeOf))
  const ground = Math.min(59.5, Math.max(0, ...spots.map((p) => p.y + p.h / 2)) + 4.5)
  return (
    <span ref={ref} className={`c3 ${open ? 'c3--open' : ''}`} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} style={{ '--ground': `${(ground / STAGE.height) * 100}%` }}>
      <span className="c3__haze" /><span className="c3__light" /><span className="c3__pool" />
      <Mote n={1} /><Mote n={2} /><Mote n={3} />
      {spots.map((p, i) => p.foot && <span key={list[i].id} className="c3__shadow" style={{ left: `${p.x}%`, width: `${p.w * 1.12}%`, '--i': i }} />)}
      {list.map((product, i) => {
        const p = spots[i]
        const book = product.type === 'ebooks'
        return (
          <span key={product.id} className={`c3__item ${book ? 'c3__item--book' : 'c3__item--screen'}`}
            style={{ left: `${p.x}%`, top: `${(p.y / STAGE.height) * 100}%`, width: `${p.w}%`, aspectRatio: `${p.w} / ${p.h}`, zIndex: p.z, '--i': i, '--w': p.w, '--ry': `${p.ry.toFixed(1)}deg`, '--rz': `${p.rz}deg`, '--spine': (book && product.spineColor) || '#33264a' }}>
            <span className="c3__float"><span className="c3__body">
              <span className="c3__back" /><span className="c3__side c3__side--left" /><span className="c3__side c3__side--right" />
              <span className="c3__front">
                {product.image ? <img {...pic(product.image, `(max-width: 900px) ${Math.ceil(p.w * frame[0] / 100)}vw, ${Math.ceil(p.w * frame[1] / 100)}px`)} alt="" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} />
                  : <span className="c3__blank"><img src={asset('/assets/logo/mark-color.svg')} alt="" /><b>{product.title}</b></span>}
              </span>
            </span></span>
          </span>
        )
      })}
    </span>
  )
}
