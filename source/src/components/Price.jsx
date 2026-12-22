import { site } from '../data/site.js'
import { formatPrice, unitLabel } from '../utils/format.js'

export function SampleTag({ children = 'Sample' }) {
  return site.showSampleLabels ? <span className="sample-tag">{children}</span> : null
}

export default function Price({ item, large }) {
  return (
    <p className={`price ${large ? 'price--large' : ''}`}>
      {item.priceFrom && item.price != null && <span>From</span>}
      <strong className={item.price == null ? 'price__pending' : undefined}>{item.price == null ? 'Price to be announced' : formatPrice(item.price, item.currency)}</strong>
      {item.originalPrice > item.price && item.price != null && <span><span className="visually-hidden">Original price </span><s>{formatPrice(item.originalPrice, item.currency)}</s></span>}
      {item.price != null && item.priceUnit && <span>{unitLabel(item.priceUnit)}</span>}
      {item.placeholders?.includes('price') && <SampleTag>Sample price</SampleTag>}
    </p>
  )
}

/** One honest line on detail pages that says which details are still placeholders. */
export function SampleNote({ item }) {
  if (!site.showSampleLabels || !item.placeholders?.length) return null
  const list = new Intl.ListFormat('en', { type: 'conjunction' }).format(item.placeholders)
  return <p className="sample-note">Sample content on this page: {list}. Final details will be confirmed before launch.</p>
}
