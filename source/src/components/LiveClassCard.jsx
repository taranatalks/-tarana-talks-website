import { Link } from 'react-router-dom'
import Button from './Button.jsx'
import Price, { SampleTag } from './Price.jsx'
import CoverImage from './CoverImage.jsx'
import { scheduleText } from '../content/resolve.js'
import { plural } from '../utils/format.js'

export const classLabel = (item) => (item.classType === 'Workshop' ? 'Workshop' : `${item.classType || 'Live'} class`)

/** `wide` lays the card out horizontally on large screens. */
export default function LiveClassCard({ item, wide, cta = 'Explore Class' }) {
  const to = `/live-classes/${item.slug}`
  return (
    <article className={`card card--class ${wide ? 'card--wide' : ''}`}>
      <Link to={to} className="card__media" tabIndex={-1} aria-hidden="true">
        <CoverImage item={item} />
      </Link>
      <div className="card__body">
        <p className="card__meta"><span>{classLabel(item)}</span>{item.category && <span>{item.category}</span>}</p>
        <h3><Link to={to}>{item.title}</Link></h3>
        {item.person && <p className="card__by">with {item.person.name}</p>}
        <p className="card__text">{item.description}</p>
        <dl className="card__facts">
          <div>
            <dt>Schedule</dt>
            <dd>{item.batches.length > 1 ? `${plural(item.batches.length, 'batch', 'batches')} to choose from` : scheduleText(item.batches[0])} {item.placeholders?.includes('schedule') && <SampleTag />}</dd>
          </div>
          {item.level && <div><dt>Level</dt><dd>{item.level}</dd></div>}
        </dl>
        <div className="card__foot">
          <Price item={item} />
          <Button to={to} variant={wide ? 'primary' : 'outline'} size={wide ? undefined : 'sm'} aria-label={`${cta}: ${item.title}`}>{cta}</Button>
        </div>
      </div>
    </article>
  )
}
