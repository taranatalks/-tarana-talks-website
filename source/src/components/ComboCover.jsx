import CoverImage from './CoverImage.jsx'
import { pic } from '../utils/images.js'

/** The combo's own picture. Without one, the covers of its products side by side. */
export default function ComboCover({ item, alt = '', eager, sizes }) {
  if (item.image || !item.items.some((i) => i.image)) return <CoverImage item={item} alt={alt} eager={eager} sizes={sizes} />
  const list = item.items.filter((i) => i.image).slice(0, 4)
  return (
    <span className={`cover combo-fan combo-fan--${list.length}`} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
      {list.map((i) => <img key={i.id} className={`combo-fan__${i.type}`} {...pic(i.image, '(max-width: 720px) 40vw, 240px')} alt="" loading={eager ? 'eager' : 'lazy'} />)}
    </span>
  )
}
