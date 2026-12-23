import { useEffect, useRef } from 'react'
import { formatPrice, unitLabel } from '../utils/format.js'
import { useSecond } from '../utils/clock.js'

const two = (n) => String(n).padStart(2, '0')
const endText = (iso) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(iso))

/** Counts down to the end set in the dashboard. Shows nothing once that moment has passed. */
export function Countdown({ until, small }) {
  const left = Math.floor((Date.parse(until) - useSecond()) / 1000)
  const pulse = useRef(null)
  useEffect(() => { pulse.current?.classList.toggle('is-soon', left < 3600) }, [left < 3600]) // eslint-disable-line
  if (!(left > 0)) return null
  const days = Math.floor(left / 86400)
  const parts = [[Math.floor(left / 3600) % 24, 'hrs'], [Math.floor(left / 60) % 60, 'min'], [left % 60, 'sec']]
  if (days) parts.unshift([days, days === 1 ? 'day' : 'days'])
  return (
    <span className={`countdown ${small ? 'countdown--small' : ''}`} ref={pulse} role="timer" aria-label={`Offer ends ${endText(until)}, India time`}>
      <span className="countdown__label">Offer ends in</span>
      <span className="countdown__time" aria-hidden="true">
        {small ? <b>{days > 0 && `${days}d `}{parts.slice(-3).map(([n]) => two(n)).join(':')}</b>
          : parts.map(([n, unit]) => <span key={unit}><b>{two(n)}</b><small>{unit}</small></span>)}
      </span>
    </span>
  )
}

/** The current price. The original is crossed out only while a real offer is running. */
export default function Price({ item, large, timer = true }) {
  return (
    <div className={`price ${large ? 'price--large' : ''} ${item.offer ? 'price--offer' : ''}`}>
      <p className="price__line">
        {item.priceFrom && item.price != null && <span>From</span>}
        {item.offer && <span className="price__was"><span className="visually-hidden">Original price </span><s>{formatPrice(item.originalPrice, item.currency)}</s></span>}
        <strong className={item.price == null ? 'price__pending' : undefined}>{item.offer && <span className="visually-hidden">Offer price </span>}{item.price == null ? 'Price to be announced' : formatPrice(item.price, item.currency)}</strong>
        {item.price != null && item.priceUnit && <span>{unitLabel(item.priceUnit)}</span>}
      </p>
      {timer && item.offer?.timer && <Countdown until={item.offer.until} small={!large} />}
    </div>
  )
}
