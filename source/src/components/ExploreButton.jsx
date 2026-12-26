import { Link } from 'react-router-dom'
import { ArrowDown } from 'lucide-react'

/**
 * The first button on the homepage. A small golden note floats beside the words, light passes over it now and then,
 * and the arrow points down to the section it opens. It moves only while the opening is on screen, and never holds up the tap.
 */
export default function ExploreButton({ to, children }) {
  return (
    <Link to={to} className="btn btn--primary btn--explore">
      <span className="btn__sweep" aria-hidden="true" />
      <svg className="btn__note" viewBox="0 0 20 28" width="15" height="21" aria-hidden="true"><path d="M7 24a4.400 3.300 0 1 1 1.600-2.600V2c1 4 6.600 4.600 5.600 11C13.600 9.800 10.800 9 8.600 8.600" /></svg>
      <span>{children}</span>
      <ArrowDown className="btn__arrow" size={18} strokeWidth={2.2} aria-hidden="true" />
    </Link>
  )
}
