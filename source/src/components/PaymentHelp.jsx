import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Check, Copy, LifeBuoy, MessageCircle, QrCode, Smartphone, X } from 'lucide-react'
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

function CopyUpi({ id }) {
  const [done, setDone] = useState(false)
  const field = useRef(null)
  const copy = async () => {
    try { await navigator.clipboard.writeText(id) } catch { window.getSelection().selectAllChildren(field.current); document.execCommand?.('copy') }
    setDone(true)
    setTimeout(() => setDone(false), 2200)
  }
  return (
    <div className="upi">
      <p><span>UPI ID</span><strong ref={field}>{id}</strong></p>
      <button type="button" className="btn btn--primary btn--sm" onClick={copy}>{done ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}<span aria-live="polite">{done ? 'Copied' : 'Copy'}</span></button>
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
  if (!help || help.buttonOn === false) return null
  return (
    <>
      <button type="button" className="help-fab" aria-haspopup="dialog" onClick={() => setOpen(true)}><LifeBuoy size={20} aria-hidden="true" /><span>Having payment issues?</span></button>
      {open && <Panel help={help} onClose={() => setOpen(false)} />}
    </>
  )
}

function Panel({ help, onClose }) {
  const ref = useRef(null)
  const number = help.whatsapp || site.whatsapp.number
  const email = help.email || site.contact.email
  const steps = (help.instructions || []).filter(Boolean)
  const ready = help.photo || help.upiId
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
              <div className="qr" onPointerMove={lean} onPointerLeave={rest}>
                <span className="qr__light" aria-hidden="true" />
                <div className="qr__card">
                  {help.photo
                    ? <img src={asset(help.photo)} alt={`UPI QR code to pay ${help.upiName || site.name}`} />
                    : <div className="qr__empty"><QrCode size={64} strokeWidth={1.25} aria-hidden="true" /><p>{help.upiId ? 'Use the UPI ID below to pay.' : 'Our QR code will be here soon. Message us and we will send it to you.'}</p></div>}
                  {help.photo && <p className="qr__name">{help.upiName || site.name}</p>}
                </div>
              </div>
              {help.upiId && <CopyUpi id={help.upiId} />}
              {help.upiId && <a className="btn btn--outline qr__app" href={`upi://pay?pa=${encodeURIComponent(help.upiId)}&pn=${encodeURIComponent(help.upiName || site.name)}&cu=INR`}><Smartphone size={18} aria-hidden="true" /><span>Open a UPI app</span></a>}
              {ready && steps.length > 0 && <ol className="help__steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
              {ready && <p className="help__note">We check every UPI payment by hand before sending your product, so please allow a little time.</p>}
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
