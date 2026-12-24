import { Link } from 'react-router-dom'
import WhatsAppButton from './WhatsAppButton.jsx'
import Reveal from './Reveal.jsx'
import StringDivider from './StringDivider.jsx'
import PartnerScene from './PartnerScene.jsx'

/** The partnership section. `compact` is the shorter version used on listing pages. */
export default function PartnerCta({ compact, title, text }) {
  return (
    <>
    <StringDivider />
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
          <p className="partner__note">It starts with a short chat on WhatsApp. There are no forms to fill in.</p>
        </Reveal>
        <div className="partner__art"><PartnerScene /></div>
      </div>
    </section>
    </>
  )
}
