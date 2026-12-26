import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, CircleCheck, MessageCircle, X } from 'lucide-react'
import Button from './Button.jsx'
import { countries, experience, instruments, offers } from '../data/partner.js'
import { fullNumber, noteWhatsApp, partnerMessage, phoneProblem, savePartner } from '../utils/partner.js'
import { newId } from '../content/model.js'
import { whatsappLink } from '../utils/links.js'

const blank = () => ({ id: newId(), name: '', email: '', country: 'IN', phone: '', offer: '', offer_other: '', plays: null, instruments: [], instrument_other: '', experience: '' })
let kept = null // answers survive closing the window, until the page is reloaded or the form is sent

const steps = [
  { title: 'Tell us about you', check: (f) => ({
    name: f.name.trim().length < 2 && 'Enter your name.',
    email: !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim()) && (f.email.trim() ? 'Check this email address. It should look like name@example.com.' : 'Enter your email address.'),
    phone: phoneProblem(f.country, f.phone),
  }) },
  { title: 'What would you like to offer?', check: (f) => ({
    offer: !f.offer && 'Choose one option.',
    offer_other: f.offer === 'Other' && !f.offer_other.trim() && 'Tell us what you would like to offer.',
  }) },
  { title: 'Your music', check: (f) => ({
    plays: f.plays === null && 'Choose Yes or No.',
    ...(f.plays && {
      instruments: !f.instruments.length && 'Choose at least one instrument.',
      instrument_other: f.instruments.includes('Other') && !f.instrument_other.trim() && 'Tell us which instrument.',
      experience: !f.experience && 'Choose your experience.',
    }),
  }) },
]

const Problem = ({ id, text }) => (text ? <p className="partner-form__error" id={id}>{text}</p> : null)

