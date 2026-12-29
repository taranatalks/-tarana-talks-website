import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleCheck, Clock, Lock, X } from 'lucide-react'
import Button from './Button.jsx'
import BuyFx from './BuyFx.jsx'
import WhatsAppButton from './WhatsAppButton.jsx'
import { Countdown } from './Price.jsx'
import { openPaymentHelp, PaymentHelpLink } from './PaymentHelp.jsx'
import { enquiryMessage } from '../utils/links.js'
import { formatPrice, unitLabel } from '../utils/format.js'
import { checkPayment, comboOwned, deliveryOn, isStaff, loadRazorpay, newKey, reportProgress, startCheckout, testCode } from '../utils/shop.js'
import { chooseAds, metaCheckout, metaIds, metaLead, metaPurchase } from '../utils/meta.js'
import { useAdState } from './AdConsent.jsx'
import { site } from '../data/site.js'
import { productTypes } from '../content/model.js'
import { languageName } from '../data/languages.js'

const remembered = () => { try { return JSON.parse(sessionStorage.getItem('tt-details')) || {} } catch { return {} } }

/** Nobody should pay twice by accident. It says what the person already has and what each way would cost, and leaves the choice to them. */
function Owned({ item, owned, price, onPay, onBack }) {
  const money = (n) => formatPrice(n, item.currency)
  const have = item.items.filter((i) => owned.includes(i.id))
  const rest = item.items.filter((i) => !owned.includes(i.id))
  const cost = rest.reduce((n, i) => n + i.price, 0)
  return (
    <>
      <h2 id="checkout-title">{rest.length ? 'You already have part of this combo' : 'You already have everything in this combo'}</h2>
      <p>With this email and phone number you have bought:</p>
      <ul className="owned">{have.map((i) => <li key={i.id}><CircleCheck size={18} aria-hidden="true" />{i.title}</li>)}</ul>
      {rest.length > 0 ? (
        <>
          <p>{cost < item.price ? <><strong>Buying only what you do not have costs less:</strong> {money(cost)} instead of {price}.</> : <>The rest by {rest.length === 1 ? 'itself' : 'themselves'} would cost {money(cost)}. The full combo is {price}{cost > item.price && ', which is still less'}.</>}</p>
          <ul className="owned owned--rest">{rest.map((i) => <li key={i.id}><Link className="text-link" to={`${productTypes[i.type].base}/${i.slug}`}>{i.title}</Link> <strong>{money(i.price)}</strong></li>)}</ul>
        </>
      ) : <p>There is no need to pay again. If you cannot find your links, message us and we will send them again.</p>}
      <div className="btn-row">
        {rest.length > 0 && <Button variant={cost < item.price ? 'outline' : 'accent'} onClick={onPay}>Buy the full combo, {price}</Button>}
        <WhatsAppButton message={`Hello Tarana Talks! I already have ${have.map((i) => i.title).join(' and ')}, and I am looking at the ${item.title}.`} variant={rest.length ? 'outline' : 'primary'}>Ask us on WhatsApp</WhatsAppButton>
      </div>
      <button type="button" className="checkout__help" onClick={onBack}>Change my details</button>
    </>
  )
}

/**
 * Purchase flow: details, then Razorpay, then a result the server has confirmed.
 * step: form | busy | owned | price | failed | closed | unfinished | paid | pending | saved
 */
