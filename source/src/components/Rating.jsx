import Stars from './Stars.jsx'
import { plural } from '../utils/format.js'

/** The average of a product's approved reviews, on its card. Nothing at all while it has none. `small` is one line inside a list. */
export default function Rating({ item, small }) {
  const r = item.rating
  if (!r?.count) return null
  const value = Number(r.average)
  return <span className={`rating ${small ? 'rating--small' : ''}`}><Stars value={value} size={small ? 14 : 17} /><strong>{value.toFixed(1)}</strong><span>{small ? `(${r.count})` : plural(r.count, 'review')}</span></span>
}
