import { Link } from 'react-router-dom'
import { Mail, MessageCircle } from 'lucide-react'
import PageHero from '../components/PageHero.jsx'
import Button from '../components/Button.jsx'
import { openPaymentHelp } from '../components/PaymentHelp.jsx'
import { site } from '../data/site.js'
import { whatsappLink } from '../utils/links.js'

export default function ContactPage() {
  const { email, phone, location } = site.contact
  return (
    <>
      <PageHero title="Contact us" text="Ask about an eBook, a course, a class or an order. You reach the Tarana Talks team directly.">
        <div className="btn-row">
          <Button href={whatsappLink('Hello Tarana Talks! I have a question.')} icon={MessageCircle}>Message on WhatsApp</Button>
          <Button href={`mailto:${email}`} variant="outline" icon={Mail}>Send an email</Button>
        </div>
      </PageHero>
      <section className="section">
        <div className="container prose">
          <div>
            <h2>Our details</h2>
            <ul>
              <li>Email: <a className="text-link" href={`mailto:${email}`}>{email}</a></li>
              <li>Phone and WhatsApp: <a className="text-link" href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a></li>
              {location && <li>Address: {location}</li>}
            </ul>
          </div>
          <div>
            <h2>About an order</h2>
            <p>Please give your order ID or payment reference, so we can find your order quickly. Never send a card number, UPI PIN or one-time password to anyone, including us.</p>
            <p>If a payment does not go through, <button type="button" className="text-link" onClick={openPaymentHelp}>open payment help</button>.</p>
          </div>
          <div>
            <h2>Teach with us</h2>
            <p>Musicians and teachers can <Link className="text-link" to="/become-a-partner">send a partner enquiry</Link>.</p>
          </div>
        </div>
      </section>
    </>
  )
}
