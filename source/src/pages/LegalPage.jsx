import PageHero from '../components/PageHero.jsx'
import { site } from '../data/site.js'

/* DRAFT TEXT. Replace with wording reviewed for your business before launch. */
const documents = {
  privacy: {
    title: 'Privacy Policy',
    sections: [
      ['What this website collects', 'This version of the website has no accounts, forms or checkout, and does not ask for personal information. If you contact us on WhatsApp, we receive the details you choose to send.'],
      ['How we use it', 'We use your messages to answer questions, arrange classes and discuss partnerships.'],
      ['Other services', 'WhatsApp and any payment provider we link to handle information under their own policies.'],
      ['Your choices', 'You can ask us to delete the messages and details you have shared with us.'],
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    sections: [
      ['Using the website', 'You may browse the website and use the material you buy for your own learning.'],
      ['Purchases', 'Prices, access periods, refunds and cancellations will be described here before purchases open.'],
      ['Content', 'eBooks, courses and class material belong to their creators and may not be resold or shared publicly.'],
      ['Partner offerings', 'Independent educators may offer material through Tarana Talks under terms agreed with each partner.'],
    ],
  },
}

export default function LegalPage({ type }) {
  const doc = documents[type]
  return (
    <>
      <PageHero title={doc.title} text={site.showSampleLabels ? 'Draft wording. The final text will be published before launch.' : undefined} />
      <section className="section">
        <div className="container prose">
          {doc.sections.map(([h, p]) => <div key={h}><h2>{h}</h2><p>{p}</p></div>)}
        </div>
      </section>
    </>
  )
}
