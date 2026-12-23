import PageHero from '../components/PageHero.jsx'
import { site } from '../data/site.js'

/* DRAFT TEXT. Replace with wording reviewed for your business before launch. */
const documents = {
  privacy: {
    title: 'Privacy Policy',
    sections: [
      ['What we collect', 'When you buy or ask about a product, we collect your name, email and phone number, the product you chose, and the status of your order. We also count visits to product pages with a random number stored in your browser, together with the link or advertisement that brought you here. That number does not identify you unless you fill in the checkout form.'],
      ['Payments', 'Payments are handled by Razorpay. Your card number, CVV, UPI PIN and bank passwords go only to Razorpay. We receive the payment status, amount, method and reference.'],
      ['How we use it', 'We use your details to process your order, send what you bought, answer questions and follow up on a purchase you started. We do not sell your details or send automatic promotional messages.'],
      ['Where it is kept', 'Our records are kept with Supabase and in a private Google Sheet. Only authorised Tarana Talks administrators can open them. We keep order records for as long as tax and accounting rules require.'],
      ['Your choices', 'You can ask to see, correct or delete your details by writing to contact@taranatalks.com. Clearing your browser data removes the visit number.'],
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    sections: [
      ['Using the website', 'You may browse the website and use the material you buy for your own learning.'],
      ['Purchases', 'Prices are shown on each product page and charged through Razorpay. An order is confirmed when the payment is confirmed. Write to contact@taranatalks.com about any problem with an order. Access periods, cancellations and refund terms are still to be added.'],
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
