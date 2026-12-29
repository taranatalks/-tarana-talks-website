import { useEffect, useRef } from 'react'
import { formatPrice, unitLabel } from '../utils/format.js'
import { useSecond } from '../utils/clock.js'

const two = (n) => String(n).padStart(2, '0')
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
/** 4 Jan 2027, 1:35 am, in India time (UTC+5:30). By hand, because the browser's own way is slow to start on a phone. */
const endText = (iso) => {
  const d = new Date(Date.parse(iso) + 198e5), h = d.getUTCHours()
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${h % 12 || 12}:${two(d.getUTCMinutes())} ${h < 12 ? 'am' : 'pm'}`
}

/** Counts down to the end set in the dashboard. Shows nothing once that moment has passed. */
export function Countdown({ until, small, repeats }) {
  const left = Math.floor((Date.parse(until) - useSecond()) / 1000)
  const pulse = useRef(null)
  useEffect(() => { pulse.current?.classList.toggle('is-soon', !repeats && left < 3600) }, [left < 3600, repeats]) // eslint-disable-line
  if (!(left > 0)) return null
  const days = Math.floor(left / 86400)
  const parts = [[Math.floor(left / 3600) % 24, 'hrs'], [Math.floor(left / 60) % 60, 'min'], [left % 60, 'sec']]
  if (days) parts.unshift([days, days === 1 ? 'day' : 'days'])
  return (
    <span className={`countdown ${small ? 'countdown--small' : ''}`} ref={pulse} role="timer" aria-label={`Offer ${repeats ? 'renews' : 'ends'} ${endText(until)}, India time`}>
      <span className="countdown__label">{repeats ? 'Offer renews in' : 'Offer ends in'}</span>
      <span className="countdown__time" aria-hidden="true">
        {small ? <b>{days > 0 && `${days}d `}{parts.slice(-3).map(([n]) => two(n)).join(':')}</b>
          : parts.map(([n, unit]) => <span key={unit}><b>{two(n)}</b><small>{unit}</small></span>)}
      </span>
    </span>
  )
}

/** The current price. The original, the saving and the label appear only while a real offer runs. */
export default function Price({ item, large, bar }) {
  const { offer } = item
  return (
    <div className={`price ${(item.offerOn && !item.offerLoop) || (item.type === 'combos' && item.endsAt) ? 'price--timed' : ''} ${large ? 'price--large' : ''} ${offer ? 'price--offer' : ''}`}>
      {offer && !bar && <p className="price__label">{offer.label}</p>}
      <p className="price__line">
        {item.priceFrom && item.price != null && <span>From</span>}
        {offer && <span className="price__was"><span className="visually-hidden">Original price </span><s>{formatPrice(item.originalPrice, item.currency)}</s></span>}
        <strong className={item.price == null ? 'price__pending' : undefined}>{offer && <span className="visually-hidden">Offer price </span>}{item.price == null ? 'Price to be announced' : formatPrice(item.price, item.currency)}</strong>
        {item.price != null && item.priceUnit && <span>{unitLabel(item.priceUnit)}</span>}
        {item.saved > 0 ? <span className="price__save">You save {formatPrice(item.saved, item.currency)}{offer?.percent > 0 && ` (${offer.percent}%)`}</span> : offer?.percent > 0 && <span className="price__save">{large ? `You save ${offer.percent}%` : `${offer.percent}% off`}</span>}
      </p>
      {offer?.timer && <Countdown until={offer.until} small={!large} repeats={offer.repeats} />}
      {large && offer?.note && <p className="price__note">{offer.note}</p>}
    </div>
  )
}
