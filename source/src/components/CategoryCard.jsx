import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { pic } from '../utils/images.js'

/** Five stave lines that run on from one card to the next, each from where the last one left off. */
const wave = (i, n) => { const y = 34 + i * 13, a = [16, -14, 15][n]; return `M0 ${y} C 90 ${y - a * 1.6} 150 ${y - a * 1.6} 200 ${y} S 320 ${y + a * 1.6} 400 ${y}` }

/** One of the three ways to learn. The artwork stands on the card and rises above its edge. */
export default function CategoryCard({ to, way, title, text, cta, image, tone, place = 0 }) {
  return (
    <Link to={to} className={`category category--${tone}`}>
      <svg className="category__stave" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <path key={i} d={wave(i, place)} vectorEffect="non-scaling-stroke" />)}</svg>
      <img className="category__art" {...pic(image, '(max-width: 720px) 60vw, 380px')} alt="" width="1100" height="900" loading="lazy" fetchPriority="low" />
      <div className="category__copy">
        <p className="category__way">{way}</p>
        <h3>{title}</h3>
        <p>{text}</p>
        <span className="category__cta"><span>{cta}</span><i aria-hidden="true"><ArrowUpRight size={20} /></i></span>
      </div>
    </Link>
  )
}
