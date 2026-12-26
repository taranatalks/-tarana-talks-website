import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from './Button.jsx'
import { adState, chooseAds, onAdState } from '../utils/meta.js'

let show = () => {}
export const useAdState = () => {
  const [state, set] = useState(adState)
  useEffect(() => onAdState(() => set(adState())), [])
  return state
}

/** Asks once whether visits may be shared with Meta. Appears only while Meta is connected. Both answers are equally easy. */
export default function AdConsent() {
  const { on, ask, choice, allowed } = useAdState()
  const [again, setAgain] = useState(false)
  useEffect(() => { show = () => setAgain(true); return () => { show = () => {} } }, [])
  if (!on || (choice && !again)) return null
  const pick = (value) => { chooseAds(value); setAgain(false) }
  return (
    <section className="ad-consent" aria-label="Advertising choice">
      <p>{ask || again ? 'May we share your visit with Meta, to see which of our Facebook and Instagram ads help?' : 'We share visits with Meta, to see which of our Facebook and Instagram ads help.'} <Link to="/privacy-policy">Privacy Policy</Link>{again && choice && ` You chose: ${allowed ? 'allow' : 'do not allow'}.`}</p>
      <div className="btn-row"><Button size="sm" variant="outline" onClick={() => pick('no')}>Do not allow</Button><Button size="sm" variant="outline" onClick={() => pick('yes')}>{ask || again ? 'Allow' : 'That is fine'}</Button></div>
    </section>
  )
}
export function AdChoicesLink() {
  return useAdState().on ? <button type="button" className="footer__choices" onClick={() => show()}>Ad choices</button> : null
}
