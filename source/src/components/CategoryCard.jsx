import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { asset } from '../utils/links.js'

export default function CategoryCard({ to, title, text, cta, image, tone }) {
  return (
    <Link to={to} className={`category category--${tone}`}>
      <img className="category__art" src={asset(image)} alt="" width="1100" height="900" loading="lazy" />
      <div className="category__copy">
        <h3>{title}</h3>
        <p>{text}</p>
        <span className="category__cta">{cta}<ArrowUpRight size={18} aria-hidden="true" /></span>
      </div>
    </Link>
  )
}
