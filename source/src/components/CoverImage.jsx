import { asset } from '../utils/links.js'

/**
 * Shows an uploaded image in a fixed frame without stretching it.
 * `coverFit: 'contain'` (chosen in the dashboard) shows the whole image instead of filling the frame.
 */
export default function CoverImage({ item, src = item?.image, alt = '', ratio, eager, className = '' }) {
  if (!src) {
    return (
      <span className={`cover cover--empty ${className}`} style={{ aspectRatio: ratio }} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <img src={asset('/assets/logo/mark-color.svg')} alt="" />
      </span>
    )
  }
  return (
    <img className={`cover ${item?.coverFit === 'contain' ? 'cover--contain' : ''} ${className}`} style={{ aspectRatio: ratio }}
      src={asset(src)} alt={alt} loading={eager ? 'eager' : 'lazy'} />
  )
}
