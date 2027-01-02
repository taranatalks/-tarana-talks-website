import { Link } from 'react-router-dom'
import Button from '../components/Button.jsx'
import Price from '../components/Price.jsx'
import Rating from '../components/Rating.jsx'
import ComboCover from '../components/ComboCover.jsx'
import PurchaseButton from '../components/PurchaseButton.jsx'
import { productTypes } from '../content/model.js'
import { relatedTo } from '../content/related.js'
import { useContent } from '../content/ContentProvider.jsx'

/** One product on a card of its own. Works for every type: the picture is drawn from its cover, whole, as a book, a screen or a combo. */
export function FeatureCard({ entry }) {
  const { item, type, title, kind, to, buy, price } = entry
  const label = productTypes[type].buy
  const facts = [kind, item.category, type === 'combos' && `${item.items.length} products`].filter(Boolean)
  return (
    <article className="card one">
      <Link to={to} className="card__media one__media" tabIndex={-1} aria-hidden="true">
        <ComboCover item={type === 'combos' ? item : { items: [item] }} />
      </Link>
      <div className="card__body">
        <p className="card__meta one__meta">{facts.map((f) => <span key={f}>{f}</span>)}</p>
        <h3><Link to={to}>{title}</Link></h3>
        <Rating item={item} />
        {item.description && <p className="card__text">{item.description}</p>}
        <div className="one__foot" data-buy>
          <Price item={price} />
          <div className="btn-row">
            {buy ? <PurchaseButton item={buy} aria-label={`${label}: ${title}`}>{label}</PurchaseButton>
              : <Button to={to} variant="accent" aria-label={`Choose a batch: ${title}`}>Choose a batch</Button>}
            <Button to={to} variant="outline" aria-label={`See details: ${title}`}>See details</Button>
          </div>
        </div>
      </div>
    </article>
  )
}

/** The section on a product page. It shows exactly the product chosen in the dashboard, and nothing at all without one. */
export default function RelatedProduct({ item, batch }) {
  const content = useContent()
  const entry = relatedTo(content, item, batch)
  if (!entry) return null
  return (
    <section className="section related" aria-labelledby="related-title">
      <div className="container">
        <h2 id="related-title">Related {productTypes[entry.type].noun}</h2>
        <FeatureCard entry={entry} />
      </div>
    </section>
  )
}
