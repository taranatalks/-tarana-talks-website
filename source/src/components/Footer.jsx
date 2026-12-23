import { Link } from 'react-router-dom'
import Logo from './Logo.jsx'
import { Lock } from 'lucide-react'
import { site, navigation } from '../data/site.js'
import { useContent } from '../content/ContentProvider.jsx'
import { whatsappLink, enquiryMessage } from '../utils/links.js'

const Pending = ({ label }) => <span className="footer__pending">{label} <small>to be added</small></span>

function Column({ title, children }) {
  return <div className="footer__col"><h2>{title}</h2><ul>{children}</ul></div>
}

export default function Footer() {
  const { ebooks, courses, liveClasses } = useContent()
  const { email, phone, location } = site.contact
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__top">
          <div className="footer__brand">
            <Logo variant="vertical" tone="white" height={120} />
            <p>Music eBooks, courses and live classes, made by people who teach and play.</p>
          </div>
          <Column title="Explore">
            {navigation.map((n) => <li key={n.to}><Link to={n.to}>{n.label}</Link></li>)}
          </Column>
          <Column title="Start learning">
            {ebooks.slice(0, 2).map((i) => <li key={i.id}><Link to={`/ebooks/${i.slug}`}>{i.title}</Link></li>)}
            {courses.slice(0, 2).map((i) => <li key={i.id}><Link to={`/courses/${i.slug}`}>{i.title}</Link></li>)}
            {liveClasses.slice(0, 1).map((i) => <li key={i.id}><Link to={`/live-classes/${i.slug}`}>{i.title}</Link></li>)}
          </Column>
          <Column title="Contact">
            <li><a href={whatsappLink(enquiryMessage('your courses and classes'))} target="_blank" rel="noopener noreferrer">WhatsApp</a></li>
            <li>{email ? <a href={`mailto:${email}`}>{email}</a> : <Pending label="Email" />}</li>
            <li>{phone ? <a href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a> : <Pending label="Phone" />}</li>
            <li>{location || <Pending label="Location" />}</li>
          </Column>
          <Column title="Follow">
            {site.social.map((s) => (
              <li key={s.label}>
                {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a> : <Pending label={s.label} />}
              </li>
            ))}
          </Column>
        </div>
        <div className="footer__bottom">
          <p>
            © {new Date().getFullYear()} {site.name}. All rights reserved.
            {/* Convenience only. The dashboard is protected by the server, not by being hard to find. */}
            {site.showAdminLink && <Link className="footer__staff" to="/admin" rel="nofollow" aria-label="Staff sign in"><Lock size={13} aria-hidden="true" /></Link>}
          </p>
          <p><Link to="/privacy-policy">Privacy Policy</Link><Link to="/terms">Terms &amp; Conditions</Link></p>
        </div>
      </div>
    </footer>
  )
}