export default function CheckoutDialog({ item, onClose }) {
  const ref = useRef(null)
  const key = useRef(newKey())
  const alive = useRef(true)
  const [step, setStep] = useState('form')
  const [error, setError] = useState('')
  const [order, setOrder] = useState(null)
  const [details, setDetails] = useState(remembered)
  const [delivery, setDelivery] = useState(null)
  const [owned, setOwned] = useState([])
  const ads = useAdState()
  const target = item.classId ? { batch: item.id } : { product: item.id, language: item.language }
  const version = languageName(item.language)

  useEffect(() => {
    alive.current = true
    if (!ref.current.open) ref.current.showModal()
    deliveryOn(item.id).then(setDelivery)
    loadRazorpay().catch(() => {}) // a head start, so payment opens sooner
    return () => { alive.current = false }
  }, [])

  // After about half a minute without visitors the database needs a second to wake. It is woken again while the
  // last answers are typed, so that second is not added to the wait for the payment window.
  const woken = useRef(Date.now())
  const wake = () => { if (Date.now() - woken.current > 15000) { woken.current = Date.now(); deliveryOn(item.id) } }

  const settle = async (current, response) => {
    if (!alive.current) return
    setStep('busy')
    try {
      const { status, unfinished } = await checkPayment(current.order, response)
      if (status === 'successful') { metaPurchase(item, current); setStep('paid') }
      else if (response || status === 'pending') setStep('pending')
      else setStep(status === 'failed' ? 'failed' : unfinished ? 'unfinished' : 'closed')
    } catch (e) {
      setError(e.message)
      setStep(response ? 'pending' : 'closed')
    }
  }

  const pay = async (current) => {
    const Razorpay = await loadRazorpay()
    // The browser shows only one layer above everything, so this dialog steps aside for Razorpay's.
    ref.current?.close()
    const checkout = new Razorpay({
      key: current.key, order_id: current.razorpay, amount: current.amount, currency: current.currency,
      name: site.name, description: version ? `${current.title} (${version})` : current.title,
      prefill: { name: current.name, email: current.email, contact: current.phone },
      theme: { color: '#463561' },
      handler: (response) => { ref.current?.showModal(); settle(current, response) },
      modal: { confirm_close: true, ondismiss: () => { reportProgress(current.order, 'closed'); ref.current?.showModal(); settle(current) } },
    })
    checkout.open()
    metaCheckout(item, current)
    reportProgress(current.order, 'opened', metaIds())
  }

  const submit = async (e) => {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.currentTarget))
    const next = { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() }
    // Changed details mean a new order. The same details keep the same one, so nothing is doubled.
    if (order && JSON.stringify(next) !== JSON.stringify(details)) key.current = newKey()
    setDetails(next)
    if (form.ads) chooseAds('yes')
    try { sessionStorage.setItem('tt-details', JSON.stringify(next)) } catch { /* private window */ }
    setError('')
    setStep('busy')
    if (item.type === 'combos') {
      const had = await comboOwned(item.id, next.email, next.phone)
      if (!alive.current) return
      if (had.length) { setOwned(had); return setStep('owned') }
    }
    await begin(next, form.website)
  }
  const begin = async (next, website = '') => {
    setStep('busy')
    try {
      const result = await startCheckout(key.current, target, { ...next, website }, metaIds())
      if (result.status === 'saved') { metaLead(item, key.current); return setStep('saved') }
      if (result.status === 'successful') return setStep('paid')
      setOrder(result)
      // An offer can end while this is open. Nobody pays a price they have not seen.
      if (item.price != null && Math.round(item.price * 100) !== result.amount) return setStep('price')
      await pay(result)
    } catch (err) {
      if (ref.current && !ref.current.open) ref.current.showModal()
      // The owner can switch a language off, or a second one on, while this page is open.
      setError(!/no longer available/.test(err.message) ? err.message : version ? `The ${version} version cannot be bought right now. Reload the page to see what is available.` : `${err.message} Reload the page to see what is available.`)
      setStep('form')
    }
  }
  const retry = async () => {
    setError('')
    setStep('busy')
    try { await pay(order) } catch (err) { if (!ref.current.open) ref.current.showModal(); setError(err.message); setStep('closed') }
  }

  const close = () => { ref.current?.close(); onClose() }
  const busy = step === 'busy'
  const price = item.price == null ? null : formatPrice(item.price, item.currency)
  const help = <PaymentHelpLink />

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="checkout-title" onCancel={(e) => { e.preventDefault(); if (!busy) close() }}>
      <div className="dialog__inner checkout" aria-live="polite">
        {!busy && <button type="button" className="dialog__close" onClick={close} aria-label="Close"><X size={20} /></button>}
        {testCode() && <p className="sample-tag checkout__test">Test checkout. No real money is taken.</p>}
        {isStaff() && <p className="checkout__owner">Only you see this, because you are signed in to the dashboard. To pay with test money, <a href="/admin/crm/connections#test">turn on test checkout</a>.</p>}

        {(step === 'form' || busy) && (
          <form onSubmit={submit} onFocus={wake}>
            <h2 id="checkout-title">{busy ? 'One moment' : 'Your details'}</h2>
            <p className="checkout__item"><span>{item.title}{version && <small className="checkout__language">{version} version</small>}</span>{price && <strong>{item.offer && <><span className="visually-hidden">Original price </span><s>{formatPrice(item.originalPrice, item.currency)}</s> </>}{price}{item.priceUnit && <small> {unitLabel(item.priceUnit)}</small>}</strong>}{item.offer && <span className="checkout__offer"><b>{item.offer.label}</b>{item.offer.percent > 0 && <em>You save {item.offer.percent}%</em>}{item.offer.timer && <Countdown until={item.offer.until} small repeats={item.offer.repeats} />}</span>}</p>
            <fieldset disabled={busy}>
              <label><span>Full name</span><input name="name" autoComplete="name" required minLength={2} maxLength={100} defaultValue={details.name} /></label>
              <label><span>Email</span><input name="email" type="email" autoComplete="email" inputMode="email" required maxLength={200} defaultValue={details.email} aria-describedby="checkout-email" /><small id="checkout-email">{item.classId ? 'Your joining details are sent here.' : item.type === 'combos' ? 'All your links are sent here. Please check the spelling.' : 'Your link is sent here. Please check the spelling.'}</small></label>
              <label><span>Phone or WhatsApp number</span><input name="phone" type="tel" autoComplete="tel" required minLength={10} maxLength={20} pattern="[0-9+ \(\)\-]{10,20}" title="At least 10 digits" defaultValue={details.phone} /></label>
              <label className="checkout__trap" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
              <label className="checkout__consent"><input type="checkbox" required defaultChecked={false} /><span>I agree that Tarana Talks may use these details to process this order and contact me about it. See the <Link to="/privacy-policy" target="_blank">Privacy Policy</Link>.</span></label>
              {/* The notice at the foot of the page is out of reach while this is open, so the same choice is offered here. */}
              {ads.on && ads.ask && !ads.choice && <label className="checkout__consent"><input type="checkbox" name="ads" value="yes" /><span>Optional: share this visit and purchase with Meta, to show which of our Facebook and Instagram ads help.</span></label>}
              {error && <p className="checkout__error" role="alert">{error}</p>}
              <button type="submit" className={`btn btn--accent ${busy ? '' : 'btn--buy'}`}>{!busy && <BuyFx />}<span>{busy ? (order ? 'Checking your payment' : 'Opening payment') : `Continue to ${price ? `pay ${price}` : 'payment'}`}</span></button>
              <p className="secure"><Lock size={16} aria-hidden="true" /><span>Secure payment with Razorpay. UPI, cards and net banking.</span></p>
            </fieldset>
            {!busy && <button type="button" className="checkout__help" onClick={openPaymentHelp}>Having payment issues?</button>}
          </form>
        )}
        {step === 'owned' && <Owned item={item} owned={owned} price={price} onPay={() => begin(details)} onBack={() => setStep('form')} />}
        {step === 'price' && (
          <>
            <h2 id="checkout-title">The price has changed</h2>
            <p>{order.amount > item.price * 100 ? 'The offer has just ended.' : 'The price was updated a moment ago.'} <strong>{item.title}</strong> is now <strong>{formatPrice(order.amount / 100, order.currency)}</strong>.</p>
            <div className="btn-row"><Button variant="accent" buy onClick={retry}>Pay {formatPrice(order.amount / 100, order.currency)}</Button><Button variant="outline" onClick={close}>Not now</Button></div>
          </>
        )}
        {step === 'paid' && (
          <>
            <CircleCheck className="checkout__icon" size={44} strokeWidth={1.5} aria-hidden="true" />
            <h2 id="checkout-title">Payment received</h2>
            <p>Thank you. Your payment for <strong>{item.title}{version && `, ${version} version`}</strong> is confirmed{order && <>, order {order.code}</>}. {delivery === 'digital' ? item.type === 'combos' ? `One email with the links to ${item.items.length === 2 ? 'both' : `all ${item.items.length}`} products is on its way to` : 'Your access link is on its way to' : delivery === 'class' ? 'Your Student ID and class details are on their way to' : 'We will send the next steps to'} <strong>{details.email}</strong>.</p>
            {delivery && <p>It usually arrives within 10 minutes. <strong>If it is not in your inbox, look in your Spam folder.</strong> Still not there? Message us and we will send it again.</p>}
            <div className="btn-row"><Button onClick={close}>Done</Button>{help}</div>
          </>
        )}
        {step === 'pending' && (
          <>
            <Clock className="checkout__icon" size={44} strokeWidth={1.5} aria-hidden="true" />
            <h2 id="checkout-title">We are confirming your payment</h2>
            <p>This can take a few minutes. <strong>Please do not pay again.</strong> If money left your account, order {order?.code} will be confirmed automatically.</p>
            <div className="btn-row"><Button onClick={() => settle(order)}>Check again</Button>{help}</div>
          </>
        )}
        {(step === 'failed' || step === 'closed') && (
          <>
            <h2 id="checkout-title">{step === 'failed' ? 'The payment did not go through' : 'Payment not completed'}</h2>
            <p>{step === 'failed' ? 'If any money was taken, your bank returns it.' : 'You have not been charged.'} You can try again with the same or another payment method.</p>
            {error && <p className="checkout__error" role="alert">{error}</p>}
            <div className="btn-row"><Button variant="accent" buy onClick={retry}>Try again</Button>{help}</div>
          </>
        )}
        {step === 'unfinished' && (
          <>
            <h2 id="checkout-title">Payment not completed</h2>
            <p>Your bank or app has not confirmed a payment. If you did approve it, wait a minute and check again. Otherwise you can try again now.</p>
            <div className="btn-row"><Button variant="accent" buy onClick={retry}>Try again</Button><Button variant="outline" onClick={() => settle(order)}>Check again</Button>{help}</div>
          </>
        )}
        {step === 'saved' && (
          <>
            <h2 id="checkout-title">Online payment opens soon</h2>
            <p>We have saved your interest in <strong>{item.title}</strong> and will contact you about it. To buy it now, message us on WhatsApp.</p>
            <div className="btn-row"><WhatsAppButton message={enquiryMessage(item.title)} variant="primary">Message us on WhatsApp</WhatsAppButton><Button variant="outline" onClick={close}>Keep browsing</Button></div>
          </>
        )}
      </div>
    </dialog>
  )
}
