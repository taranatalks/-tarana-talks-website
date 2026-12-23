import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import Price from '../components/Price.jsx'
import PurchaseButton from '../components/PurchaseButton.jsx'
import { FaqAccordion } from '../components/Accordion.jsx'
import SectionHeading from '../components/SectionHeading.jsx'
import { openPaymentHelp } from '../components/PaymentHelp.jsx'
import { CheckList } from './sections/parts.jsx'
import { site } from '../data/site.js'
import { whatsappLink, enquiryMessage } from '../utils/links.js'

/**
 * item      product data
 * parent    { to, label } for the breadcrumb
 * tags      short labels above the title
 * byline    line under the title
 * media     cover, thumbnail or image
 * buy       { label, title, includes, enquire }
 * facts     [{ label, value }]
 * offer     what the price and purchase buttons refer to, when it differs from the item (a batch)
 * children  the main column
 * related   section shown after the FAQs
 */
export default function DetailLayout({ item, parent, tags, byline, media, buy, facts, children, related, offer = item }) {
  // The floating help button sits just above this bar, whatever its height.
  const bar = useRef(null)
  useEffect(() => {
    const root = document.documentElement
    const measure = () => root.style.setProperty('--buy-bar', `${bar.current?.offsetHeight || 0}px`)
    const watch = new ResizeObserver(measure)
    watch.observe(bar.current)
    window.addEventListener('resize', measure)
    measure()
    return () => { watch.disconnect(); window.removeEventListener('resize', measure); root.style.removeProperty('--buy-bar') }
  }, [])
  return (
    <>
      <section className="detail-hero">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <ol><li><Link to={parent.to}>{parent.label}</Link></li><li aria-current="page">{item.title}</li></ol>
          </nav>
          <div className="detail-hero__row">
            <div className="detail-hero__copy">
              <h1>{item.title}</h1>
              {(byline || tags.some(Boolean)) && <p className="detail-hero__by">{byline}{tags.filter(Boolean).map((t) => <span key={t}>{t}</span>)}</p>}
              <p className="lead">{item.longDescription || item.description}</p>
              <div className="detail-hero__buy">
                <Price item={offer} large />
                <PurchaseButton item={offer} enquire={buy.enquire}>{buy.label}</PurchaseButton>
              </div>
            </div>
            <div className="detail-hero__media">{media}</div>
          </div>
        </div>
      </section>

      {facts?.length > 0 && (
        <div className="container">
          <dl className="facts">{facts.map((f, i) => <div key={i}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
        </div>
      )}

      <div className="container detail-body">
        <div className="detail-body__main">{children}</div>
        <aside className="detail-body__aside" aria-label="Pricing">
          <div className="buy" id="pricing">
            <h2>{buy.title}</h2>
            <Price item={offer} large />
            {buy.includes?.length > 0 && <CheckList items={buy.includes} />}
            <PurchaseButton item={offer} enquire={buy.enquire}>{buy.label}</PurchaseButton>
            <a className="text-link" href={whatsappLink(enquiryMessage(item.title))} target="_blank" rel="noopener noreferrer">Ask a question on WhatsApp</a>
            <button type="button" className="text-link buy__help" onClick={openPaymentHelp}>Having payment issues?</button>
          </div>
        </aside>
      </div>

      {item.faqs?.length > 0 && (
        <section className="section section--tint">
          <div className="container faq">
            <SectionHeading title="Questions and answers" text={<>Need help? <a className="text-link" href={whatsappLink(enquiryMessage(item.title))} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a> or email <a className="text-link" href={`mailto:${site.contact.email}`}>{site.contact.email}</a>.</>} />
            <FaqAccordion faqs={item.faqs} />
          </div>
        </section>
      )}

      {related}

      <div className="buy-bar" ref={bar}><Price item={offer} bar /><PurchaseButton item={offer} enquire={buy.enquire} size="sm">{buy.label}</PurchaseButton></div>
    </>
  )
}
