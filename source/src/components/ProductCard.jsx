import { Link } from 'react-router-dom'
import Book3D from './Book3D.jsx'
import Button from './Button.jsx'
import Price from './Price.jsx'
import Rating from './Rating.jsx'

export default function ProductCard({ item }) {
  const to = `/ebooks/${item.slug}`
  return (
    <article className="card card--product">
      <Link to={to} className="card__media card__media--book" tabIndex={-1} aria-hidden="true">
        <Book3D book={item} />
      </Link>
      <div className="card__body">
        <h3><Link to={to}>{item.title}</Link></h3>
        <Rating item={item} />
        <p className="card__text">{item.description}</p>
        <p className="card__meta">{item.category && <span>{item.category}</span>}{item.level && <span>{item.level}</span>}</p>
        <div className="card__foot">
          <Price item={item} />
          <Button to={to} variant="outline" size="sm" aria-label={`Explore ${item.title}`}>Explore eBook</Button>
        </div>
      </div>
    </article>
  )
}
