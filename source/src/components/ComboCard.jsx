import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import Button from './Button.jsx'
import Price from './Price.jsx'
import Rating from './Rating.jsx'
import ComboCover from './ComboCover.jsx'
import PurchaseButton from './PurchaseButton.jsx'

export default function ComboCard({ item }) {
  const to = `/combos/${item.slug}`
  return (
    <article className="card card--combo">
      <Link to={to} className="card__media" tabIndex={-1} aria-hidden="true">
        <ComboCover item={item} />
      </Link>
      <div className="card__body">
        <h3><Link to={to}>{item.title}</Link></h3>
        {item.description && <p className="card__text">{item.description}</p>}
        <p className="combo-includes__title">Includes {item.items.length} products</p>
        <ul className="combo-includes">{item.items.map((i) => <li key={i.id}><Check size={17} strokeWidth={2.5} aria-hidden="true" /><span>{i.title} <Rating item={i} small /></span></li>)}</ul>
        <div className="card__foot">
          <Price item={item} />
          <div className="btn-row">
            <Button to={to} variant="outline" size="sm" aria-label={`Explore combo: ${item.title}`}>Explore Combo</Button>
            <PurchaseButton item={item} size="sm" aria-label={`Buy combo: ${item.title}`}>Buy Combo</PurchaseButton>
          </div>
        </div>
      </div>
    </article>
  )
}
