import { Link } from 'react-router-dom'
import Button from './Button.jsx'
import Price from './Price.jsx'
import Rating from './Rating.jsx'
import CoverImage from './CoverImage.jsx'

export default function CourseCard({ item }) {
  const to = `/courses/${item.slug}`
  return (
    <article className="card">
      <Link to={to} className="card__media" tabIndex={-1} aria-hidden="true">
        <CoverImage item={item} />
      </Link>
      <div className="card__body">
        <h3><Link to={to}>{item.title}</Link></h3>
        <Rating item={item} />
        {item.person && <p className="card__by">with {item.person.name}</p>}
        <p className="card__text">{item.description}</p>
        <p className="card__meta">{item.level && <span className="level" data-level={item.level}>{item.level}</span>}{item.category && <span>{item.category}</span>}</p>
        <div className="card__foot">
          <Price item={item} />
          <Button to={to} variant="outline" size="sm" aria-label={`Explore course: ${item.title}`}>Explore Course</Button>
        </div>
      </div>
    </article>
  )
}
