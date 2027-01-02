import { Link } from 'react-router-dom'
import Logo from './Logo.jsx'
import { Lock } from 'lucide-react'
import { BusinessFooter } from './BusinessTrust.jsx'
import { openPaymentHelp } from './PaymentHelp.jsx'
import { site, navigationFor } from '../data/site.js'
import { now } from '../utils/time.js'
import { AdChoicesLink } from './AdConsent.jsx'
import { useContent } from '../content/ContentProvider.jsx'
import { whatsappLink, enquiryMessage } from '../utils/links.js'

function Column({ title, children }) {
  return <div className="footer__col"><h2>{title}</h2><ul>{children}</ul></div>
}

export default function Footer() {
  const content = useContent()
  const { ebooks, courses, liveClasses, pages } = content
  const social = site.social.filter((s) => s.url)
  const { email, phone, location } = site.contact
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__top">
          <div className="footer__brand">
            <Logo variant="vertical" tone="white" height={120} lazy />
            <p>Music eBooks, courses and live classes, made by people who teach and play.</p>
            <BusinessFooter />
          </div>
          <Column title="Explore">
            {navigationFor(content).map((n) => <li key={n.to}><Link to={n.to}>{n.label}</Link></li>)}
            <li><Link to="/about">About Us</Link></li>
            {pages?.founder && <li><Link to="/founder">Our Founder</Link></li>}
          </Column>
          <Column title="Start learning">
            {ebooks.slice(0, 2).map((i) => <li key={i.id}><Link to={`/ebooks/${i.slug}`}>{i.title}</Link></li>)}
            {courses.slice(0, 2).map((i) => <li key={i.id}><Link to={`/courses/${i.slug}`}>{i.title}</Link></li>)}
            {liveClasses.slice(0, 1).map((i) => <li key={i.id}><Link to={`/live-classes/${i.slug}`}>{i.title}</Link></li>)}
          </Column>
          <Column title="Contact">
            <li><a href={whatsappLink(enquiryMessage('your courses and classes'))} target="_blank" rel="noopener noreferrer">WhatsApp</a></li>
            {email && <li><a href={`mailto:${email}`}>{email}</a></li>}
            {phone && <li><a href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a></li>}
            <li><Link to="/contact">Contact us</Link></li>
            <li><Link to="/verify-certificate">Check a certificate</Link></li>
            {location && <li>{location}</li>}
            <li><button type="button" onClick={openPaymentHelp}>Payment help</button></li>
          </Column>
          {social.length > 0 && <Column title="Follow">{social.map((s) => <li key={s.label}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}</Column>}
        </div>
        <div className="footer__bottom">
          <p>
            © {new Date(now()).getFullYear()} {site.name}. All rights reserved.
            {/* Convenience only. The dashboard is protected by the server, not by being hard to find. */}
            {site.showAdminLink && <Link className="footer__staff" to="/admin" rel="nofollow" aria-label="Staff sign in"><Lock size={13} aria-hidden="true" /></Link>}
          </p>
          <p><AdChoicesLink /><Link to="/privacy-policy">Privacy Policy</Link><Link to="/terms">Terms &amp; Conditions</Link><Link to="/refund-policy">Refunds &amp; Cancellation</Link><Link to="/delivery-policy">Delivery Policy</Link></p>
        </div>
      </div>
    </footer>
  )
}
