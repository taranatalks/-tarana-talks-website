import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Link } from 'react-router-dom'
import Button from './Button.jsx'
import { adState, chooseAds, onAdState } from '../utils/meta.js'
import { store } from '../utils/shop.js'

let show = () => {}
export const useAdState = () => {
  const [state, set] = useState(adState)
  useEffect(() => onAdState(() => set(adState())), [])
  return state
}

/**
 * Tells visitors that visits are shared with Meta. Appears only while Meta is connected.
 * "Show a notice": one line that asks nothing. Tracking is on, and the cross only closes the line. "Ad choices" lets a visitor refuse.
 * "Ask first": a question with two equally easy answers, and nothing is sent before one of them.
 */
export default function AdConsent() {
  const { on, ask, choice, allowed } = useAdState()
  const [again, setAgain] = useState(false)
  const [seen, setSeen] = useState(false)
  useEffect(() => { show = () => setAgain(true); return () => { show = () => {} } }, [])
  if (!on || (choice && !again)) return null
  const pick = (value) => { chooseAds(value); setAgain(false) }
  if (!ask && !again) {
    if (seen || store.get('tt-ads-seen')) return null
    return (
      <section className="ad-line" aria-label="Advertising notice">
        <p>We share visits with Meta to improve our ads. <span><Link to="/privacy-policy">Privacy Policy</Link> <button type="button" onClick={() => setAgain(true)}>Ad choices</button></span></p>
        <button type="button" className="ad-line__close" aria-label="Close notice" onClick={() => { store.set('tt-ads-seen', 1); setSeen(true) }}><X size={18} aria-hidden="true" /></button>
      </section>
    )
  }
  return (
    <section className="ad-consent" aria-label="Advertising choice">
      <p>May we share your visit with Meta, to see which of our Facebook and Instagram ads help? <Link to="/privacy-policy">Privacy Policy</Link>{again && ` Now: ${allowed ? 'allowed' : 'not allowed'}.`}</p>
      <div className="btn-row"><Button size="sm" variant="outline" onClick={() => pick('no')}>Do not allow</Button><Button size="sm" variant="outline" onClick={() => pick('yes')}>Allow</Button></div>
    </section>
  )
}
export function AdChoicesLink() {
  return useAdState().on ? <button type="button" className="footer__choices" onClick={() => show()}>Ad choices</button> : null
}
