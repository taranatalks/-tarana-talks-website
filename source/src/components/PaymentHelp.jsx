import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Check, CircleQuestionMark, Copy, LifeBuoy, MessageCircle, QrCode, Smartphone, X } from 'lucide-react'
import Button from './Button.jsx'
import { asset, whatsappTo } from '../utils/links.js'
import { site } from '../data/site.js'
import { useContent } from '../content/ContentProvider.jsx'

const openEvent = 'tt-payment-help'
export const openPaymentHelp = () => window.dispatchEvent(new Event(openEvent))
const helpMessage = "Hello Tarana Talks, I'm facing an issue while making a payment. I would like some assistance."
const paidMessage = 'Hello Tarana Talks, I have already paid but I have not received my product or confirmation email. I am sharing my payment screenshot here.\n\nMy name:\nEmail used:\nProduct:\nUPI or order ID:'

/** Opens the panel from anywhere, for example inside the checkout. Hidden when help is switched off. */
export function PaymentHelpLink({ children = 'Having payment issues?', ...rest }) {
  const help = useContent().pages?.['payment-help']
  return help?.buttonOn === false ? null : <Button variant="outline" icon={LifeBuoy} onClick={openPaymentHelp} {...rest}>{children}</Button>
}

/** One value with its own copy button. What is copied is exactly what the dashboard holds. */
function CopyRow({ label, value }) {
  const [done, setDone] = useState('')
  const field = useRef(null)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    let ok = true
    try { await navigator.clipboard.writeText(value) } catch {
      window.getSelection().selectAllChildren(field.current)
      ok = document.execCommand?.('copy') === true
    }
    setDone(ok ? `${label} copied!` : 'Press and hold to copy')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setDone(''), 2600)
  }
  return (
    <div className="upi">
      <p><span>{label}</span><strong ref={field}>{value}</strong></p>
      <button type="button" className="btn btn--primary btn--sm" onClick={copy} aria-label={`Copy ${label}`}><Copy size={17} aria-hidden="true" /><span>Copy</span></button>
      <span className={`upi__done ${done ? 'is-on' : ''}`} role="status">{done && <><Check size={16} aria-hidden="true" />{done}</>}</span>
    </div>
  )
}

/** The floating button on every page, and the panel it opens. All of it is edited in the dashboard. */
export default function PaymentHelp() {
  const help = useContent().pages?.['payment-help']
  const [open, setOpen] = useState(false)
  const { key } = useLocation()
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(openEvent, show)
    return () => window.removeEventListener(openEvent, show)
  }, [])
  useEffect(() => setOpen(false), [key])
  // The button slides up when it would cover a button people need, such as Buy.
  const fab = useRef(null)
  useEffect(() => {
    let frame = 0, later, up = 0
    const look = () => {
      frame = 0
      const el = fab.current
      if (!el) return
      const width = el.offsetWidth, height = el.offsetHeight, left = el.offsetLeft, home = el.offsetTop
      const others = [...document.querySelectorAll('main .btn')].map((x) => x.getBoundingClientRect()).filter((r) => r.width && r.left < left + width + 6 && r.right > left - 6)
      let top = home
      for (let n = 0; n < 4; n++) {
        const hit = others.find((r) => r.top < top + height + 8 && r.bottom > top - 8)
        if (!hit) break
        top = hit.top - height - 10
      }
      const next = Math.max(0, home - top)
      const fits = top > window.innerHeight * 0.3
      el.classList.toggle('is-aside', !fits)
      if (fits && Math.abs(next - up) > 0.5) { up = next; el.style.setProperty('--up', `${-Math.round(up)}px`) }
    }
    const soon = () => { frame ||= requestAnimationFrame(look); clearTimeout(later); later = setTimeout(() => { frame ||= requestAnimationFrame(look) }, 350) }
    soon()
    const settled = setTimeout(soon, 1200)
    window.addEventListener('scroll', soon, { passive: true })
    window.addEventListener('resize', soon)
    return () => { clearTimeout(later); clearTimeout(settled); cancelAnimationFrame(frame); window.removeEventListener('scroll', soon); window.removeEventListener('resize', soon) }
  }, [key, help])
  if (!help || help.buttonOn === false) return null
  return (
    <>
      <button type="button" ref={fab} className="help-fab" aria-haspopup="dialog" aria-label="Help with payments" onClick={() => setOpen(true)}><CircleQuestionMark size={18} aria-hidden="true" /><span>Help</span></button>
      {open && <Panel help={help} onClose={() => setOpen(false)} />}
    </>
  )
}

