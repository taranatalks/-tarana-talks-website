import { Star } from 'lucide-react'

/** Five stars, filled to the nearest tenth. */
export default function Stars({ value, size = 18, label }) {
  const row = (filled) => [1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} strokeWidth={1.6} fill={filled ? 'currentColor' : 'none'} />)
  return (
    <span className="stars" role="img" aria-label={label || `${value} out of 5 stars`}>
      <span className="stars__empty">{row(false)}</span>
      <span className="stars__full" style={{ width: `${(value / 5) * 100}%` }}>{row(true)}</span>
    </span>
  )
}
