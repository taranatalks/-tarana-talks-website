import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, BookOpen, Lock, Play } from 'lucide-react'
import Price from '../components/Price.jsx'
import PurchaseButton, { loadCheckout } from '../components/PurchaseButton.jsx'
import Button from '../components/Button.jsx'
import Stars from '../components/Stars.jsx'
import Reviews from '../components/reviews/Reviews.jsx'
import LanguagePicker from '../components/LanguagePicker.jsx'
import { languageName } from '../data/languages.js'
import FreePreview from '../components/FreePreview.jsx'
import { playVideo } from '../components/VideoPlayer.jsx'
import { FaqAccordion } from '../components/Accordion.jsx'
import SectionHeading from '../components/SectionHeading.jsx'
import { openPaymentHelp } from '../components/PaymentHelp.jsx'
import CertificateGuide from '../components/CertificateGuide.jsx'
import { CheckList } from './sections/parts.jsx'
import { site } from '../data/site.js'
import { useEarly } from '../utils/late.jsx'
import { plural } from '../utils/format.js'
import { useReviews } from '../utils/reviews.js'
import { whatsappLink, enquiryMessage } from '../utils/links.js'

/** The price and button at the foot of the screen, only while no other buy button is in view. */
function BuyBar({ children }) {
  const bar = useRef(null)
  const look = useRef(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const seen = new Map()
    const watch = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target, e.isIntersecting))
      setOn(![...seen.values()].some(Boolean))
    }, { rootMargin: '-72px 0px 0px 0px' })
    look.current = () => document.querySelectorAll('[data-buy]').forEach((el) => { if (!seen.has(el)) { seen.set(el, false); watch.observe(el) } })
    return () => watch.disconnect()
  }, [])
  // After every drawing, because the related product can arrive a moment later than the page.
  useEffect(() => look.current())
  // The floating help button sits just above this bar, whatever its height.
  useEffect(() => {
    const root = document.documentElement
    const measure = () => root.style.setProperty('--buy-bar', `${on ? bar.current?.offsetHeight || 0 : 0}px`)
    const watch = new ResizeObserver(measure)
    watch.observe(bar.current)
    measure()
    return () => { watch.disconnect(); root.style.removeProperty('--buy-bar') }
  }, [on])
  return <div className={`buy-bar ${on ? 'is-on' : ''}`} ref={bar} inert={!on}><div className="container">{children}</div></div>
}

const Secure = () => <p className="secure"><Lock size={16} aria-hidden="true" /><span>Secure payment with Razorpay. UPI, cards and net banking.</span></p>

/**
 * item      product data
 * parent    { to, label } for the breadcrumb
 * tags      short labels above the title
 * byline    line under the title
 * media     video, cover, thumbnail or image
 * preview   an eBook has one for each language instead, in item.previews. The free preview, shown right under the price. Leave it out when the video is already in `media`
 * noun      what the product is called in a sentence
 * watch     label of a second button that starts the video in `media`
 * buy       { label, title, includes, enquire, promise }
 * facts     [{ label, value }]
 * offer     what the price and purchase buttons refer to, when it differs from the item (a batch)
 * children  the main column
 * related   section shown after the FAQs
 */