function Panel({ help, onClose }) {
  const ref = useRef(null)
  const number = help.whatsapp || site.whatsapp.number
  const email = help.email || site.contact.email
  const steps = (help.instructions || []).filter(Boolean)
  // Each detail shows only when it is filled in and switched on.
  const qr = help.qrOn !== false && help.photo
  const mark = help.markOn !== false && help.mark
  const upiId = help.upiIdOn !== false && help.upiId
  const upiNumber = help.upiNumberOn !== false && help.upiNumber
  const ready = qr || upiId || upiNumber
  useEffect(() => { ref.current.showModal() }, [])
  // The card leans a little towards the pointer.
  const lean = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--ry', `${(((e.clientX - box.left) / box.width - 0.5) * 16).toFixed(1)}deg`)
    e.currentTarget.style.setProperty('--rx', `${((0.5 - (e.clientY - box.top) / box.height) * 12).toFixed(1)}deg`)
  }
  const rest = (e) => { e.currentTarget.style.removeProperty('--ry'); e.currentTarget.style.removeProperty('--rx') }
  return (
    <dialog ref={ref} className="help" aria-labelledby="help-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <button type="button" className="help__close" onClick={() => ref.current.close()} aria-label="Close payment help"><X size={22} /></button>
      <div className="help__inner">
        <header className="help__head">
          <h2 id="help-title">{help.title || 'Having Payment Issues?'}</h2>
          {help.intro && <p>{help.intro}</p>}
        </header>

        <div className="help__body">
          <ul className="help__facts">
            <li><strong>Money left your account?</strong> Please do not pay again. Most payments are confirmed within a few minutes.</li>
            <li><strong>Payment failed?</strong> Your bank returns any amount it took. Try another card or UPI app.</li>
          </ul>

          {help.manualOn !== false && (
            <section aria-labelledby="help-upi">
              <h3 id="help-upi">Pay by UPI</h3>
              {(qr || !ready) && (
                <div className="qr" onPointerMove={lean} onPointerLeave={rest}>
                  <span className="qr__light" aria-hidden="true" />
                  <div className="qr__card">
                    {qr
                      ? <img className="qr__code" src={asset(qr)} alt={`UPI QR code to pay ${help.upiName || site.name}`} />
                      : <div className="qr__empty"><QrCode size={64} strokeWidth={1.25} aria-hidden="true" /><p>Our UPI details will be here soon. Message us and we will send them to you.</p></div>}
                    {qr && mark && <img className="qr__mark" src={asset(mark)} alt="UPI" />}
                    {qr && <p className="qr__name">{help.upiName || site.name}</p>}
                  </div>
                </div>
              )}
              {upiId && <CopyRow label="UPI ID" value={upiId} />}
              {upiNumber && <CopyRow label="UPI Number" value={upiNumber} />}
              {upiId && <a className="btn btn--outline qr__app" href={`upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(help.upiName || site.name)}&cu=INR`}><Smartphone size={18} aria-hidden="true" /><span>Open a UPI app</span></a>}
              {ready && steps.length > 0 && <ol className="help__steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
              {ready && <p className="help__note">Paying here does not confirm your order by itself. We check every UPI payment first, then send your product or enrolment.</p>}
            </section>
          )}

          <Button className="help__wa" href={whatsappTo(number, helpMessage)} variant="accent" icon={MessageCircle}>Get help on WhatsApp</Button>

          <section className="help__paid" aria-labelledby="help-paid">
            <h3 id="help-paid">Already Paid?</h3>
            <p>If your payment was successful but you haven&rsquo;t received your product or confirmation email, contact our support team and share your payment screenshot.</p>
            <Button href={whatsappTo(number, paidMessage)} variant="primary" icon={MessageCircle}>Contact Support &amp; Share Screenshot</Button>
            <p className="help__small">A screenshot helps us find your payment. We still confirm it in our own records first. You can also write to <a href={`mailto:${email}`}>{email}</a>.</p>
          </section>
        </div>
      </div>
    </dialog>
  )
}
