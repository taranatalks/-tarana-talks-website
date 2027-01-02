import { Link } from 'react-router-dom'
import PageHero from '../components/PageHero.jsx'

/* The owner's rules in plain words. Have them checked by a legal adviser, and keep the date below in step with changes. */
const updated = '2 January 2027'
const documents = {
  privacy: {
    title: 'Privacy Policy',
    sections: [
      ['What we collect', 'When you buy or ask about a product, we collect your name, email and phone number, the product you chose, and the status of your order. We also count visits to product pages with a random number stored in your browser, together with the link or advertisement that brought you here. That number does not identify you unless you fill in the checkout form.'],
      ['Payments', 'Payments are handled by Razorpay. Your card number, CVV, UPI PIN and bank passwords go only to Razorpay. We receive the payment status, amount, method and reference.'],
      ['How we use it', 'We use your details to process your order, send what you bought, answer questions and follow up on a purchase you started. We do not sell your details or send automatic promotional messages.'],
      ['Advertising and Meta', 'We use the Meta Pixel and Meta Conversions API to learn whether our Facebook and Instagram advertisements work. This runs while you use our website, unless you refuse. You can refuse, or change your mind, at any time with "Ad choices" at the foot of each page. If our website asks you first, nothing is sent before you allow it. When it is allowed, Meta receives the pages and products you view, searches, checkouts and confirmed purchases with their amount, together with your IP address, browser type and the identifiers Meta sets in its cookies (_fbp and _fbc). If you give us your name, email and phone number at checkout, those are also sent in a scrambled (hashed) form, so that Meta can match them to an account. Meta uses this under its own privacy policy. We keep the technical identifiers for 30 days. Your payment details are never shared with Meta.'],
      ['Partner enquiries', 'If you ask to become a partner, we keep your name, email, WhatsApp number and your answers about what you offer and play. We use them only to discuss a partnership, and only our administrators can see them. Ask us at any time to delete them.'],
      ['Reviews', 'A review shows your name, city, words, photos and video on our website once we approve it. We use your name to check whether you bought the product. Adding your email is optional. It is never shown, and we use it only for the same check. Photos and videos are made smaller on your device before they are sent, and kept in our Google Drive. Approved ones can be viewed by anyone. Ask us at any time to remove your review and its files.'],
      ['Videos', 'Lesson and introduction videos play from YouTube. YouTube receives information about your visit only after you press play.'],
      ['Certificates', 'If we issue you a certificate, we keep your name, email, the course or class, the dates and our own notes about your completion. We email the certificate to you. Anyone who has your Certificate ID or scans its QR code can see whether it is valid, the name on it, the course or class and the issue date. They never see your email, phone number or our notes. Ask us if you want your certificate cancelled or your details removed.'],
      ['Where it is kept', 'Our records are kept with Supabase, in a private Google Sheet and in Google Drive. Only authorised Tarana Talks administrators can open them, apart from approved reviews. We keep order records for as long as tax and accounting rules require.'],
      ['Your choices', 'You can ask to see, correct or delete your details by writing to contact@taranatalks.com. Clearing your browser data removes the visit number and your advertising choice.'],
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    sections: [
      ['Using the website', 'You may browse the website and use the material you buy for your own learning.'],
      ['Purchases', 'Prices are shown on each product page and charged through Razorpay. An order is confirmed when the payment is confirmed. Payments made directly by UPI are confirmed after we have checked them. Write to contact@taranatalks.com about access or any problem with an order.'],
      ['Delivery', 'eBooks and courses are digital. They reach you by email, as our delivery policy explains. Nothing is posted to you.', '/delivery-policy', 'Read the delivery policy'],
      ['Cancellations and refunds', 'Our refund and cancellation policy is part of these terms.', '/refund-policy', 'Read the refund and cancellation policy'],
      ['Content', 'eBooks, courses and class material belong to their creators and may not be resold or shared publicly.'],
      ['Partner offerings', 'Independent educators may offer material through Tarana Talks under terms agreed with each partner.'],
      ['Law', 'These terms follow the laws of India.'],
    ],
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    sections: [
      ['eBooks and recorded courses', 'These are digital products that you can open as soon as they reach you, so we do not refund them after payment. Please look at the free preview and the product details before you buy.'],
      ['When we do refund an eBook or course', ['You were charged twice for the same product.', 'You received the wrong product and we could not send the right one.', 'You could not open what you bought and we could not fix it.']],
      ['Live classes', ['You get a full refund if you ask within 48 hours of your payment and before your first class.', 'After 48 hours, or once your first class has taken place, the fee is not refunded.', 'Missed classes do not extend your plan.']],
      ['How to ask', 'Write to contact@taranatalks.com or message us on WhatsApp at +91 87092 68496. Give your name, the product, and your order ID or payment reference. You will find both in your confirmation email.'],
      ['How the money is returned', 'An approved refund goes back to the account or card you paid with. Payments made through Razorpay are refunded through Razorpay, usually within 5 to 7 working days. Your bank decides the exact day. Payments made directly by UPI are returned to the same UPI account.'],
      ['A failed payment', 'If money left your account but the payment failed, your bank normally returns it by itself. If it has not come back after 7 working days, send us the payment reference and we will help.'],
    ],
  },
  delivery: {
    title: 'Delivery Policy',
    sections: [
      ['Everything is online', 'Tarana Talks sells digital products and online classes. Nothing is posted to you, and there is no delivery charge.'],
      ['eBooks and recorded courses', 'We send an email with your access link to the address you give at checkout. It usually arrives within 15 minutes of a confirmed payment. The link opens in Google Drive, where you can read or watch online.'],
      ['Live classes', 'Your confirmation email usually arrives within 15 minutes. It gives your Student ID and enrolment reference. Your instructor or our team then contacts you with the details for joining.'],
      ['Direct UPI payments', 'We check a direct UPI payment by hand before anything is sent. Share your payment screenshot on WhatsApp, and we send your email once the payment is confirmed.'],
      ['If the email has not arrived', 'Look in your spam and promotions folders first. If it is not there after an hour, write to contact@taranatalks.com or message us on WhatsApp at +91 87092 68496 with your order ID, and we will send it again.'],
    ],
  },
}

export default function LegalPage({ type }) {
  const doc = documents[type]
  return (
    <>
      <PageHero title={doc.title} />
      <section className="section">
        <div className="container prose">
          {doc.sections.map(([h, p, to, label]) => (
            <div key={h}>
              <h2>{h}</h2>
              {Array.isArray(p) ? <ul>{p.map((t) => <li key={t}>{t}</li>)}</ul> : <p>{p}</p>}
              {to && <p><Link className="text-link" to={to}>{label}</Link></p>}
            </div>
          ))}
          <p>Last updated: {updated}</p>
        </div>
      </section>
    </>
  )
}
