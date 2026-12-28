import { pic } from '../utils/images.js'
import { asset } from '../utils/links.js'
import { bannerOf } from '../utils/banner.js'

/**
 * Shows an uploaded image in a fixed frame without stretching it.
 * Courses, classes and batches show the whole image unless "Fill the frame" is chosen in the dashboard.
 * eBook covers fill their frame unless `coverFit` is 'contain'. The large banner on a page is Banner.jsx.
 */
export default function CoverImage({ item, src = item?.image, alt = '', ratio, eager, sizes = '(max-width: 720px) 92vw, 560px', className = '' }) {
  if (!src) {
    return (
      <span className={`cover cover--empty ${className}`} style={{ aspectRatio: ratio }} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <img src={asset('/assets/logo/mark-color.svg')} alt="" />
      </span>
    )
  }
  const banner = item && ['courses', 'liveClasses', 'combos'].includes(item.type) || item?.classId ? bannerOf(item) : null
  if (banner?.fit === 'contain') {
    return (
      <span className={`cover cover--whole ${className}`} style={{ aspectRatio: ratio }}>
        <img className="cover__wash" {...pic(src, '1px')} alt="" aria-hidden="true" loading={eager ? 'eager' : 'lazy'} />
        <img className="cover__image" fetchPriority={eager ? 'high' : undefined} {...pic(src, sizes)} alt={alt} loading={eager ? 'eager' : 'lazy'} />
      </span>
    )
  }
  return (
    <img className={`cover ${item?.coverFit === 'contain' ? 'cover--contain' : ''} ${className}`} style={{ aspectRatio: ratio, objectPosition: banner ? `${banner.x}% ${banner.y}%` : undefined }}
      {...pic(src, sizes)} fetchPriority={eager ? 'high' : undefined} alt={alt} loading={eager ? 'eager' : 'lazy'} />
  )
}
