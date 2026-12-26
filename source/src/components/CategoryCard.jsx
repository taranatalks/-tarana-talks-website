import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { pic } from '../utils/images.js'

export default function CategoryCard({ to, title, text, cta, image, tone }) {
  return (
    <Link to={to} className={`category category--${tone}`}>
      <img className="category__art" {...pic(image, '(max-width: 720px) 60vw, 380px')} alt="" width="1100" height="900" loading="lazy" />
      <div className="category__copy">
        <h3>{title}</h3>
        <p>{text}</p>
        <span className="category__cta">{cta}<ArrowUpRight size={18} aria-hidden="true" /></span>
      </div>
    </Link>
  )
}