export default function DetailLayout({ item, parent, tags, byline, media, preview, noun, watch, buy, facts, children, related, offer = item }) {
  const reviews = useReviews(item.type === 'combos' ? null : item.id) // each product in a combo has its own reviews
  const score = reviews || item.rating // the one from the build stands there until the reviews arrive
  const payable = offer.price != null && !buy.enquire
  useEarly(loadCheckout, payable) // the checkout is waiting when the Buy button is tapped
  // The language is chosen here, before the checkout. With two, nothing is chosen for the customer, so nobody pays for the wrong one by accident.
  const list = item.languages || []
  const sold = payable ? list : []
  const [picked, setPicked] = useState('')
  const [missing, setMissing] = useState(false)
  const picker = useRef(null)
  const language = list.length === 1 ? list[0].code : list.some((l) => l.code === picked) ? picked : undefined
  // The same choice decides the free preview. Until one is made, the first preview there is, under its own language's name.
  const two = list.length > 1 && item.previews
  const shown = language || list.find((l) => item.previews?.[l.code])?.code
  if (item.previews) preview = item.previews[shown]
  const look = two ? list.some((l) => item.previews[l.code]) : Boolean(preview)
  const pick = (code) => { setPicked(code); setMissing(false) }
  const ask = () => {
    setMissing(true)
    picker.current.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    picker.current.querySelector('input')?.focus({ preventScroll: true })
  }
  const chosen = useMemo(() => (language && payable ? { ...offer, language } : offer), [offer, language, payable])
  const languageChoice = sold.length > 0 && <LanguagePicker item={item} value={language} onChange={pick} missing={missing} note={buy.languageNote} />
  const button = (rest) => <PurchaseButton item={chosen} enquire={buy.enquire} ask={ask} {...rest}>{buy.label}</PurchaseButton>
  return (
    <div className="product">
      <section className="detail-hero">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <ol><li><Link to={parent.to}>{parent.label}</Link></li><li aria-current="page">{item.title}</li></ol>
          </nav>
          <div className="detail-hero__row">
            <div className="detail-hero__head">
              <h1>{item.title}</h1>
              {(byline || tags.some(Boolean)) && <p className="detail-hero__by">{byline}{tags.filter(Boolean).map((t) => <span key={t}>{t}</span>)}</p>}
              {item.type !== 'combos' && score?.count > 0 && <a className="detail-hero__rating" href="#reviews"><Stars value={Number(score.average)} /><strong>{Number(score.average).toFixed(1)}</strong><span className="detail-hero__see">See {plural(score.count, 'review')}<ArrowDown size={16} aria-hidden="true" /></span></a>}
            </div>
            <div className="detail-hero__media">{media}</div>
            <div className="detail-hero__copy">
              <p className="lead">{item.description || item.longDescription}</p>
              <div className="detail-hero__buy" data-buy>
                <Price item={offer} large />
                {languageChoice && <div ref={picker} id="language">{languageChoice}</div>}
                {payable && buy.promise && <p className="detail-hero__promise">{buy.promise}</p>}
                <div className="btn-row">
                  {button()}
                  {watch && <Button className="detail-hero__watch" variant="outline" icon={Play} onClick={playVideo}>{watch}</Button>}
                  {look && <a className="btn btn--outline" href="#preview"><BookOpen size={18} aria-hidden="true" /><span>Free preview</span></a>}
                </div>
                {payable && <Secure />}
              </div>
            </div>
          </div>
        </div>
      </section>

      {look && <FreePreview key={item.id} item={item} preview={preview} noun={noun} buy={button({ size: 'sm' })} language={two ? shown : undefined} picker={two && <LanguagePicker item={item} value={language} onChange={pick} />} />}

      {facts?.length > 0 && (
        <div className="container">
          <dl className="facts">{facts.map((f, i) => <div key={i}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
        </div>
      )}

      <div className="container detail-body">
        <div className="detail-body__main">{children}</div>
        <aside className="detail-body__aside" aria-label="Pricing">
          <div className="buy" id="pricing" data-buy>
            <h2>{buy.title}</h2>
            <Price item={offer} large />
            {languageChoice}
            {buy.includes?.length > 0 && <CheckList items={buy.includes} />}
            {button()}
            {payable && <Secure />}
            <div className="buy__links">
              <a className="text-link" href={whatsappLink(enquiryMessage(item.title))} target="_blank" rel="noopener noreferrer">Ask a question on WhatsApp</a>
              <button type="button" className="text-link buy__help" onClick={openPaymentHelp}>Having payment issues?</button>
            </div>
          </div>
        </aside>
      </div>

      {['courses', 'liveClasses'].includes(item.type) && <CertificateGuide />}

      {item.type !== 'combos' && <Reviews item={item} data={reviews} />}

      {item.faqs?.length > 0 && (
        <section className="section section--tint">
          <div className="container faq">
            <SectionHeading title="Questions and answers" text={<>Need help? <a className="text-link" href={whatsappLink(enquiryMessage(item.title))} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a> or email <a className="text-link" href={`mailto:${site.contact.email}`}>{site.contact.email}</a>.</>} />
            <FaqAccordion faqs={item.faqs} />
          </div>
        </section>
      )}

      {related}

      <BuyBar><Price item={offer} bar /><span className="buy-bar__title">{offer.title}{language && sold.length > 1 && `, ${languageName(language)}`}</span>{button({ size: 'sm' })}</BuyBar>
    </div>
  )
}