/** The enquiry form behind every "Become a Partner" button. Answers are saved first, then WhatsApp is offered. */
export default function PartnerForm({ onClose }) {
  const ref = useRef(null)
  const heading = useRef(null)
  const [form, setForm] = useState(() => kept || blank())
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const moved = useRef(false)

  useEffect(() => {
    ref.current.showModal()
    // The window follows the space above an on-screen keyboard, so its buttons stay reachable.
    const view = window.visualViewport
    const fit = () => ref.current?.style.setProperty('--room', `${view.height}px`)
    if (!view) return
    fit()
    view.addEventListener('resize', fit)
    return () => view.removeEventListener('resize', fit)
  }, [])
  useEffect(() => { if (moved.current) { heading.current?.focus(); ref.current.scrollTop = 0 } }, [step, done])
  useEffect(() => { if (!done) kept = form }, [form, done])

  const put = (key, value) => { setForm((f) => ({ ...f, [key]: value })); setErrors(({ [key]: _, ...rest }) => rest) }
  const field = (key) => ({ 'aria-invalid': errors[key] ? true : undefined, 'aria-describedby': errors[key] ? `partner-${key}-e` : undefined })
  const close = () => { ref.current?.close(); onClose() }

  const next = async (e) => {
    e.preventDefault()
    const found = Object.fromEntries(Object.entries(steps[step].check(form)).filter(([, v]) => v))
    setErrors(found)
    setProblem('')
    const first = Object.keys(found)[0]
    if (first) { requestAnimationFrame(() => ref.current.querySelector(`[data-key="${first}"]`)?.focus()); return }
    moved.current = true
    if (step < steps.length - 1) return setStep(step + 1)
    const trap = new FormData(e.currentTarget).get('website')
    const record = {
      id: form.id, name: form.name.trim(), email: form.email.trim(), phone: fullNumber(form.country, form.phone), offer: form.offer, plays: form.plays, website: trap || '',
      ...(form.offer === 'Other' && { offer_other: form.offer_other.trim() }),
      ...(form.plays && { instruments: form.instruments, experience: form.experience, ...(form.instruments.includes('Other') && { instrument_other: form.instrument_other.trim() }) }),
    }
    setBusy(true)
    try {
      const saved = await savePartner(record)
      kept = null
      setDone({ ...record, ...saved })
    } catch (error) { setProblem(error.message) }
    setBusy(false)
  }
  const back = () => { moved.current = true; setErrors({}); setProblem(''); setStep(step - 1) }

  if (done) {
    return (
      <dialog ref={ref} className="dialog partner-form" aria-labelledby="partner-form-title" onCancel={(e) => { e.preventDefault(); close() }}>
        <div className="dialog__inner">
          <button type="button" className="dialog__close" onClick={close} aria-label="Close"><X size={20} /></button>
          <CircleCheck className="partner-form__done" size={44} strokeWidth={1.5} aria-hidden="true" />
          <h2 id="partner-form-title" ref={heading} tabIndex={-1}>Thank you, {done.name.split(' ')[0]}</h2>
          <p>We have saved your details. Your enquiry number is <strong>{done.code}</strong>.</p>
          <p>Continue to WhatsApp to start the conversation. Your message is already written. Check it, then press send.</p>
          <div className="btn-row">
            <Button variant="accent" icon={MessageCircle} href={whatsappLink(partnerMessage(done))} onClick={() => noteWhatsApp(done.id)}>Continue to WhatsApp</Button>
            <Button variant="outline" onClick={close}>Not now</Button>
          </div>
          <p className="partner-form__small">If you stop here, we will still contact you using the details you gave.</p>
        </div>
      </dialog>
    )
  }

  return (
    <dialog ref={ref} className="dialog partner-form" aria-labelledby="partner-form-title" onCancel={(e) => { e.preventDefault(); if (!busy) close() }}>
      <form className="dialog__inner" onSubmit={next} noValidate>
        <button type="button" className="dialog__close" onClick={close} disabled={busy} aria-label="Close"><X size={20} /></button>
        <p className="partner-form__count">Become a Partner. Step {step + 1} of {steps.length}</p>
        <div className="partner-form__bar" aria-hidden="true">{steps.map((s, i) => <i key={s.title} className={i <= step ? 'is-on' : ''} />)}</div>
        <h2 id="partner-form-title" ref={heading} tabIndex={-1}>{steps[step].title}</h2>

        <div className="partner-form__fields" key={step}>
          {step === 0 && <>
            <div className="partner-form__field"><label htmlFor="partner-name">Your name</label><input id="partner-name" data-key="name" autoComplete="name" maxLength={100} value={form.name} onChange={(e) => put('name', e.target.value)} {...field('name')} /><Problem id="partner-name-e" text={errors.name} /></div>
            <div className="partner-form__field"><label htmlFor="partner-email">Email address</label><input id="partner-email" data-key="email" type="email" inputMode="email" autoComplete="email" maxLength={200} value={form.email} onChange={(e) => put('email', e.target.value)} {...field('email')} /><Problem id="partner-email-e" text={errors.email} /></div>
            <div className="partner-form__field"><label htmlFor="partner-phone">WhatsApp number</label>
              <div className="partner-form__phone">
                <span className="partner-form__code"><span aria-hidden="true">+{countries().find((c) => c.id === form.country).code}</span>
                  <select aria-label="Country code" autoComplete="country" value={form.country} onChange={(e) => { put('country', e.target.value); setErrors(({ phone, ...rest }) => rest) }}>{countries().map((c) => <option key={c.id} value={c.id}>{c.name} (+{c.code})</option>)}</select></span>
                <input id="partner-phone" data-key="phone" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={24} value={form.phone} onChange={(e) => put('phone', e.target.value)} {...field('phone')} />
              </div><Problem id="partner-phone-e" text={errors.phone} /></div>
            <label className="partner-form__trap" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
          </>}

          {step === 1 && <>
            <fieldset className="partner-form__field"><legend className="visually-hidden">What would you like to offer on Tarana Talks?</legend>
              <div className="partner-form__options">{offers.map((o, i) => (
                <label key={o} className="pick"><input type="radio" name="offer" data-key={i ? undefined : 'offer'} value={o} checked={form.offer === o} onChange={() => put('offer', o)} {...field('offer')} /><span>{o}</span><Check size={17} strokeWidth={2.6} aria-hidden="true" /></label>))}</div>
              <Problem id="partner-offer-e" text={errors.offer} /></fieldset>
            {form.offer === 'Other' && <div className="partner-form__field partner-form__more"><label htmlFor="partner-offer-other">Please tell us more</label><input id="partner-offer-other" data-key="offer_other" maxLength={150} placeholder="What would you like to offer?" value={form.offer_other} onChange={(e) => put('offer_other', e.target.value)} {...field('offer_other')} /><Problem id="partner-offer_other-e" text={errors.offer_other} /></div>}
          </>}

          {step === 2 && <>
            <fieldset className="partner-form__field"><legend>Do you play any musical instrument?</legend>
              <div className="partner-form__two">{[[true, 'Yes'], [false, 'No']].map(([v, label], i) => (
                <label key={label} className="pick"><input type="radio" name="plays" data-key={i ? undefined : 'plays'} checked={form.plays === v} onChange={() => { put('plays', v); setErrors({}) }} {...field('plays')} /><span>{label}</span><Check size={17} strokeWidth={2.6} aria-hidden="true" /></label>))}</div>
              <Problem id="partner-plays-e" text={errors.plays} /></fieldset>
            {form.plays && <div className="partner-form__more">
              <fieldset className="partner-form__field"><legend>Which instruments do you play?</legend><p className="partner-form__hint">Choose all that apply.</p>
                <div className="partner-form__chips">{instruments.map((o, i) => (
                  <label key={o} className="pick pick--chip"><input type="checkbox" data-key={i ? undefined : 'instruments'} checked={form.instruments.includes(o)} onChange={(e) => put('instruments', instruments.filter((x) => (x === o ? e.target.checked : form.instruments.includes(x))))} {...field('instruments')} /><Check size={15} strokeWidth={2.8} aria-hidden="true" /><span>{o}</span></label>))}</div>
                <Problem id="partner-instruments-e" text={errors.instruments} /></fieldset>
              {form.instruments.includes('Other') && <div className="partner-form__field"><label htmlFor="partner-instrument-other">Which other instrument?</label><input id="partner-instrument-other" data-key="instrument_other" maxLength={150} value={form.instrument_other} onChange={(e) => put('instrument_other', e.target.value)} {...field('instrument_other')} /><Problem id="partner-instrument_other-e" text={errors.instrument_other} /></div>}
              <div className="partner-form__field"><label htmlFor="partner-experience">How much musical experience do you have?</label>
                <select id="partner-experience" data-key="experience" value={form.experience} onChange={(e) => put('experience', e.target.value)} {...field('experience')}><option value="" disabled>Choose one</option>{experience.map((o) => <option key={o}>{o}</option>)}</select>
                <Problem id="partner-experience-e" text={errors.experience} /></div>
            </div>}
          </>}
        </div>

        {problem && <p className="partner-form__error partner-form__error--big" role="alert">{problem} You can also <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">message us on WhatsApp</a>.</p>}
        <div className="partner-form__do">
          {step > 0 && <Button variant="outline" icon={ArrowLeft} onClick={back} disabled={busy}>Back</Button>}
          <button type="submit" className="btn btn--accent" disabled={busy}><span>{busy ? 'Saving' : step < steps.length - 1 ? 'Next' : 'Submit'}</span></button>
        </div>
        {step === steps.length - 1 && <p className="partner-form__small">We use these details only to discuss a partnership. See the <Link to="/privacy-policy" target="_blank">Privacy Policy</Link>.</p>}
      </form>
    </dialog>
  )
}
