import { Link } from 'react-router-dom'
import WhatsAppButton from './WhatsAppButton.jsx'
import Reveal from './Reveal.jsx'
import { asset } from '../utils/links.js'

/** The partnership section. `compact` is the shorter version used on listing pages. */
export default function PartnerCta({ compact, title, text }) {
  return (
    <section className={`partner ${compact ? 'partner--compact' : ''}`} aria-labelledby="partner-title">
      <div className="container partner__row">
        <Reveal className="partner__copy">
          <h2 id="partner-title">{title || <>Have a Passion for Music? Let&rsquo;s Grow Together.</>}</h2>
          <p className="lead">
            {text || 'Are you a music educator, musician or creator? Bring your expertise to Tarana Talks and connect with learners who share your passion.'}
          </p>
          <div className="btn-row">
            <WhatsAppButton>Become a Partner</WhatsAppButton>
            <Link className="text-link text-link--light" to="/become-a-partner">See how it works</Link>
          </div>
        </Reveal>
        <img className="partner__art" src={asset('/assets/scene/stage.webp')} alt="" width="1500" height="1300" loading="lazy" />
      </div>
    </section>
  )
}
